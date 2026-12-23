import { beforeEach, describe, expect, it, vi } from 'vitest';

const customersCreateMock = vi.fn();
const checkoutCreateMock = vi.fn();
const apiFetchMock = vi.fn();

vi.mock('stripe', () => ({
	default: class StripeMock {
		customers = { create: customersCreateMock };
		checkout = { sessions: { create: checkoutCreateMock } };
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

describe('/api/ai-credits/subscribe', () => {
	beforeEach(() => {
		customersCreateMock.mockReset();
		checkoutCreateMock.mockReset();
		apiFetchMock.mockReset();
		customersCreateMock.mockResolvedValue({ id: 'cus_123' });
		checkoutCreateMock.mockResolvedValue({ id: 'cs_123', url: 'https://stripe.test/session' });
		apiFetchMock.mockResolvedValue({
			ok: true,
			json: async () => ({ data: {} })
		});
	});

	it('returns 401 without a session', async () => {
		const POST = await loadRoute();
		const response = await POST({
			request: new Request('https://dashboard.test/api/ai-credits/subscribe', {
				method: 'POST',
				body: JSON.stringify({ guildId: 'guild-1', priceId: 'price_123' }),
				headers: { 'content-type': 'application/json' }
			}),
			locals: {
				getSession: vi.fn().mockResolvedValue(null)
			},
			cookies: {},
			url: new URL('https://dashboard.test/api/ai-credits/subscribe')
		} as never);

		expect(response.status).toBe(401);
	});

	it('rejects off-origin redirect URLs', async () => {
		const POST = await loadRoute();
		const response = await POST({
			request: new Request('https://dashboard.test/api/ai-credits/subscribe', {
				method: 'POST',
				body: JSON.stringify({
					guildId: 'guild-1',
					priceId: 'price_123',
					successUrl: 'https://evil.example/success',
					cancelUrl: 'https://evil.example/cancel'
				}),
				headers: { 'content-type': 'application/json' }
			}),
			locals: {
				getSession: vi.fn().mockResolvedValue({ user: { id: 'user-1' } })
			},
			cookies: {},
			url: new URL('https://dashboard.test/api/ai-credits/subscribe')
		} as never);

		expect(response.status).toBe(400);
		expect(checkoutCreateMock).not.toHaveBeenCalled();
	});
});
