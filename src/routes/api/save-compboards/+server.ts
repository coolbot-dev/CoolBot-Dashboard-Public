import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { generateApiJWT } from '$lib/server/jwt';
import { env } from '$env/dynamic/private';

const API_BASE_URL = env.API_BASE_URL || 'http://localhost:8080';

export const POST: RequestHandler = async ({ request, locals }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { userId, boardMap } = await request.json();
    
    if (!userId || !boardMap) {
      return json({ error: 'Missing required parameters' }, { status: 400 });
    }

    // Validate: must be an object with keys '1'-'7' and number values
    for (let i = 1; i <= 7; i++) {
      if (typeof boardMap[i.toString()] !== 'number') {
        return json({ error: 'Invalid board map format' }, { status: 400 });
      }
    }

    // Forward to API with timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

    // Generate JWT token for API authentication
    const jwtToken = generateApiJWT(userId);
    
    try {
      const apiRes = await fetch(
        `${API_BASE_URL}/users/compboards`,
        {
          method: 'PUT',
          headers: {
            Authorization: 'Bearer ' + jwtToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(boardMap),
          signal: controller.signal
        }
      );

      clearTimeout(timeoutId);

      if (!apiRes.ok) {
        let errorMessage = 'Failed to save compboards';
        try {
          const errorData = await ApiResponseHandler.handleResponse(apiRes);
          errorMessage = typeof errorData === 'string' ? errorData : JSON.stringify(errorData);
        } catch (e) {
          console.error('Failed to parse error response:', e);
        }

        return json({ 
          error: errorMessage,
          statusCode: apiRes.status 
        }, { status: apiRes.status });
      }

      let responseData;
      try {
        responseData = await ApiResponseHandler.handleResponse(apiRes);
      } catch (e) {
        console.error('Failed to parse response:', e);
        responseData = 'Saved successfully';
      }

      return json({ 
        success: true,
        data: responseData
      });

    } catch (fetchError: any) {
      clearTimeout(timeoutId);
      
      // Handle timeout
      if (fetchError.name === 'AbortError') {
        console.error('[save-compboards] Request timeout');
        return json({ error: 'Request timeout' }, { status: 504 });
      }
      
      throw fetchError;
    }

  } catch (error) {
    console.error('Error in save-compboards API:', error);
    return json({ 
      error: error instanceof Error ? error.message : 'Internal server error' 
    }, { status: 500 });
  }
};

