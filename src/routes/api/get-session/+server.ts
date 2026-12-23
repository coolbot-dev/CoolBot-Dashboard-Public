import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals }) => {
  try {
    const session = await locals.getSession();
    if (!session) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    return json({ 
      success: true,
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email
      }
    });
  } catch (error) {
    console.error('Error in get-session API:', error);
    return json({ 
      error: error instanceof Error ? error.message : 'Internal server error' 
    }, { status: 500 });
  }
};



