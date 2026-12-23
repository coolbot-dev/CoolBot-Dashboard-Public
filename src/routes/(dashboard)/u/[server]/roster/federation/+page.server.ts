import { fail, redirect } from '@sveltejs/kit';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { loadRosterPermissionsForGuildAction } from '$lib/server/guildContextForAction';

export const load = async ({ params, locals, parent, cookies, fetch }: any) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/roster/federation`)}`);
	}
	const { server, permissions, rosterPermissions } = await parent();
	if (!rosterPermissions?.canView) {
		redirect(302, `/u/${params.server}/nothing?permission=rosters`);
	}
	const canCreateOrManageRoster =
		Boolean(rosterPermissions?.canCreate === true || rosterPermissions?.canManage === true);
	try {
		const res = await apiFetch(
			fetch,
			`/guilds/${params.server}/federations`,
			session,
			{ useV2: true },
			cookies
		);
		const payload = res.ok ? await ApiResponseHandler.handleResponse<any>(res) : { federations: [] };
		const federations = Array.isArray(payload?.federations) ? payload.federations : [];
		return {
			server,
			permissions,
			serverId: params.server,
			federations,
			canCreateOrManageRoster,
			basePath: 'u'
		};
	} catch (e) {
		return {
			server,
			permissions,
			serverId: params.server,
			federations: [],
			canCreateOrManageRoster,
			loadError: e instanceof Error ? e.message : 'Failed to load federated operations',
			basePath: 'u'
		};
	}
};

async function callFederationApi(
	fetchImpl: typeof fetch,
	session: any,
	cookies: any,
	method: string,
	path: string,
	body?: Record<string, unknown>
) {
	const response = await apiFetch(fetchImpl, path, session, {
		useV2: true,
		method,
		body: body ? JSON.stringify(body) : undefined
	}, cookies);
	if (!response.ok) {
		const text = await response.text();
		throw new Error(text || `Request failed (${response.status})`);
	}
	return await ApiResponseHandler.handleResponse<any>(response);
}

export const actions = {
	create: async ({ request, params, locals, cookies, fetch }) => {
		const session = await locals.getSession();
		if (!session?.user?.id) return fail(401, { message: 'Unauthorized' });
		const rosterPermissions = await loadRosterPermissionsForGuildAction(
			fetch,
			session,
			cookies,
			params.server
		);
		if (
			!rosterPermissions ||
			!(rosterPermissions.canCreate === true || rosterPermissions.canManage === true)
		) {
			return fail(403, { message: 'Roster create or manage permission is required.' });
		}
		const form = await request.formData();
		const mode = String(form.get('mode') || 'together');
		const title = String(form.get('title') || '').trim();
		const maxHostRaw = String(form.get('maxSignupsHost') || '').trim();
		const body: Record<string, unknown> = {
			mode,
			title: title || null
		};
		if (mode.toLowerCase() === 'versus' && maxHostRaw) {
			const n = parseInt(maxHostRaw, 10);
			if (Number.isFinite(n) && n > 0) {
				body.maxSignupsByGuildId = { [params.server]: n };
			}
		}
		try {
			const detail = await callFederationApi(fetch, session, cookies, 'POST', `/guilds/${params.server}/federations`, body);
			const createdFederationId =
				detail && typeof detail === 'object' && 'id' in detail && typeof (detail as { id?: unknown }).id === 'string'
					? (detail as { id: string }).id
					: undefined;
			return { success: true, message: 'Federated operation created.', createdFederationId };
		} catch (e) {
			return fail(400, { message: e instanceof Error ? e.message : 'Create failed' });
		}
	}
};
