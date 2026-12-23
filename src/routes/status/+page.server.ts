import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getApiBearerTokenOrDevFallback } from '$lib/server/runtimeEnv';
import { getSiteConfig } from '$lib/config/siteConfig';
import { env } from '$env/dynamic/private';

const API_BASE_URL_V2 = env.API_BASE_URL_V2 || 'http://localhost:8080/api/v2';

export const load: PageServerLoad = async ({ fetch }) => {
  try {
    const url = `${API_BASE_URL_V2}/status`;

    // Fetch status from public API endpoint (includes ping history)
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getApiBearerTokenOrDevFallback()}`
      }
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'No error body');
      console.error('[Status] Error response:', response.status, errorText);
      throw error(response.status, `Failed to fetch status: ${response.statusText}`);
    }

    const statusData = await response.json();

    return {
      site: getSiteConfig(),
      status: statusData.success ? statusData.data : statusData,
      pingHistory: statusData.success && statusData.data?.pingHistory ? statusData.data.pingHistory : []
    };
  } catch (e) {
    console.error('[Status] Error loading status:', e);
    if (e && typeof e === 'object' && 'status' in e) {
      throw e; // Re-throw SvelteKit errors
    }
    throw error(500, 'Failed to load status information');
  }
};
