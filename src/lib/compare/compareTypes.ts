/**
 * Types for RSI Compare (shared between compare page and v2).
 */

export type CompareTableRow = {
	type: 'matched' | 'rsi-only' | 'discord-only';
	status: string;
	rsiMemberId?: string | null;
	discord: {
		object_id: string;
		object_name: string;
		global_name: string;
		user_name: string;
		avatar_url: string | null;
		roleIds: string[];
	} | null;
	rsi: {
		handle: string;
		rank: string;
		orgStatus?: string;
		visibility?: string;
		memberId?: string;
	} | null;
	hasRankRole: boolean;
	exactMatch: boolean;
	_backendRaw?: {
		discordConfiguredRoleNames?: string[];
		verified?: boolean;
		reportFlag?: string;
		hasInactiveRole?: boolean;
		engagementScore?: number;
		suggestedRank?: string;
	};
};

export type ComparePageData = {
	server?: { object_id?: string };
	serverId?: string;
	members?: any[];
	roles?: any[];
	botMember?: any;
	inactiveRoleId?: string | null;
	rsiCompareConfig?: {
		orgSlug?: string;
		rankMappings?: Record<string, string>;
	};
};
