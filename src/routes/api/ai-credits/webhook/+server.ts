import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import Stripe from 'stripe';
import { markStripeEventProcessed } from '$lib/server/stripeWebhookIdempotency';
import { getStripeForWebhook } from '$lib/server/stripeClient';

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
function normalizeApiBaseUrl(rawValue: string | undefined): string {
	const raw = (rawValue || 'http://localhost:8080/api/v1').trim().replace(/\/+$/, '');
	if (raw.endsWith('/api/v1')) return raw;
	if (raw.endsWith('/api')) return `${raw}/v1`;
	return `${raw}/api/v1`;
}

const API_BASE_URL = normalizeApiBaseUrl(process.env.API_BASE_URL);
const API_BEARER_TOKEN = process.env.API_BEARER_TOKEN;

if (!webhookSecret) {
	console.error('[Stripe Webhook] STRIPE_WEBHOOK_SECRET is not set');
}
if (!API_BEARER_TOKEN) {
	console.error('[Stripe Webhook] CRITICAL: API_BEARER_TOKEN is not set');
}

function calculateCreditsFromPriceId(priceId: string): number {
	if (!priceId) return 0;
	const priceMappings: Record<string, number> = {
		[process.env.STRIPE_PRICE_1M || 'price_1m']: 1000000,
		[process.env.STRIPE_PRICE_2_5M || 'price_2_5m']: 2500000,
		[process.env.STRIPE_PRICE_5M || 'price_5m']: 5000000,
		[process.env.STRIPE_PRICE_10M || 'price_10m']: 10000000,
		[process.env.STRIPE_PRICE_20M || 'price_20m']: 20000000,
		[process.env.STRIPE_PRICE_50M || 'price_50m']: 50000000,
		[process.env.STRIPE_PRICE_SUB_10M || 'price_sub_10m']: 10000000,
		[process.env.STRIPE_PRICE_SUB_20M || 'price_sub_20m']: 20000000,
		[process.env.STRIPE_PRICE_SUB_50M || 'price_sub_50m']: 50000000
	};

	const credits = priceMappings[priceId] || 0;
	if (credits === 0) {
		console.error('[Stripe Webhook] Unknown Price ID:', priceId);
	}
	return credits;
}

function hasAICreditSubscriptionItems(subscription: Stripe.Subscription): boolean {
	return subscription.items.data.some((item) => {
		const priceId = item.price?.id || '';
		return calculateCreditsFromPriceId(priceId) > 0;
	});
}

