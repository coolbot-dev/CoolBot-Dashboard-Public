import { loadDashData } from '$lib/server/dash.js'
import { apiFetch } from '$lib/server/apiClient'

const LOGS_API_URL = process.env.COOLBOT_API_URL || process.env.API_BASE_URL || 'http://localhost:8080'

export async function load({ locals, fetch, cookies }) {
  const session = await locals.getSession()
  if (!session?.user?.id) {
    throw new Error("Unauthorized");
  }

  let servers = []
  let logFiles = []
  let error = null

  try {
    const { json } = await loadDashData(
      session.user.id,
      fetch,
      undefined,
      { },
      undefined,
      session,
      cookies
    )
    servers = json.servers || []
  } catch (err) {
    console.error('Failed to load servers:', err)
    servers = []
  }

  try {
    const logsPath = LOGS_API_URL.includes('/api/v1')
      ? "/logs"
      : "/api/v1/logs"

    const logsResponse = await apiFetch(
      fetch,
      logsPath,
      session,
      { },
      cookies
    )

    if (logsResponse.ok) {
      const logsRaw = await logsResponse.json()
      logFiles = logsRaw.data || logsRaw || []
    } else {
      error = `Failed to load logs: ${logsResponse.status} ${logsResponse.statusText}`
    }
  } catch (err) {
    console.error('Failed to load log files:', err)
    error = 'Failed to load log files from backend API'
  }

  return {
    session,
    servers,
    logFiles,
    error,
    basePath: "u"
  }
}

