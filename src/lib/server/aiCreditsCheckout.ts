import Stripe from 'stripe';
import { resolveSafeRedirectUrl } from '$lib/server/checkoutRedirect';

type SessionLike = { user?: { id?: string | null } } | null | undefined;

export interface ResolveCheckoutInput {
	request: Request;
	guildId: string;
	successUrl?: string | null;
	cancelUrl?: string | null;
}

export interface ResolveCheckoutResult {
	successUrl: string;
	cancelUrl: string;
}

export async function resolveCheckoutRedirectUrls(
	input: ResolveCheckoutInput
): Promise<ResolveCheckoutResult | null> {
	const requestOrigin = input.request.headers.get('origin') ?? new URL(input.request.url).origin;
	const successUrl = resolveSafeRedirectUrl(
		input.successUrl,
		requestOrigin,
		`/u/${input.guildId}/ai/credits?success=true`
	);
	const cancelUrl = resolveSafeRedirectUrl(
		input.cancelUrl,
		requestOrigin,
		`/u/${input.guildId}/ai/credits?canceled=true`
	);

	if (!successUrl || !cancelUrl) {
		return null;
	}

	return { successUrl, cancelUrl };
}

export async function ensureStripeCustomerId(
	stripe: Stripe,
	apiFetch: typeof import('$lib/server/apiClient').apiFetch,
	fetchImpl: typeof fetch,
	session: SessionLike,
	guildId: string,
	cookies?: unknown
): Promise<string> {
	const customerResponse = await apiFetch(
		fetchImpl,
		`/guilds/ai/credits/update-stripe-customer`,
		session,
		{
			method: 'POST',
			extraHeaders: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ guildId })
		},
		cookies
	);

	const customerData = customerResponse.ok
		? await customerResponse.json().catch(() => ({}))
		: {};
	const existingStripeCustomerId = customerData?.data?.stripeCustomerId;
	if (typeof existingStripeCustomerId === 'string' && existingStripeCustomerId.trim()) {
		return existingStripeCustomerId;
	}

	const userId = session?.user?.id;
	const customer = await stripe.customers.create({
		metadata: {
			guildId,
			userId: userId ?? ''
		}
	});

	await apiFetch(
		fetchImpl,
		`/guilds/ai/credits/update-stripe-customer`,
		session,
		{
			method: 'POST',
			extraHeaders: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				guildId,
				stripeCustomerId: customer.id
			})
		},
		cookies
	);

	return customer.id;
}
