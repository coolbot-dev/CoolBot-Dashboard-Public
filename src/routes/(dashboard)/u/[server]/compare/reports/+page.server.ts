import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, locals, parent, fetch, cookies }) => {
	const session = await locals.getSession();

	if (!session?.user?.id) {
		return { reports: [], serverId: params.server };
	}

	const { permissions } = await parent();
	enforcePermission(permissions, 'rsiCompare', params.server);

	try {
		const response = await apiFetch(
			fetch,
			`/guilds/rsi-compare/reports?guild=${params.server}&user=${session.user.id}`,
			session,
			{},
			cookies
		);

		if (!response.ok) {
			return { reports: [], serverId: params.server };
		}

		const data = await ApiResponseHandler.handleResponse(response);
		const reports = (data as any)?.data ?? data ?? [];

		return {
			reports,
			serverId: params.server
		};
	} catch (err) {
		console.error('Failed to load reports:', err);
		return { reports: [], serverId: params.server };
	}
};
