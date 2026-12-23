import { apiFetch } from '$lib/server/apiClient';

async function getGuildContextPermissions(
	fetchImpl: typeof fetch,
	session: any,
	guildId: string,
	cookies: any
): Promise<Record<string, boolean> | null> {
	const contextRes = await apiFetch(fetchImpl, `/guilds/${guildId}/context`, session, { useV2: true }, cookies);
	if (!contextRes.ok) {
		return null;
	}

	const contextJson = await contextRes.json().catch(() => ({}));
	const contextData = (contextJson as any)?.data ?? contextJson;
	return contextData?.permissions ?? null;
}

export async function hasRsiComparePermission(
	fetchImpl: typeof fetch,
	session: any,
	guildId: string,
	cookies: any
): Promise<boolean> {
	const permissions = await getGuildContextPermissions(fetchImpl, session, guildId, cookies);
	return permissions?.rsiCompare === true;
}

export async function hasManagePermission(
	fetchImpl: typeof fetch,
	session: any,
	guildId: string,
	cookies: any
): Promise<boolean> {
	const permissions = await getGuildContextPermissions(fetchImpl, session, guildId, cookies);
	return permissions?.manage === true;
}
