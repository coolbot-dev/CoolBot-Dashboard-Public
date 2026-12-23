import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

export type RosterPermissionsSnapshot = {
	canCreate: boolean;
	canManage: boolean;
	canView: boolean;
};

/**
 * Loads roster permissions from the same V2 guild context as the server layout.
 * Use in form actions where `parent()` is not available.
 */
export async function loadRosterPermissionsForGuildAction(
	fetchImpl: typeof fetch,
	session: { user?: { id?: string | null } | null },
	cookies: { get: (name: string) => string | undefined },
	guildId: string
): Promise<RosterPermissionsSnapshot | null> {
	if (!session?.user?.id) {
		return null;
	}
	const contextRes = await apiFetch(
		fetchImpl,
		`/guilds/${guildId}/context`,
		session,
		{ useV2: true },
		cookies
	);
	if (!contextRes.ok) {
		return null;
	}
	try {
		const context = await ApiResponseHandler.handleResponse(contextRes);
		const data = (context as { data?: unknown })?.data ?? context;
		const permissions =
			typeof data === 'object' && data !== null && 'permissions' in data
				? (data as { permissions?: Record<string, unknown> }).permissions
				: null;
		const rp = permissions?.rosterPermissions as
			| { create?: boolean; manage?: boolean; view?: boolean }
			| undefined;
		return {
			canCreate: rp?.create ?? false,
			canManage: rp?.manage ?? false,
			canView: rp?.view ?? false
		};
	} catch {
		return null;
	}
}
