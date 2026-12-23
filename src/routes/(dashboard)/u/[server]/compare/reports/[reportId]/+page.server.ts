import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { enforcePermission } from '$lib/permissions';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, locals, parent, fetch, cookies }) => {
	const session = await locals.getSession();

	if (!session?.user?.id) {
		throw error(401, 'Unauthorized');
	}

	const { permissions } = await parent();
	enforcePermission(permissions, 'rsiCompare', params.server);

	try {
		const response = await apiFetch(
			fetch,
			`/guilds/rsi-compare/reports/${params.reportId}?guild=${params.server}&user=${session.user.id}`,
			session,
			{},
			cookies
		);

		if (!response.ok) {
			if (response.status === 404) throw error(404, 'Report not found');
			throw error(response.status, 'Failed to load report');
		}

		const data = await ApiResponseHandler.handleResponse(response);
		const report = (data as any)?.data ?? data;

		return {
			report,
			serverId: params.server,
			reportId: params.reportId
		};
	} catch (e: any) {
		if (e?.status) throw e;
		throw error(500, e?.message ?? 'Failed to load report');
	}
};
