import { redirect, fail } from '@sveltejs/kit';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { loadRosterPermissionsForGuildAction } from '$lib/server/guildContextForAction';

export const load = async ({ params, locals, parent, cookies, fetch }: any) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/roster/federation/${params.fedid}`)}`);
	}
	const { server, permissions, rosterPermissions, servers } = await parent();
	if (!rosterPermissions?.canView) {
		redirect(302, `/u/${params.server}/nothing?permission=rosters`);
	}
	const canCreateOrManageRoster =
		Boolean(rosterPermissions?.canCreate === true || rosterPermissions?.canManage === true);
	let linkableRosters: any[] = [];
	try {
		const rosterRes = await apiFetch(
			fetch,
			`/rosters/byguild/${params.server}?page=1&pageSize=200&simple=true`,
			session,
			{ useV2: true },
			cookies
		);
		if (rosterRes.ok) {
			const envelope = await ApiResponseHandler.handleResponse<any>(rosterRes);
			const items = Array.isArray(envelope?.items) ? envelope.items : [];
			linkableRosters = items.filter((r: any) => !r?.archived);
		}
	} catch {
		linkableRosters = [];
	}

	try {
		const res = await apiFetch(
			fetch,
			`/guilds/${params.server}/federations/${params.fedid}`,
			session,
			{ useV2: true },
			cookies
		);
		const detail = res.ok ? await ApiResponseHandler.handleResponse<any>(res) : null;
		return {
			server,
			permissions,
			serverId: params.server,
			fedid: params.fedid,
			detail,
			canCreateOrManageRoster,
			loadError: res.ok ? null : `HTTP ${res.status}`,
			basePath: 'u',
			servers: Array.isArray(servers) ? servers : [],
			linkableRosters
		};
	} catch (e) {
		return {
			server,
			permissions,
			serverId: params.server,
			fedid: params.fedid,
			detail: null,
			canCreateOrManageRoster,
			loadError: e instanceof Error ? e.message : 'Failed to load federated operation',
			basePath: 'u',
			servers: Array.isArray(servers) ? servers : [],
			linkableRosters
		};
	}
};

async function call(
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

async function assertRosterCreateOrManage(
	fetchImpl: typeof fetch,
	session: { user?: { id?: string | null } | null },
	cookies: { get: (name: string) => string | undefined },
	guildId: string
) {
	const rosterPermissions = await loadRosterPermissionsForGuildAction(
		fetchImpl,
		session,
		cookies,
		guildId
	);
	if (
		!rosterPermissions ||
		!(rosterPermissions.canCreate === true || rosterPermissions.canManage === true)
	) {
		return fail(403, { message: 'Roster create or manage permission is required.' });
	}
	return null;
}

export const actions = {
	publishInvite: async ({ params, locals, cookies, fetch }) => {
		const session = await locals.getSession();
		if (!session?.user?.id) return fail(401, { message: 'Unauthorized' });
		const denied = await assertRosterCreateOrManage(fetch, session, cookies, params.server);
		if (denied) return denied;
		try {
			await call(
				fetch,
				session,
				cookies,
				'POST',
				`/guilds/${params.server}/federations/${params.fedid}/invite/publish`
			);
			return { success: true, message: 'Invite published.' };
		} catch (e) {
			return fail(400, { message: e instanceof Error ? e.message : 'Failed' });
		}
	},
	revokeInvite: async ({ params, locals, cookies, fetch }) => {
		const session = await locals.getSession();
		if (!session?.user?.id) return fail(401, { message: 'Unauthorized' });
		const denied = await assertRosterCreateOrManage(fetch, session, cookies, params.server);
		if (denied) return denied;
		try {
			await call(
				fetch,
				session,
				cookies,
				'POST',
				`/guilds/${params.server}/federations/${params.fedid}/invite/revoke`
			);
			return { success: true, message: 'Invite revoked.' };
		} catch (e) {
			return fail(400, { message: e instanceof Error ? e.message : 'Failed' });
		}
	},
	activate: async ({ params, locals, cookies, fetch }) => {
		const session = await locals.getSession();
		if (!session?.user?.id) return fail(401, { message: 'Unauthorized' });
		const denied = await assertRosterCreateOrManage(fetch, session, cookies, params.server);
		if (denied) return denied;
		try {
			await call(fetch, session, cookies, 'POST', `/guilds/${params.server}/federations/${params.fedid}/transition`, {
				action: 'activate'
			});
			return { success: true, message: 'Federated operation activated.' };
		} catch (e) {
			return fail(400, { message: e instanceof Error ? e.message : 'Failed' });
		}
	},
	complete: async ({ params, locals, cookies, fetch }) => {
		const session = await locals.getSession();
		if (!session?.user?.id) return fail(401, { message: 'Unauthorized' });
		const denied = await assertRosterCreateOrManage(fetch, session, cookies, params.server);
		if (denied) return denied;
		try {
			await call(fetch, session, cookies, 'POST', `/guilds/${params.server}/federations/${params.fedid}/transition`, {
				action: 'complete'
			});
			return { success: true, message: 'Federated operation completed.' };
		} catch (e) {
			return fail(400, { message: e instanceof Error ? e.message : 'Failed' });
		}
	},
	updateSignupCaps: async ({ request, params, locals, cookies, fetch }) => {
		const session = await locals.getSession();
		if (!session?.user?.id) return fail(401, { message: 'Unauthorized' });
		const denied = await assertRosterCreateOrManage(fetch, session, cookies, params.server);
		if (denied) return denied;
		const form = await request.formData();
		const maxSignupsByGuildId: Record<string, number> = {};
		for (const [k, v] of form.entries()) {
			if (typeof k !== 'string' || !k.startsWith('cap_')) continue;
			const gid = k.slice(4);
			if (!gid) continue;
			const s = String(v).trim();
			if (s === '') {
				maxSignupsByGuildId[gid] = 0;
			} else {
				const n = parseInt(s, 10);
				maxSignupsByGuildId[gid] = Number.isFinite(n) && n >= 1 ? n : 0;
			}
		}
		if (Object.keys(maxSignupsByGuildId).length === 0) {
			return fail(400, { message: 'No guild caps in form.' });
		}
		try {
			await call(fetch, session, cookies, 'PATCH', `/guilds/${params.server}/federations/${params.fedid}`, {
				maxSignupsByGuildId
			});
			return { success: true, message: 'Signup caps saved.' };
		} catch (e) {
			return fail(400, { message: e instanceof Error ? e.message : 'Failed' });
		}
	},
	linkRoster: async ({ request, params, locals, cookies, fetch }) => {
		const session = await locals.getSession();
		if (!session?.user?.id) return fail(401, { message: 'Unauthorized' });
		const denied = await assertRosterCreateOrManage(fetch, session, cookies, params.server);
		if (denied) return denied;
		const form = await request.formData();
		const rosterId = String(form.get('rosterId') || '').trim();
		if (!rosterId) return fail(400, { message: 'Roster ID required' });
		try {
			await call(
				fetch,
				session,
				cookies,
				'PUT',
				`/guilds/${params.server}/federations/${params.fedid}/members/${params.server}/roster`,
				{ rosterId }
			);
			return { success: true, message: 'Roster linked.' };
		} catch (e) {
			return fail(400, { message: e instanceof Error ? e.message : 'Failed' });
		}
	}
};
