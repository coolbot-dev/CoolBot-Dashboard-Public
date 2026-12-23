import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendMock = vi.fn();
const apiFetchMock = vi.fn();

vi.mock('@openrouter/sdk', () => ({
	OpenRouter: class OpenRouterMock {
		chat = { send: sendMock };
	}
}));

vi.mock('$lib/server/apiClient', () => ({
	apiFetch: apiFetchMock
}));

async function loadRoute() {
	vi.resetModules();
	const route = await import('./+server');
	return route.POST;
}

describe('/api/ai-embeddings/rag-chat', () => {
	beforeEach(() => {
		sendMock.mockReset();
		apiFetchMock.mockReset();
		vi.restoreAllMocks();
	});

	it('returns 401 when unauthenticated', async () => {
		const POST = await loadRoute();
		const response = await POST({
			request: new Request('https://dashboard.test/api/ai-embeddings/rag-chat', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					guildId: 'guild-1',
					messages: [{ role: 'user', content: 'hello' }]
				})
			}),
			locals: {
				getSession: vi.fn().mockResolvedValue(null)
			},
			cookies: {}
		} as never);

		expect(response.status).toBe(401);
	});

	it('returns 503 when the provider key is not configured', async () => {
		delete process.env.OPENROUTER_API_KEY;
		apiFetchMock.mockResolvedValueOnce({
			ok: true,
			json: async () => ({ data: { aiFeatureEnabled: true } })
		});

		const POST = await loadRoute();
		const response = await POST({
			request: new Request('https://dashboard.test/api/ai-embeddings/rag-chat', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					guildId: 'guild-1',
					messages: [{ role: 'user', content: 'hello' }]
				})
			}),
			locals: {
				getSession: vi.fn().mockResolvedValue({ user: { id: 'user-1' } })
			},
			cookies: {}
		} as never);

		expect(response.status).toBe(503);
		expect(sendMock).not.toHaveBeenCalled();
	});
});
