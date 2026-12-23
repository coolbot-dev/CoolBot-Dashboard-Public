import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const load: PageServerLoad = async ({ params, url, locals, parent, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/analytics/users`)}`);
  }

  const serverId = params.server;

  if (!serverId) {
    throw error(400, 'Server ID is required');
  }

  // Get server, permissions, and owner info from parent layout
  const { server, permissions } = await parent();

  // Enforce analytics access
  enforcePermission(permissions, 'analytics', serverId);

  // Parse pagination and sorting
  const page = parseInt(url.searchParams.get('page') || '1');
  const pageSize = parseInt(url.searchParams.get('pageSize') || '50');
  const sort = url.searchParams.get('sort') || 'score';
  const order = url.searchParams.get('order') || 'desc';
  const search = url.searchParams.get('search') || '';

  // Fetch users data
  let usersData = null;
  let usersError = null;

  try {
    // If there's a search term, use the search endpoint instead of the list endpoint
    if (search && search.trim()) {
      // Use search endpoint - increase limit to get all matches, we'll paginate on the frontend
      const searchParams = new URLSearchParams({
        q: search.trim(),
        limit: Math.max(pageSize * 10, 500).toString(), // Get more results for proper pagination
        minScore: '0' // Don't filter by score in search
      });

      const searchUrl = `/analytics/search/${serverId}?${searchParams.toString()}`;

      const searchResponse = await apiFetch(
        fetch,
        searchUrl,
        session,
        { useV2: true },
        cookies
      );

      if (searchResponse.ok) {
        const searchData = await ApiResponseHandler.handleResponse(searchResponse);
        // ApiResponseHandler.handleResponse() extracts the 'data' field from standardized responses
        // So searchData is already the response object with results, total, etc.
        
        // Transform search results to match the expected format
        const rawResults = searchData?.results || [];

        let results = rawResults.map((result: any) => ({
          userId: result.member?.object_id,
          username: result.member?.user_name,
          displayName: result.member?.object_name,
          avatar: result.member?.avatar_url,
          engagementScore: result.analytics?.engagementScore || 0,
          avgMessagesPerDay: result.analytics?.avgMessagesPerDay || 0,
          avgVoiceMinutesPerDay: result.analytics?.avgVoiceMinutesPerDay || 0,
          lastUpdated: result.analytics?.lastUpdated,
          member: result.member
        }));

        // When searching, backend already sorts by match relevance (highest scores first)
        // Only apply user-specified sorting if explicitly requested (not 'score' or 'relevance')
        // This preserves search relevance while allowing manual sorting
        if (sort && order && sort !== 'score' && sort !== 'relevance') {
          results.sort((a: any, b: any) => {
            let aVal: any, bVal: any;
            switch (sort) {
              case 'messages':
                aVal = a.avgMessagesPerDay || 0;
                bVal = b.avgMessagesPerDay || 0;
                break;
              case 'voice':
                aVal = a.avgVoiceMinutesPerDay || 0;
                bVal = b.avgVoiceMinutesPerDay || 0;
                break;
              case 'updated':
                aVal = a.lastUpdated || '';
                bVal = b.lastUpdated || '';
                break;
              default:
                return 0;
            }
            if (aVal < bVal) return order === 'asc' ? -1 : 1;
            if (aVal > bVal) return order === 'asc' ? 1 : -1;
            return 0;
          });
        }

        // Apply pagination - show actual number of results, not forced 50
        const start = (page - 1) * pageSize;
        const end = Math.min(start + pageSize, results.length);
        const paginatedResults = results.slice(start, end);

        usersData = {
          items: paginatedResults,
          total: searchData?.total || results.length, // Use API total (number of search matches found)
          page,
          pageSize,
          hasMore: end < results.length
        };
      } else {
        const errorText = await searchResponse.text();
        console.error('[Users Search] Search failed:', {
          status: searchResponse.status,
          error: errorText.substring(0, 500)
        });
        usersError = `Failed to search users (${searchResponse.status})`;
      }
    } else {
      // No search term, use regular list endpoint
      const queryParams = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
        sort,
        order
      });

      const usersPath = `/analytics/guilds/${serverId}/users?${queryParams.toString()}`;
      const usersResponse = await apiFetch(
        fetch,
        usersPath,
        session,
        { useV2: true },
        cookies
      );

      if (usersResponse.ok) {
        const data = await usersResponse.json();
        usersData = data?.data || data;
      } else {
        usersError = `Failed to load users data (${usersResponse.status})`;
      }
    }
  } catch (err) {
    console.error('Failed to load users:', err);
    usersError = 'Failed to load users data';
  }

  return {
    server,
    serverId,
    usersData,
    usersError,
    pagination: {
      currentPage: page,
      pageSize,
      sort,
      order
    },
    search,
    basePath: 'u'
  };
};

