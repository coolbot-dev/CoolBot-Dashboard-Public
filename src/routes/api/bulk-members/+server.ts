import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { serverId, memberIds } = await request.json();

    if (!serverId || !memberIds || !Array.isArray(memberIds)) {
      return json({ error: 'Missing serverId or memberIds array' }, { status: 400 });
    }

    // Fetch bulk member data using POST with JSON body
    const response = await apiFetch(
      fetch,
      `/guilds/members?guild=${serverId}`,
      session,
      {
        method: 'POST',
        extraHeaders: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberIds: memberIds
        })
      },
      cookies
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Failed to fetch bulk member data:', response.status, response.statusText, errorText);
      return json({ error: 'Failed to fetch bulk member data' }, { status: response.status });
    }

    const responseData = await response.json();
    
    // Extract members array from the response data structure
    const members = responseData?.data?.members || [];
    
    // Convert array response to object keyed by member ID for easier lookup
    const membersMap: Record<string, any> = {};
    if (Array.isArray(members)) {
      members.forEach((member: any) => {
        if (member && member.object_id) {
          membersMap[member.object_id] = member;
        }
      });
    }

    return json({ success: true, data: membersMap });
  } catch (error) {
    console.error('Error in bulk-members API:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};

