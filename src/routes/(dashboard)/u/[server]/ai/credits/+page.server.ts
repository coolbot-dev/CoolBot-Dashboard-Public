import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { enforcePermission } from '$lib/permissions';
import { AI_DISABLED_MESSAGE, getGuildAiAvailability } from '$lib/server/aiKillSwitch';

export const load: PageServerLoad = async ({ params, locals, parent, cookies, fetch }) => {
	const session = await locals.getSession();

	if (!session?.user?.id) {
		redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/ai/credits`)}`);
	}

	// Get server, config, permissions, and owner info from parent layout
	const { server, config, permissions } = await parent();

	// Enforce permission: user must have manage permission
	enforcePermission(permissions, 'manage', params.server);

	return {
		server,
		config,
		permissions,
		serverId: params.server,
		userId: session.user.id,
		aiGloballyDisabled: (await getGuildAiAvailability(fetch, params.server, session)).disabled,
		aiDisabledReason: AI_DISABLED_MESSAGE,
		basePath: 'u'
	};
};
