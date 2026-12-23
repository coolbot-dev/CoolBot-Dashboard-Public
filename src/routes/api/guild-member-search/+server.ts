import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

function normalizeMember(member: any) {
  const id = String(member?.object_id ?? member?.id ?? '').trim();
  if (!id) {
    return null;
  }

  const displayName = String(
    member?.object_name ?? member?.global_name ?? member?.user_name ?? member?.username ?? id
  ).trim() || id;
  const username = String(
    member?.user_name ?? member?.username ?? member?.global_name ?? member?.object_name ?? displayName
  ).trim() || displayName;

  return {
    id,
    displayName,
    username,
    avatarUrl: member?.avatar_url ? String(member.avatar_url) : null
  };
}

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { serverId, query, limit = 8 } = await request.json();
    const normalizedServerId = String(serverId ?? '').trim();
    const normalizedQuery = String(query ?? '').trim();
    const normalizedLimit = Math.max(1, Math.min(Number(limit) || 8, 25));

    if (!normalizedServerId || !normalizedQuery) {
      return json({ error: 'Missing serverId or query' }, { status: 400 });
    }

    const response = await apiFetch(
      fetch,
      `/guilds/members/search?guild=${encodeURIComponent(normalizedServerId)}&q=${encodeURIComponent(normalizedQuery)}&limit=${normalizedLimit}`,
      session,
      {},
      cookies
    );

    if (!response.ok) {
      const errorText = await response.text();
      return json({ error: errorText || 'Failed to search guild members' }, { status: response.status });
    }

    const payload = await response.json();
    const members = Array.isArray(payload?.data?.members) ? payload.data.members : [];

    return json({
      success: true,
      members: members.map(normalizeMember).filter(Boolean)
    });
  } catch (error) {
    console.error('[POST /api/guild-member-search] Error:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};
