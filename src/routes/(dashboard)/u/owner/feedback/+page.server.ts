import { redirect } from '@sveltejs/kit';

export const load = async ({ parent, fetch }) => {
	const parentData = await parent();
	const session = parentData?.session;
	if (!session?.user?.id) {
		redirect(307, '/auth/signin');
	}
	// Owner layout already enforces owner; we just load feedback list here if needed server-side
	// For now the page will fetch client-side so we don't need to pass data
	return {};
};
