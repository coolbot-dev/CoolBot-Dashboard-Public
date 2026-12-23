import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Fetch the executive hangar availability and open time
    const res = await apiFetch(
      fetch,
      '/exhang_open_time',
      session,
      {},
      cookies
    );

    if (!res.ok) {
      return json({ 
        error: 'Failed to fetch hangar status',
        statusCode: res.status 
      }, { status: res.status });
    }

    let initialOpenTime = null;
    let hangarAvailable: boolean | null = null;

    // New API returns JSON with SC_HANGAR_AVAILABLE and SC_HANGAR_OPEN_TIME
    const text = await res.text();
    try {
      const jsonData = JSON.parse(text);
      if (typeof jsonData === 'object' && jsonData) {
        if ('SC_HANGAR_AVAILABLE' in jsonData) {
          const val = String(jsonData.SC_HANGAR_AVAILABLE).toLowerCase();
          hangarAvailable = val === 'true';
        }
        if ('SC_HANGAR_OPEN_TIME' in jsonData) {
          initialOpenTime = String(jsonData.SC_HANGAR_OPEN_TIME);
        }
      }
    } catch {
      // Fallback to previous behavior if not JSON
      initialOpenTime = text;
    }

    return json({ 
      success: true, 
      data: {
        initialOpenTime,
        hangarAvailable
      }
    });

  } catch (error) {
    console.error('Error in hangar-status API:', error);
    return json({ 
      error: error instanceof Error ? error.message : 'Internal server error' 
    }, { status: 500 });
  }
};

