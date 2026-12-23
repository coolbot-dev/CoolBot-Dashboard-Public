import { getApiJWTFromSession } from './jwt';
import { getApiBaseUrl } from './runtimeEnv';
const OWNER_CHECK_TTL_MS = 300000;
const OWNER_CHECK_MAX_ENTRIES = 500;

type OwnerCheckCacheEntry = {
	expiresAt: number;
	isOwner: boolean;
};
export type OwnerCheckResult = {
	isOwner: boolean;
	reason?: string;
	status?: number;
};

const ownerCheckCache = new Map<string, OwnerCheckCacheEntry>();

function getCachedOwnerStatus(userId: string): boolean | null {
	const cached = ownerCheckCache.get(userId);
	if (!cached) {
		return null;
	}

	if (cached.expiresAt <= Date.now()) {
		ownerCheckCache.delete(userId);
		return null;
	}

	return cached.isOwner;
}

function setCachedOwnerStatus(userId: string, isOwner: boolean): void {
	if (!isOwner) {
		// Avoid sticky lockouts after transient auth/config failures.
		ownerCheckCache.delete(userId);
		return;
	}
	ownerCheckCache.set(userId, {
		expiresAt: Date.now() + OWNER_CHECK_TTL_MS,
		isOwner
	});

	if (ownerCheckCache.size <= OWNER_CHECK_MAX_ENTRIES) {
		return;
	}

	const oldestKey = ownerCheckCache.keys().next().value as string | undefined;
	if (oldestKey) {
		ownerCheckCache.delete(oldestKey);
	}
}

function parseOwnerStatus(payload: any): boolean {
	if (typeof payload === 'boolean') {
		return payload;
	}

	if (!payload || typeof payload !== 'object') {
		return false;
	}

	if (typeof payload.isOwner === 'boolean') {
		return payload.isOwner;
	}

	if (typeof payload.owner === 'boolean') {
		return payload.owner;
	}

	const data = (payload as any).data;
	if (typeof data === 'boolean') {
		return data;
	}

	if (data && typeof data === 'object' && typeof data.isOwner === 'boolean') {
		return data.isOwner;
	}

	return false;
}

export async function checkIsOwnerSession(fetchImpl: typeof fetch, session: any): Promise<boolean> {
	const result = await checkIsOwnerSessionDetailed(fetchImpl, session);
	return result.isOwner;
}

export async function checkIsOwnerSessionDetailed(
	fetchImpl: typeof fetch,
	session: any
): Promise<OwnerCheckResult> {
	const userId = session?.user?.id;
	if (!userId) {
		return { isOwner: false, reason: 'No session user id' };
	}

	const cached = getCachedOwnerStatus(userId);
	if (cached !== null) {
		return { isOwner: cached };
	}

	const jwt = getApiJWTFromSession(session);
	if (!jwt) {
		return { isOwner: false, reason: 'Missing API JWT for owner check' };
	}

	try {
		const response = await fetchImpl(`${getApiBaseUrl()}/users/isowner`, {
			method: 'GET',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${jwt}`
			}
		});

		if (!response.ok) {
			const body = await response.text().catch(() => '');
			return {
				isOwner: false,
				status: response.status,
				reason: body || `Owner check failed (${response.status})`
			};
		}

		const payload = await response.json().catch(() => null);
		if (payload && typeof payload === 'object' && (payload as any).success === false) {
			return {
				isOwner: false,
				reason: (payload as any)?.error?.message || 'Owner check API returned error payload'
			};
		}
		const isOwner = parseOwnerStatus(payload);
		setCachedOwnerStatus(userId, isOwner);
		return isOwner
			? { isOwner: true }
			: { isOwner: false, reason: 'Owner check returned false (not owner or ID conversion failed)' };
	} catch {
		return { isOwner: false, reason: 'Owner check request failed' };
	}
}