export const POST: RequestHandler = async ({ request }) => {
	const stripe = getStripeForWebhook();
	if (!stripe) {
		return json({ error: 'Stripe is not configured' }, { status: 503 });
	}

	const signature = request.headers.get('stripe-signature');

	if (!signature) {
		return json({ error: 'Missing stripe-signature header' }, { status: 400 });
	}

	const body = await request.text();

	let event: Stripe.Event;
	try {
		event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
	} catch (err: any) {
		console.error('[Stripe Webhook] Signature verification failed:', err.message);
		return json({ error: `Webhook signature verification failed: ${err.message}` }, { status: 400 });
	}

	if (!markStripeEventProcessed(event.id)) {
		return json({ received: true, eventType: event.type, duplicate: true });
	}

	try {
		switch (event.type) {
			case 'checkout.session.completed': {
				const session = event.data.object as Stripe.Checkout.Session;
				const guildId = session.metadata?.guildId;
				const userId = session.metadata?.userId;

				if (!guildId) {
					console.error('[Stripe Webhook] Missing guildId in checkout.session.completed');
					break;
				}

				const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 100 });
				let totalAmount = 0;

				for (const item of lineItems.data) {
					const priceId = item.price?.id;
					const credits = calculateCreditsFromPriceId(priceId || '');
					totalAmount += credits * (item.quantity || 1);
				}

				if (totalAmount > 0) {
					const apiUrl = `${API_BASE_URL}/guilds/ai/credits/add`;
					const response = await fetch(apiUrl, {
						method: 'POST',
						headers: {
							'Content-Type': 'application/json',
							Authorization: `Bearer ${API_BEARER_TOKEN}`
						},
						body: JSON.stringify({
							guildId,
							amount: totalAmount,
							source: `Stripe Checkout: ${session.id}`,
							userId: userId || 'system',
							stripePaymentIntentId: session.payment_intent as string,
							stripeSubscriptionId: (session.subscription as string) || null
						})
					});

					const responseText = await response.text();

					if (!response.ok) {
						console.error('[Stripe Webhook] Failed to add credits:', {
							status: response.status,
							statusText: response.statusText,
							body: responseText,
							url: apiUrl,
							guildId,
							amount: totalAmount
						});
						throw new Error(
							`Failed to add credits: ${response.status} ${response.statusText} - ${responseText}`
						);
					}
				}

				break;
			}

			case 'invoice.payment_succeeded': {
				const invoice = event.data.object as Stripe.Invoice;
				const subscriptionId = invoice.subscription as string;

				if (!subscriptionId) break;

				const subscription = await stripe.subscriptions.retrieve(subscriptionId);
				const customerId = subscription.customer as string;

				const customer = await stripe.customers.retrieve(customerId);
				const guildId = (customer as Stripe.Customer).metadata?.guildId;

				if (!guildId) {
					console.error('[Stripe Webhook] Missing guildId in invoice.payment_succeeded');
					break;
				}

				let totalAmount = 0;
				for (const item of subscription.items.data) {
					const priceId = item.price?.id;
					const credits = calculateCreditsFromPriceId(priceId || '');
					totalAmount += credits;
				}

				if (totalAmount > 0) {
					const apiUrl = `${API_BASE_URL}/guilds/ai/credits/add`;

					const response = await fetch(apiUrl, {
						method: 'POST',
						headers: {
							'Content-Type': 'application/json',
							Authorization: `Bearer ${API_BEARER_TOKEN}`
						},
						body: JSON.stringify({
							guildId,
							amount: totalAmount,
							source: `Stripe Subscription Renewal: ${subscriptionId}`,
							userId: 'system',
							stripePaymentIntentId: invoice.payment_intent as string,
							stripeSubscriptionId: subscriptionId
						})
					});

					const responseText = await response.text();

					if (!response.ok) {
						console.error('[Stripe Webhook] Failed to add subscription credits:', {
							status: response.status,
							statusText: response.statusText,
							body: responseText,
							url: apiUrl,
							guildId,
							amount: totalAmount
						});
						throw new Error(
							`Failed to add subscription credits: ${response.status} ${response.statusText} - ${responseText}`
						);
					}
				}

				if (hasAICreditSubscriptionItems(subscription)) {
					const updateUrl = `${API_BASE_URL}/guilds/ai/credits/update-stripe-customer`;
					const updateResponse = await fetch(updateUrl, {
						method: 'POST',
						headers: {
							'Content-Type': 'application/json',
							Authorization: `Bearer ${API_BEARER_TOKEN}`
						},
						body: JSON.stringify({
							guildId,
							stripeSubscriptionId: subscriptionId,
							subscriptionStatus: subscription.status
						})
					});

					if (!updateResponse.ok) {
						const updateResponseText = await updateResponse.text();
						console.error('[Stripe Webhook] Failed to update subscription status:', {
							status: updateResponse.status,
							statusText: updateResponse.statusText,
							body: updateResponseText,
							url: updateUrl,
							guildId
						});
						throw new Error(
							`Failed to update subscription status: ${updateResponse.status} ${updateResponse.statusText} - ${updateResponseText}`
						);
					}
				}

				break;
			}

			case 'customer.subscription.updated':
			case 'customer.subscription.deleted': {
				const subscription = event.data.object as Stripe.Subscription;
				const customerId = subscription.customer as string;

				const customer = await stripe.customers.retrieve(customerId);
				const guildId = (customer as Stripe.Customer).metadata?.guildId;

				if (guildId && hasAICreditSubscriptionItems(subscription)) {
					const updateUrl = `${API_BASE_URL}/guilds/ai/credits/update-stripe-customer`;
					const updateResponse = await fetch(updateUrl, {
						method: 'POST',
						headers: {
							'Content-Type': 'application/json',
							Authorization: `Bearer ${API_BEARER_TOKEN}`
						},
						body: JSON.stringify({
							guildId,
							stripeSubscriptionId: subscription.id,
							subscriptionStatus: subscription.status
						})
					});

					if (!updateResponse.ok) {
						const updateResponseText = await updateResponse.text();
						console.error('[Stripe Webhook] Failed to update subscription status:', {
							status: updateResponse.status,
							statusText: updateResponse.statusText,
							body: updateResponseText,
							url: updateUrl,
							guildId
						});
						throw new Error(
							`Failed to update subscription status: ${updateResponse.status} ${updateResponse.statusText} - ${updateResponseText}`
						);
					}
				}

				break;
			}
		}

		return json({ received: true, eventType: event.type });
	} catch (err: any) {
		console.error('[Stripe Webhook] Error processing event:', err);
		return json({ error: err.message || 'Internal server error' }, { status: 500 });
	}
};
