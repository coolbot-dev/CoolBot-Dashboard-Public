import { env } from '$env/dynamic/private';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getApiBearerTokenOrDevFallback } from '$lib/server/runtimeEnv';

const API_BASE_URL = env.API_BASE_URL || 'http://localhost:8080';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const GET: RequestHandler = async () => {
  try {
    const featureMetadata = await fetch(
      `${API_BASE_URL}/feature_metadata`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${getApiBearerTokenOrDevFallback()}`,
        },
      }
    ).catch(() => null);

    if (!featureMetadata || !featureMetadata.ok) {
      return json({ metadata: {} }, { status: 200 });
    }

    const metadata = await ApiResponseHandler.handleResponse(featureMetadata);
    return json({ metadata }, { status: 200 });
  } catch (error) {
    console.error('Error fetching feature metadata:', error);
    return json({ metadata: {} }, { status: 200 });
  }
};



