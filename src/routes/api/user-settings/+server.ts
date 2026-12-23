import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import clientPromise from '$lib/mongodb';
import { ObjectId } from 'mongodb';

const DBNAME = process.env.MONGODB_DBNAME || 'mock-db';

/** Valid 24-char hex ObjectId string; adapter uses this for user._id. */
function isValidObjectIdHex(s: string): boolean {
  return typeof s === 'string' && /^[a-f0-9]{24}$/i.test(s);
}

export const GET: RequestHandler = async ({ locals }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isValidObjectIdHex(session.user.id)) {
      return json({ sidebarSettings: null });
    }

    const client = await clientPromise;
    const db = client.db(DBNAME);
    const user = await db
      .collection('users')
      .findOne(
        { _id: new ObjectId(session.user.id) },
        { projection: { sidebarSettings: 1, dashboardLayouts: 1 } }
      );

    return json({
      sidebarSettings: user?.sidebarSettings ?? null,
      dashboardLayouts: user?.dashboardLayouts ?? null
    });
  } catch (err: any) {
    console.error('[GET /api/user-settings] Error:', err);
    return json({ sidebarSettings: null, dashboardLayouts: null });
  }
};

export const PUT: RequestHandler = async ({ request, locals }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isValidObjectIdHex(session.user.id)) {
      return json({ error: 'Invalid user' }, { status: 400 });
    }

    const body = await request.json();
    const { sidebarSettings, dashboardLayouts } = body;

    const updatePayload: Record<string, unknown> = {};

    if (sidebarSettings !== undefined) {
      if (!sidebarSettings || typeof sidebarSettings !== 'object') {
        return json({ error: 'Invalid sidebarSettings payload' }, { status: 400 });
      }
      updatePayload.sidebarSettings = sidebarSettings;
    }

    if (dashboardLayouts !== undefined) {
      if (!dashboardLayouts || typeof dashboardLayouts !== 'object') {
        return json({ error: 'Invalid dashboardLayouts payload' }, { status: 400 });
      }
      updatePayload.dashboardLayouts = dashboardLayouts;
    }

    if (Object.keys(updatePayload).length === 0) {
      return json({ error: 'Invalid payload' }, { status: 400 });
    }

    const client = await clientPromise;
    const db = client.db(DBNAME);
    await db
      .collection('users')
      .updateOne(
        { _id: new ObjectId(session.user.id) },
        { $set: updatePayload },
        { upsert: false }
      );

    return json({ success: true });
  } catch (err: any) {
    console.error('[PUT /api/user-settings] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};
