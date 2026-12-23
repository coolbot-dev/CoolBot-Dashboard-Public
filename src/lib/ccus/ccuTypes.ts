export type CcuListing = {
	id: string;
	count: number;
	from: string;
	to: string;
	insurance: string | null;
	fromMsrp: number;
	toMsrp: number;
	pledge: number;
	saving: number;
	title: string;
};

export type CcuPricingThreshold = {
	maxSavingInclusive: number;
	rate: number;
};

export type CcuPricingPolicy = {
	pledgeCutoffUsd: number;
	baseFeeLowUsd: number;
	baseFeeHighUsd: number;
	savingsThresholds: CcuPricingThreshold[];
	roundToHalfDollar: boolean;
};

export type CcuSellerSummary = {
	userId: string;
	displayName: string;
	avatarUrl: string | null;
	/** Discord snowflake when known (public profile DM link). */
	discordUserId?: string | null;
};

export type CcuServerSummary = {
	serverId: string;
	serverName: string;
	iconUrl: string | null;
	serverListingEnabled: boolean;
	userHasListingInServer: boolean;
	memberCount?: number;
};

export type CcuCommunityListing = CcuListing & {
	seller: CcuSellerSummary;
	listingId: string;
	uploadId: string;
	createdAt: string;
	updatedAt: string;
	pricingPolicy: CcuPricingPolicy;
	/** Buyer-facing price (includes override when set). */
	purchaseUsd: number;
	/** Stored policy-based price before override. */
	computedPurchaseUsd?: number;
	purchaseUsdOverride?: number | null;
	toImageUrl?: string | null;
	visibility: 'public' | 'server';
	serverIds: string[];
};

export type CcuCommunityFeed = {
	listings: CcuCommunityListing[];
	total: number;
	availableServers: CcuServerSummary[];
	/** Present on authenticated responses when the JWT includes a Discord user id. */
	viewerDiscordUserId?: string | null;
};

export type CcuUserListingProfile = {
	seller: CcuSellerSummary;
	listings: CcuCommunityListing[];
	pricingPolicy: CcuPricingPolicy;
	stats: {
		totalListings: number;
		averageSavingUsd: number;
		averagePurchaseUsd: number;
	};
};

/** CSV row index (0-based) and field that still need a catalog ship chosen in the UI. */
export type CcuShipPickNeeded = {
	rowIndex: number;
	field: 'from' | 'to';
	csvValue: string;
};

export type CcuUploadDraft = {
	rows: CcuListing[];
	warnings: string[];
	sourceFileName: string;
	parsedAt: string;
	/** Set after parse when the ship list is loaded and some cells could not be auto-matched. */
	shipPicksNeeded?: CcuShipPickNeeded[];
};

export type CcuUploadRequest = {
	rows: CcuListing[];
	pricingPolicy: CcuPricingPolicy;
	visibility: 'public' | 'server';
	serverIds: string[];
	sourceFileName: string;
	/** When true, deletes all of the user’s listings before inserting this upload. */
	replaceExisting?: boolean;
};

export type CcuShipCatalogEntry = {
	name: string;
	imageUrl?: string | null;
	allowedAsSource: boolean;
	allowedAsTarget: boolean;
	updatedAt?: string | null;
};

export type CcuShipCatalogPayload = {
	ships: CcuShipCatalogEntry[];
	enforced: boolean;
};
