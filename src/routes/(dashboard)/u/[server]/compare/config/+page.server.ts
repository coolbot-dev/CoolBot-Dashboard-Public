import type { PageServerLoad } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, locals, parent, fetch, cookies }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		return { serverId: params.server, roles: [], rsiCompareConfig: null };
	}

	const { permissions } = await parent();
	enforcePermission(permissions, 'rsiCompare', params.server);
	enforcePermission(permissions, 'manage', params.server);

	const serverId = params.server;

	try {
		const [rolesRes, configRes] = await Promise.all([
			apiFetch(fetch, `/guilds/roles?guild=${serverId}&user=${session.user.id}`, session, { method: 'POST' }, cookies),
			apiFetch(fetch, `/guilds/rsi-compare/config?guild=${serverId}&user=${session.user.id}`, session, {}, cookies)
		]);

		let roles: any[] = [];
		if (rolesRes.ok) {
			const rolesData = await ApiResponseHandler.handleResponse(rolesRes);
			roles = ((rolesData as any)?.data || rolesData)?.members || [];
		}

		let rsiCompareConfig: any = null;
		if (configRes.ok) {
			const configData = await ApiResponseHandler.handleResponse(configRes);
			rsiCompareConfig = (configData as any)?.data ?? configData;
		}

		return { serverId, roles, rsiCompareConfig };
	} catch (err) {
		console.error('Compare config load error:', err);
		return { serverId, roles: [], rsiCompareConfig: null };
	}
};
