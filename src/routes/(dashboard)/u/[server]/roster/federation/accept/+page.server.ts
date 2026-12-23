import { redirect } from '@sveltejs/kit';

/** Per-server accept URLs are legacy; federation invites use `/u/federation/accept?token=...` (server-agnostic). */
export const load = async ({ url }: { url: URL }) => {
	const token = url.searchParams.get('token') ?? '';
	const dest = token
		? `/u/federation/accept?token=${encodeURIComponent(token)}`
		: '/u/federation/accept';
	redirect(302, dest);
};
