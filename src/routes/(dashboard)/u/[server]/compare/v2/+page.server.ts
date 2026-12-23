import type { PageServerLoad } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { enforcePermission } from '$lib/permissions';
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
			inactiveRoleId: null
		};
	}

	const { config, permissions } = await parent();
	enforcePermission(permissions, 'rsiCompare', params.server);

	let inactiveRoleId: string | null = null;
	try {
		const features = (config as any)?.features || [];
		const activityMonitorFeature = features.find(
			(f: any) => f.type?.toUpperCase() === 'ACTIVITYMONITOR' || f.name?.toUpperCase() === 'ACTIVITYMONITOR'
		);
		if (activityMonitorFeature?.options) {
			const inactiveRoleOption = activityMonitorFeature.options.find((opt: any) => opt.name === 'inactive_role');
			inactiveRoleId = inactiveRoleOption?.values?.[0] || null;
		}
	} catch {
		// non-critical
	}

	try {
		const bootstrapResponse = await apiFetch(
			fetch,
			`/guilds/bootstrap?guild=${params.server}`,
			session,
			{},
			cookies
		);

		if (!bootstrapResponse.ok) {
			return {
				members: [],
				roles: [],
				botMember: null,
				userId: session.user.id,
				serverId: params.server,
				inactiveRoleId: null
			};
		}

		const bootstrapData = await ApiResponseHandler.handleResponse(bootstrapResponse);
		const data = (bootstrapData as any)?.data ?? bootstrapData ?? {};
		const members = Array.isArray(data.members) ? data.members : [];
		const roles = Array.isArray(data.roles) ? data.roles : [];
		const botMember = data.botMember ?? null;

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
		} catch {
			// non-critical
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
	} catch {
		return {
			members: [],
			roles: [],
			botMember: null,
			userId: session?.user?.id || null,
			serverId: params.server,
			inactiveRoleId: null
		};
	}
};
