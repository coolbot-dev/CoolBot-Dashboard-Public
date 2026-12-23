import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { generateApiJWT } from '$lib/server/jwt';

export const GET: RequestHandler = async ({ locals }) => {
  try {
    const session = await locals.getSession();

    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    return json({
      success: true,
      jwt: generateApiJWT(session.user.id, {
        expiresIn: '5m',
        audience: 'dashboard-ws',
        additionalClaims: {
          scope: 'ws'
        }
      })
    });
  } catch (error) {
    console.error('[WS] Failed to issue websocket token:', error);
    return json({ error: 'Failed to issue websocket token' }, { status: 500 });
  }
};
