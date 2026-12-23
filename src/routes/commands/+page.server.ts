import { env } from '$env/dynamic/private';
import { getApiBearerTokenOrDevFallback } from '$lib/server/runtimeEnv';
import { ApiResponseHandler } from "$lib/apiResponseHandler"

const API_BASE_URL = env.API_BASE_URL || 'http://localhost:8080';

export async function load({ fetch, params, locals }) {
  const session = await locals.getSession()
  
  // Load global commands (public endpoint - uses bearer token)
  let url = API_BASE_URL + "/commands"
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${getApiBearerTokenOrDevFallback()}`,
    },
  })
  const apiResponse = await ApiResponseHandler.handleResponse(res)

  let json = { apiRes: apiResponse }

  return { 
    json,
    userId: session?.user?.id || null,
    isLoggedIn: !!session?.user?.id
  }
}
