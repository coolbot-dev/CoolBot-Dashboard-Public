import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { aiDisabledResponse, getGuildAiAvailability } from '$lib/server/aiKillSwitch';

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  try {

    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const serverId = (body as any)?.serverId;
    const messages = (body as any)?.messages;
    const modelId = (body as any)?.modelId;
    const timezone = (body as any)?.timezone;

    if (!serverId) {
      return json({ error: 'Missing serverId' }, { status: 400 });
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      return json({ error: 'messages array is required and must not be empty' }, { status: 400 });
    }

    if ((await getGuildAiAvailability(fetch, serverId, session)).disabled) return aiDisabledResponse();

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 300000); // 5 min for analytics chat (RAG + tools)

    try {
      const response = await apiFetch(
        fetch,
        `/analytics/guilds/${serverId}/chat`,
        session,
        {
          useV2: true,
          method: 'POST',
          body: JSON.stringify({ messages, modelId, ...(timezone && { timezone }) }),
          signal: controller.signal
        },
        cookies
      );

      clearTimeout(timeoutId);

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        return json(
          { error: (err as any)?.error || 'Chat failed', statusCode: response.status },
          { status: response.status }
        );
      }

      const data = await ApiResponseHandler.handleResponse(response);
      const out = (data as any)?.data ?? data;
      return json({ success: true, ...out });
    } catch (fetchError: any) {
      clearTimeout(timeoutId);
      if (fetchError.name === 'AbortError') {
        return json({ error: 'Request timeout' }, { status: 504 });
      }
      if (fetchError.message?.includes('fetch')) {
        return json({ error: 'Unable to reach API server' }, { status: 503 });
      }
      throw fetchError;
    }
  } catch (error) {
    console.error('Error in v2/analytics/chat API:', error);
    return json({
      error: error instanceof Error ? error.message : 'Internal server error'
    }, { status: 500 });
  }
};
