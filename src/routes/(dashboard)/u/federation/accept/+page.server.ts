import { fail, redirect } from '@sveltejs/kit';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

function rosterEligibleServers(servers: unknown): any[] {
	if (!Array.isArray(servers)) return [];
	return servers.filter((s: any) => {
		const p = s?.permissions;
		if (!p || typeof p !== 'object') return false;
		return Boolean(p.createRoster === true || p.manageRoster === true || p.manage === true);
	});
}

export const load = async ({ url, locals, parent, cookies }: any) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		const dest = `/u/federation/accept${url.search}`;
		redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(dest)}`);
	}
	const p = await parent();
	const allServers = Array.isArray(p?.servers) ? p.servers : [];
	const servers = rosterEligibleServers(allServers);
	const token = url.searchParams.get('token')?.trim() ?? '';
	let invitePreview: Record<string, unknown> | null = null;
	let invitePreviewError: string | null = null;
	if (token) {
		try {
			const previewRes = await apiFetch(
				fetch,
				`/federations/invite-preview?token=${encodeURIComponent(token)}`,
				session,
				{ useV2: true },
				cookies
			);
			if (previewRes.ok) {
				invitePreview = (await ApiResponseHandler.handleResponse<Record<string, unknown>>(
					previewRes
				)) as Record<string, unknown>;
			} else {
				const text = await previewRes.text();
				invitePreviewError = text || `HTTP ${previewRes.status}`;
			}
		} catch (e) {
			invitePreviewError = e instanceof Error ? e.message : 'Could not load invite details';
		}
	}
	return {
		token,
		servers,
		totalServerCount: allServers.length,
		basePath: 'u',
		invitePreview,
		invitePreviewError
	};
};

export const actions = {
	default: async ({ request, locals, cookies, fetch }: any) => {
		const session = await locals.getSession();
		if (!session?.user?.id) return fail(401, { message: 'Unauthorized' });
		const form = await request.formData();
		const token = String(form.get('token') || '').trim();
		const guildId = String(form.get('guildId') || '').trim();
		if (!token) return fail(400, { message: 'Token required' });
		if (!guildId) return fail(400, { message: 'Choose which server is joining' });
		const response = await apiFetch(
			fetch,
			`/guilds/${guildId}/federations/accept`,
			session,
			{
				useV2: true,
				method: 'POST',
				body: JSON.stringify({ token })
			},
			cookies
		);
		if (!response.ok) {
			const text = await response.text();
			return fail(400, { message: text || `HTTP ${response.status}` });
		}
		await ApiResponseHandler.handleResponse(response);
		redirect(303, `/u/${guildId}/roster/federation`);
	}
};
