import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { serverId, query, minScore, limit } = await request.json();
    
    if (!serverId || !query) {
      return json({ error: 'Missing required parameters' }, { status: 400 });
    }

    // Build query parameters
    const queryParams = new URLSearchParams({
      q: query
    });
    
    if (minScore !== undefined) {
      queryParams.set('minScore', minScore.toString());
    }
    
    if (limit !== undefined) {
      queryParams.set('limit', limit.toString());
    }

    // Fetch search results from the analytics API
    const searchResponse = await apiFetch(
      fetch,
      `/analytics/search/${serverId}?${queryParams.toString()}`,
      session,
      { },
      cookies
    );

    if (!searchResponse.ok) {
      return json({ 
        error: `Failed to search users (${searchResponse.status})` 
      }, { status: searchResponse.status });
    }

    const searchData = await ApiResponseHandler.handleResponse(searchResponse);
    const searchResults = (searchData as any)?.data || searchData;

    // Transform the results to match the expected format
    const transformedResults = {
      items: searchResults.results?.map((result: any) => ({
        userId: result.member?.object_id,
        username: result.member?.user_name,
        displayName: result.member?.object_name,
        avatar: result.member?.avatar_url,
        discriminator: result.member?.discriminator,
        engagementScore: result.analytics?.engagementScore || 0,
        avgMessagesPerDay: result.analytics?.avgMessagesPerDay || 0,
        avgVoiceMinutesPerDay: result.analytics?.avgVoiceMinutesPerDay || 0,
        lastUpdated: result.analytics?.lastUpdated,
        member: result.member
      })) || [],
      total: searchResults.total || 0,
      query: searchResults.query || query,
      minScore: searchResults.minScore
    };

    return json({ 
      success: true, 
      data: transformedResults 
    });

  } catch (error) {
    console.error('Error in analytics-search API:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};
