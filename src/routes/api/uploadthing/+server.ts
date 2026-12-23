import { env } from '$env/dynamic/private';
import { ourFileRouter } from '$lib/server/uploadthing';
import type { RequestHandler } from '@sveltejs/kit';
import { createRouteHandler } from 'uploadthing/server';

const handlers = createRouteHandler({
	router: ourFileRouter,
	config: {
		token: env.UPLOADTHING_TOKEN
	}
});

const handleUploadthing: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) {
		return new Response(JSON.stringify({ error: 'Unauthorized' }), {
			status: 401,
			headers: { 'content-type': 'application/json' }
		});
	}

	return handlers(event);
};

export const GET = handleUploadthing;
export const POST = handleUploadthing;
