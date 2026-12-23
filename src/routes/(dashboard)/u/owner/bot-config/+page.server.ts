import type { PageServerLoad } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

/** Bot config as returned by the API (Java field names). */
export interface BotConfigPayload {
	isPublicOnInternet?: boolean;
	apiURL?: string;
	connect?: boolean;
	issuesURL?: string;
	dashboardURL?: string;
	botDisplayName?: string;
	versionDisplaySuffix?: string;
	token?: string;
	directory?: string;
	prefix?: string;
	ownerID?: string;
	databaseURL?: string;
	databaseName?: string;
	openRouterAPIKey?: string;
	aiFeaturesEnabled?: boolean;
	cdnURL?: string;
	S3Config?: {
		S3_KEY?: string;
		S3_SECRET?: string;
		S3_REGION?: string | null;
		S3_ENDPOINT?: string | null;
		S3_BUCKET?: string | null;
	};
	doMFA?: boolean;
	APIBearerToken?: string;
	JWTSecret?: string;
	logLevel?: string;
	ansiLogFile?: boolean;
	FNAPIKey?: string;
	fnCommands?: boolean;
	dashMongoURI?: string;
	urbanAPIKey?: string;
	vars?: Array<{ type: string; value: string }>;
	spotifyClientSecret?: string;
	spotifyClientId?: string;
	finnhubAPIKey?: string;
	wheelofnamesAPIKey?: string;
	braveSearchAPIKey?: string;
	additionalTokens?: string[];
	rsiExtensionId?: string;
	websocketAllowedOrigins?: string[];
}

export const load: PageServerLoad = async ({ fetch, locals, cookies }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		return { config: null as BotConfigPayload | null, loadError: 'Unauthorized' };
	}

	try {
		const response = await apiFetch(
			fetch,
			'/owner/bot-config',
			session,
			{ method: 'GET' },
			cookies
		);
		const config = await ApiResponseHandler.handleResponse<BotConfigPayload>(response);
		return { config: config ?? null, loadError: null };
	} catch (e) {
		console.error('Failed to load bot config:', e);
		return {
			config: null,
			loadError: e instanceof Error ? e.message : 'Failed to load config'
		};
	}
};
