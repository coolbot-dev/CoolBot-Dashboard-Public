import type { PageServerLoad } from './$types';
import { fail } from '@sveltejs/kit';
import { enforcePermission } from "$lib/permissions.js"
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession()
  if (!session?.user?.id) {
    throw new Error("Unauthorized");
  }

  // Get server, config, permissions, and owner info from parent layout (fast data)
  const { server, config, permissions, botNotifications } = await parent();

  let branding = null;
  try {
    const brandingResponse = await Promise.race([
      apiFetch(
        fetch,
        `/guilds/${params.server}/branding`,
        session,
        { method: 'GET', useV2: true },
        cookies
      ),
      new Promise<Response>((_, reject) =>
        setTimeout(() => reject(new Error('Branding request timed out')), 4000)
      )
    ]);

    if (brandingResponse.ok) {
      const brandingPayload = await brandingResponse.json().catch(() => null);
      branding = brandingPayload?.data ?? null;
    }
  } catch (error) {
    console.error('Failed to load branding data for edit page:', error);
  }

  // Enforce permission: user must have manage permission
  enforcePermission(permissions, 'manage', params.server);
  
  // Return fast data immediately - heavy data (feature metadata, full server data) 
  // will be loaded client-side via API proxies
  return {
    server,
    config,
    permissions,
    basePath: "u",
    serverId: params.server,
    userId: session.user.id,
    branding,
    botNotifications: botNotifications ?? null
  };
};

export const actions = {
  saveBotNotifications: async ({ request, params, locals, cookies, fetch }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return fail(401, { botNotifMessage: 'Unauthorized' });
    }

    const form = await request.formData();
    const raw = String(form.get('botNotificationsChannelId') ?? '').trim();
    const body =
      raw === '' ? { botNotificationsChannelId: null } : { botNotificationsChannelId: raw };

    const response = await apiFetch(
      fetch,
      `/guilds/${params.server}/bot-notifications`,
      session,
      {
        useV2: true,
        method: 'PATCH',
        body: JSON.stringify(body)
      },
      cookies
    );

    if (!response.ok) {
      const text = await response.text();
      return fail(400, { botNotifMessage: text || `Request failed (${response.status})` });
    }

    await ApiResponseHandler.handleResponse(response);
    return { botNotifSuccess: true, botNotifMessage: 'Notification channel saved.' };
  }
};
