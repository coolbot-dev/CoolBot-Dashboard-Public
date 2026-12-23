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

    const { userId } = await request.json();
    
    if (!userId) {
      return json({ error: 'Missing required parameter: userId' }, { status: 400 });
    }

    // Generate JWT token for API authentication
    const jwtToken = generateApiJWT(userId);
    
    // Fetch compboards for this user
    const res = await fetch(
      `${API_BASE_URL}/users/compboards`,
      {
        method: 'GET',
        headers: {
          Authorization: 'Bearer ' + jwtToken,
        },
      }
    );

    if (!res.ok) {
      return json({ 
        error: 'Failed to fetch compboards data',
        statusCode: res.status 
      }, { status: res.status });
    }

    let boardCounts = {"1":0,"2":0,"3":0,"4":0,"5":0,"6":0,"7":0};
    try {
      const data = await ApiResponseHandler.handleResponse(res);
      // Ensure all 1-7 keys are present
      for (let i = 1; i <= 7; i++) {
        boardCounts[i.toString()] = typeof data[i] === 'number' ? data[i] : 0;
      }
    } catch (error) {
      console.error('Failed to parse compboards data:', error);
    }

    return json({ 
      success: true, 
      data: boardCounts 
    });

  } catch (error) {
    console.error('Error in compboards-data API:', error);
    return json({ 
      error: error instanceof Error ? error.message : 'Internal server error' 
    }, { status: 500 });
  }
};

