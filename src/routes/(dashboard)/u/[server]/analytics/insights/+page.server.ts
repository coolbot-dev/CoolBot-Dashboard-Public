import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, locals, parent, fetch, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/analytics/insights`)}`);
  }

  const serverId = params.server;

  if (!serverId) {
    throw error(400, 'Server ID is required');
  }

  // Get server, permissions, and owner info from parent layout
  const { server, permissions } = await parent();

  // Enforce analytics access
  enforcePermission(permissions, 'analytics', serverId);

  // Fetch insights
  let insights = null;
  let insightsError = null;
  
  try {
    const insightsResponse = await fetch('/api/v2/analytics/insights', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ serverId })
    });

    if (insightsResponse.ok) {
      const data = await insightsResponse.json();
      insights = data?.data || data;
    } else {
      insightsError = `Failed to load insights (${insightsResponse.status})`;
    }
  } catch (err) {
    console.error('Failed to load insights:', err);
    insightsError = 'Failed to load insights data';
  }

  return {
    server,
    serverId,
    insights,
    insightsError,
    basePath: 'u'
  };
};
