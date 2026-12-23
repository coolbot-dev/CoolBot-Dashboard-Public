import { redirect } from '@sveltejs/kit';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const load = async ({ params, locals, parent, cookies, fetch }: any) => {
	const session = await locals.getSession();

	if (!session?.user?.id) {
		redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/ops`)}`);
	}

	const { server, permissions, rosterPermissions } = await parent();
	if (!(rosterPermissions?.canCreate === true || rosterPermissions?.canManage === true)) {
		redirect(302, `/u/${params.server}/nothing?permission=roster-create-or-manage`);
	}

	try {
		const response = await apiFetch(
			fetch,
			`/guilds/${params.server}/ops/context`,
			session,
			{ useV2: true },
			cookies
		);

		if (!response.ok) {
			throw new Error(`Failed to load ops context (${response.status})`);
		}

		const payload = await ApiResponseHandler.handleResponse<any>(response);
		return {
			server,
			permissions,
			serverId: params.server,
			opsContext: payload,
			basePath: 'u'
		};
	} catch (error) {
		return {
			server,
			permissions,
			serverId: params.server,
			opsContext: null,
			loadError: error instanceof Error ? error.message : 'Failed to load ops context',
			basePath: 'u'
		};
	}
};
