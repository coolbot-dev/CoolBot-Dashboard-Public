import { createUploadthing } from 'uploadthing/server';
import type { FileRouter } from 'uploadthing/server';

const f = createUploadthing();

/**
 * Auth for uploadthing: runs on server before upload.
 * Validate the current Auth.js session from request cookies before allowing uploads.
 */
const auth = async (req: Request): Promise<{ id: string } | null> => {
	const cookie = req.headers.get('cookie');
	if (!cookie) return null;

	const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
	if (!host) return null;

	const proto = req.headers.get('x-forwarded-proto') ?? 'http';
	const sessionUrl = new URL('/auth/session', `${proto}://${host}`);

	const sessionRes = await fetch(sessionUrl, {
		headers: {
			cookie,
			accept: 'application/json'
		}
	});

	if (!sessionRes.ok) return null;

	const session = (await sessionRes.json()) as { user?: { id?: string } };
	const userId = session.user?.id;
	if (!userId) return null;

	return { id: userId };
};

export const ourFileRouter = {
	feedbackImage: f({
		image: {
			maxFileSize: '4MB',
			maxFileCount: 4
		}
	})
		.middleware(async ({ req }) => {
			const user = await auth(req);
			if (!user) throw new Error('Unauthorized');
			return { userId: user.id };
		})
		.onUploadComplete(async () => {}),
	kbImage: f({
		image: {
			maxFileSize: '4MB',
			maxFileCount: 8
		}
	})
		.middleware(async ({ req }) => {
			const user = await auth(req);
			if (!user) throw new Error('Unauthorized');
			return { userId: user.id };
		})
		.onUploadComplete(async () => {}),
	rosterMedia: f({
		image: {
			maxFileSize: '4MB',
			maxFileCount: 4
		}
	})
		.middleware(async ({ req }) => {
			const user = await auth(req);
			if (!user) throw new Error('Unauthorized');
			return { userId: user.id };
		})
		.onUploadComplete(async () => {}),
	pollMedia: f({
		image: {
			maxFileSize: '4MB',
			maxFileCount: 4
		}
	})
		.middleware(async ({ req }) => {
			const user = await auth(req);
			if (!user) throw new Error('Unauthorized');
			return { userId: user.id };
		})
		.onUploadComplete(async () => {}),
	showcaseBanner: f({
		image: {
			maxFileSize: '4MB',
			maxFileCount: 1
		}
	})
		.middleware(async ({ req }) => {
			const user = await auth(req);
			if (!user) throw new Error('Unauthorized');
			return { userId: user.id };
		})
		.onUploadComplete(async () => {}),
	brandingImage: f({
		image: {
			maxFileSize: '4MB',
			maxFileCount: 1
		}
	})
		.middleware(async ({ req }) => {
			const user = await auth(req);
			if (!user) throw new Error('Unauthorized');
			return { userId: user.id };
		})
		.onUploadComplete(async () => {}),
	embedImage: f({
		image: {
			maxFileSize: '4MB',
			maxFileCount: 1
		}
	})
		.middleware(async ({ req }) => {
			const user = await auth(req);
			if (!user) throw new Error('Unauthorized');
			return { userId: user.id };
		})
		.onUploadComplete(async () => {})
} satisfies FileRouter;

export type OurFileRouter = typeof ourFileRouter;
