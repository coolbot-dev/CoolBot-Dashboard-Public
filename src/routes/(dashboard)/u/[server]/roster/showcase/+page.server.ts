import type { Actions, PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/roster/showcase`)}`);
	}

	const { canManageRoster, canCreateRoster, serverId } = await parent();
	const guildId = params.server;
	if (!guildId) {
		return { showcaseConfig: null, rosterOptions: [], serverId: null, canManageShowcase: false };
	}

	const canManageShowcase = canManageRoster || canCreateRoster;
	if (!canManageShowcase) {
		redirect(302, `/u/${guildId}/roster/list`);
	}

	let showcaseConfig: {
		guildId: string;
		pageTitle: string | null;
		pageDescription: string | null;
		logoUrl: string | null;
		rosters: Array<{ rosterId: string; showCount: boolean; showDuration: boolean; showDate: boolean }>;
	} | null = null;

	try {
		const res = await apiFetch(
			fetch,
			`/rosters/showcase-config/${guildId}`,
			session,
			{ useV2: true },
			cookies
		);
		if (res.ok) {
			const out = await res.json();
			const d = out?.data;
			if (d) {
				showcaseConfig = {
					guildId: d.guildId ?? guildId,
					pageTitle: d.pageTitle ?? null,
					pageDescription: d.pageDescription ?? null,
					logoUrl: d.logoUrl ?? null,
					rosters: Array.isArray(d.rosters)
						? d.rosters.map((e: any) => ({
								rosterId: e.rosterId ?? '',
								showCount: !!e.showCount,
								showDuration: !!e.showDuration,
								showDate: !!e.showDate
							}))
						: []
				};
			}
		}
	} catch (_) {
		// 404 or error -> leave showcaseConfig null
	}

	return {
		showcaseConfig,
		serverId: guildId,
		canManageShowcase: true
	};
};

export const actions: Actions = {
	update: async ({ request, params, locals, cookies }) => {
		const session = await locals.getSession();
		if (!session?.user?.id) return { success: false, error: 'Unauthorized' };

		const guildId = params.server;
		if (!guildId) return { success: false, error: 'Missing server' };

		const form = await request.formData();
		const pageTitle = (form.get('pageTitle') as string) ?? '';
		const pageDescription = (form.get('pageDescription') as string) ?? '';
		const logoUrl = (form.get('logoUrl') as string) ?? '';
		const rostersJson = form.get('rosters') as string;
		let rosters: Array<{ rosterId: string; showCount: boolean; showDuration: boolean; showDate: boolean }> = [];
		try {
			if (rostersJson) rosters = JSON.parse(rostersJson);
		} catch (_) {}
		rosters = rosters
			.filter((r) => r?.rosterId?.trim())
			.slice(0, 8)
			.map((r) => ({
				rosterId: r.rosterId,
				showCount: !!r.showCount,
				showDuration: !!r.showDuration,
				showDate: !!r.showDate
			}));

		const body = JSON.stringify({
			pageTitle: pageTitle || null,
			pageDescription: pageDescription || null,
			logoUrl: logoUrl || null,
			rosters
		});

		const { apiFetch: apiFetchServer } = await import('$lib/server/apiClient');
		const res = await apiFetchServer(
			fetch,
			`/rosters/showcase-config/${guildId}`,
			session,
			{ useV2: true, method: 'PUT', body },
			cookies
		);
		if (!res.ok) {
			const err = await res.json().catch(() => ({}));
			return { success: false, error: err?.message ?? err?.error ?? 'Failed to save' };
		}
		return { success: true };
	},

	invalidate: async ({ params, locals, cookies }) => {
		const session = await locals.getSession();
		if (!session?.user?.id) return { invalidate: false, error: 'Unauthorized' };

		const guildId = params.server;
		if (!guildId) return { invalidate: false, error: 'Missing server' };

		const { apiFetch } = await import('$lib/server/apiClient');
		const res = await apiFetch(
			fetch,
			`/rosters/showcase-cache/invalidate/${guildId}`,
			session,
			{ useV2: true, method: 'POST' },
			cookies
		);
		if (!res.ok) {
			const err = await res.json().catch(() => ({}));
			return { invalidate: false, error: err?.message ?? err?.error ?? 'Failed to invalidate' };
		}
		return { invalidate: true };
	}
};
