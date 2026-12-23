import type { PageServerLoad } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { enforcePermission } from '$lib/permissions';
import { getSiteConfig } from '$lib/config/siteConfig';
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, locals, parent, fetch, cookies }) => {
	const session = await locals.getSession();

	if (!session?.user?.id) {
		return {
			members: [],
			roles: [],
			botMember: null,
			userId: null,
			serverId: params.server,
			inactiveRoleId: null,
			rsiCompareConfig: null,
			rsiLinks: []
		};
	}

	// Get server, config, permissions, and owner info from parent layout
	const { config, permissions } = await parent();

	// Enforce permission: user must have rsiCompare permission
	enforcePermission(permissions, 'rsiCompare', params.server);

	// Try to extract inactive role ID from config (non-blocking)
	let inactiveRoleId = null;
	try {
		const features = (config as any)?.features || [];
		const activityMonitorFeature = features.find((f: any) =>
			f.type?.toUpperCase() === 'ACTIVITYMONITOR' || f.name?.toUpperCase() === 'ACTIVITYMONITOR'
		);

		if (activityMonitorFeature?.options) {
			const inactiveRoleOption = activityMonitorFeature.options.find((opt: any) =>
				opt.name === 'inactive_role'
			);
			inactiveRoleId = inactiveRoleOption?.values?.[0] || null;
		}
	} catch (err) {
		console.warn('Could not extract inactive role from config (non-critical)');
	}

	try {
		// Single GET /guilds/bootstrap for members, roles, and botMember
		const bootstrapResponse = await apiFetch(
			fetch,
			`/guilds/bootstrap?guild=${params.server}`,
			session,
			{},
			cookies
		);

		if (!bootstrapResponse.ok) {
			console.error('Failed to fetch compare bootstrap:', bootstrapResponse.status);
			return { members: [], roles: [], botMember: null, userId: session.user.id, serverId: params.server, inactiveRoleId: null, rsiCompareConfig: null, rsiLinks: [] };
		}

		const bootstrapData = await ApiResponseHandler.handleResponse(bootstrapResponse);
		const data = (bootstrapData as any)?.data ?? bootstrapData ?? {};
		const members = Array.isArray(data.members) ? data.members : [];
		const roles = Array.isArray(data.roles) ? data.roles : [];
		const botMember =
			data.botMember ??
			members.find((m: any) => m.object_id === getSiteConfig().discordBotId) ??
			null;

		// Fetch RSI Compare config and verified links (non-blocking)
		let rsiCompareConfig: any = null;
		let rsiLinks: Array<{ discordUserId: string; rsiHandle: string }> = [];
		try {
			const [configRes, linksRes] = await Promise.all([
				apiFetch(fetch, `/guilds/rsi-compare/config?guild=${params.server}&user=${session.user.id}`, session, {}, cookies),
				apiFetch(fetch, `/guilds/rsi-compare/links?guild=${params.server}&user=${session.user.id}`, session, {}, cookies)
			]);
			if (configRes.ok) {
				const configData = await ApiResponseHandler.handleResponse(configRes);
				rsiCompareConfig = (configData as any)?.data ?? configData;
			}
			if (linksRes.ok) {
				const linksData = await ApiResponseHandler.handleResponse(linksRes);
				rsiLinks = (linksData as any)?.data ?? linksData ?? [];
			}
		} catch (err) {
			console.warn('Could not load RSI Compare config/links (non-critical):', err);
		}

		return {
			members,
			roles,
			botMember,
			userId: session.user.id,
			serverId: params.server,
			inactiveRoleId,
			rsiCompareConfig,
			rsiLinks
		};
	} catch (error) {
		console.error('Error loading members:', error);
		return {
			members: [],
			roles: [],
			botMember: null,
			userId: session?.user?.id || null,
			serverId: params.server,
			inactiveRoleId: null,
			rsiCompareConfig: null,
			rsiLinks: []
		};
	}
};
