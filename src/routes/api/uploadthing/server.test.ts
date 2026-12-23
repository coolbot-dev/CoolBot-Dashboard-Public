import { beforeEach, describe, expect, it, vi } from 'vitest';

const handlerMock = vi.fn();

vi.mock('$env/dynamic/private', () => ({
	env: {
		UPLOADTHING_TOKEN: 'uploadthing-test-token'
	}
}));

vi.mock('$lib/server/uploadthing', () => ({
	ourFileRouter: {}
}));

vi.mock('uploadthing/server', () => ({
	createRouteHandler: vi.fn(() => handlerMock)
}));

async function loadRoute() {
	vi.resetModules();
	const route = await import('./+server');
	return route;
}

describe('/api/uploadthing', () => {
	beforeEach(() => {
		handlerMock.mockReset();
		handlerMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
	});

	it('returns 401 when the request is unauthenticated', async () => {
		const { POST } = await loadRoute();
		const response = await POST({
			request: new Request('https://dashboard.test/api/uploadthing', { method: 'POST' }),
			locals: {
				auth: vi.fn().mockResolvedValue(null)
			}
		} as never);

		expect(response.status).toBe(401);
		expect(handlerMock).not.toHaveBeenCalled();
	});

	it('forwards authenticated requests to the uploadthing handler', async () => {
		const { POST } = await loadRoute();
		const request = new Request('https://dashboard.test/api/uploadthing', { method: 'POST' });
		await POST({
			request,
			locals: {
				auth: vi.fn().mockResolvedValue({ user: { id: 'user-123' } })
			}
		} as never);

		expect(handlerMock).toHaveBeenCalledTimes(1);
		expect(handlerMock.mock.calls[0][0].request).toBe(request);
	});
});
