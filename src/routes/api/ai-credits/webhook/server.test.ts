import { beforeEach, describe, expect, it, vi } from 'vitest';

const constructEventMock = vi.fn();
const listLineItemsMock = vi.fn();
const subscriptionsRetrieveMock = vi.fn();
const customersRetrieveMock = vi.fn();

vi.mock('stripe', () => ({
	default: class StripeMock {
		webhooks = { constructEvent: constructEventMock };
		checkout = { sessions: { listLineItems: listLineItemsMock } };
		subscriptions = { retrieve: subscriptionsRetrieveMock };
		customers = { retrieve: customersRetrieveMock };
	}
}));

async function loadRoute() {
	vi.resetModules();
	const route = await import('./+server');
	return route.POST;
}

describe('/api/ai-credits/webhook', () => {
	beforeEach(() => {
		constructEventMock.mockReset();
		listLineItemsMock.mockReset();
		subscriptionsRetrieveMock.mockReset();
		customersRetrieveMock.mockReset();
		vi.restoreAllMocks();
		vi.stubEnv('STRIPE_SECRET_KEY', 'stripe-secret');
		vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_test');
		vi.stubEnv('API_BASE_URL', 'https://api.coolbot.test');
		vi.stubEnv('API_BEARER_TOKEN', 'bearer-token');
		vi.stubEnv('STRIPE_PRICE_1M', 'price_1m');
	});

	it('returns 400 when the signature header is missing', async () => {
		const POST = await loadRoute();
		const response = await POST({
			request: new Request('https://dashboard.test/api/ai-credits/webhook', {
				method: 'POST',
				body: '{}'
			})
		} as never);

		expect(response.status).toBe(400);
	});

	it('does not process the same Stripe event ID twice', async () => {
		const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
			new Response(JSON.stringify({ ok: true }), { status: 200 })
		);
		constructEventMock.mockReturnValue({
			id: 'evt_duplicate',
			type: 'checkout.session.completed',
			data: {
				object: {
					id: 'cs_123',
					metadata: { guildId: 'guild-1', userId: 'user-1' },
					payment_intent: 'pi_123',
					subscription: null
				}
			}
		});
		listLineItemsMock.mockResolvedValue({
			data: [{ price: { id: 'price_1m' }, quantity: 1 }]
		});

		const POST = await loadRoute();
		const createRequest = () =>
			new Request('https://dashboard.test/api/ai-credits/webhook', {
				method: 'POST',
				body: '{}',
				headers: { 'stripe-signature': 'sig_123' }
			});

		const first = await POST({ request: createRequest() } as never);
		const second = await POST({ request: createRequest() } as never);

		expect(first.status).toBe(200);
		expect(second.status).toBe(200);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});
