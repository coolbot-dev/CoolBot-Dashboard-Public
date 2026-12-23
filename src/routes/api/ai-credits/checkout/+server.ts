import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ensureStripeCustomerId, resolveCheckoutRedirectUrls } from '$lib/server/aiCreditsCheckout';
import { getStripeForCheckout } from '$lib/server/stripeClient';

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	try {
		const stripe = getStripeForCheckout();
		if (!stripe) {
			return json({ error: 'Stripe is not configured' }, { status: 503 });
		}

		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const body = await request.json();
		const { guildId, priceId, successUrl, cancelUrl } = body;

		if (!guildId || !priceId) {
			return json({ error: 'Missing required fields: guildId, priceId' }, { status: 400 });
		}

		const redirects = await resolveCheckoutRedirectUrls({ request, guildId, successUrl, cancelUrl });
		if (!redirects) {
			return json({ error: 'Redirect URLs must use the current dashboard origin.' }, { status: 400 });
		}

		const { apiFetch } = await import('$lib/server/apiClient');
		const stripeCustomerId = await ensureStripeCustomerId(stripe, apiFetch, fetch, session, guildId, cookies);

		const checkoutSession = await stripe.checkout.sessions.create({
			customer: stripeCustomerId,
			line_items: [
				{
					price: priceId,
					quantity: 1
				}
			],
			mode: 'payment',
			success_url: redirects.successUrl,
			cancel_url: redirects.cancelUrl,
			metadata: {
				guildId: guildId,
				userId: session.user.id
			}
		});

		return json({
			success: true,
			data: {
				sessionId: checkoutSession.id,
				url: checkoutSession.url
			}
		});
	} catch (err: any) {
		console.error('[POST /api/ai-credits/checkout] Error:', err);
		return json({ error: err.message || 'Internal server error' }, { status: 500 });
	}
};
