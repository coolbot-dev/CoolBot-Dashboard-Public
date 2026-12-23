import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { apiFetch } from '$lib/server/apiClient';

const LOGS_API_URL = process.env.COOLBOT_API_URL || process.env.API_BASE_URL || 'http://localhost:8080';

export const load: PageServerLoad = async ({ params, locals, fetch, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    throw error(401, 'Unauthorized');
  }

  const filename = decodeURIComponent(params.filename || '').trim();
  if (!filename) {
    throw error(400, 'Filename is required');
  }

  if (filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
    throw error(400, 'Invalid filename');
  }

  try {
    const logsPath = LOGS_API_URL.includes('/api/v1')
      ? `/logs/${encodeURIComponent(filename)}`
      : `/api/v1/logs/${encodeURIComponent(filename)}`;

    const logsResponse = await apiFetch(fetch, logsPath, session, { }, cookies);

    if (!logsResponse.ok) {
      throw error(logsResponse.status, `Failed to load log: ${logsResponse.status} ${logsResponse.statusText}`);
    }

    const rawContent = await logsResponse.text();

    return {
      filename,
      rawContent
    };
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'status' in err) {
      throw err;
    }
    throw error(500, 'Failed to load log content');
  }
};
