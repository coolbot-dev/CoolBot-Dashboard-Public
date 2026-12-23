import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';

/**
 * Credit pack configurations.
 * These can be moved to a database or config file later for easier management.
 * 
 * To add or update packs, modify the CREDIT_PACKS array below.
 * Stripe Price IDs should be set as environment variables:
 * - STRIPE_PRICE_1M, STRIPE_PRICE_2_5M, STRIPE_PRICE_5M, etc.
 */
interface CreditPack {
	id: string;
	name: string;
	tokens: number;
	price: number;
	priceId: string; // Stripe Price ID
	type: 'one-time' | 'subscription';
}

// Credit packs - can be moved to database/config later
// To add new packs, just add entries to this array
// 
// Pricing Structure (competitive pricing similar to Cursor):
// - Anchor: 2.5M = $4.50 one-time / $4.05 recurring
// - Competitive per-token pricing starting around $2 per 1M tokens
// - Better value at larger pack sizes (down to $1 per 1M for 100M)
// - Recurring subscriptions offer ~10% discount vs one-time
const CREDIT_PACKS: CreditPack[] = [
	// One-time packs
	{
		id: 'pack_1m',
		name: '1 Million Tokens',
		tokens: 1000000,
		price: 2,
		priceId: env.STRIPE_PRICE_1M || 'price_1m',
		type: 'one-time'
	},
	{
		id: 'pack_2_5m',
		name: '2.5 Million Tokens',
		tokens: 2500000,
		price: 4.50,
		priceId: env.STRIPE_PRICE_2_5M || 'price_2_5m',
		type: 'one-time'
	},
	{
		id: 'pack_5m',
		name: '5 Million Tokens',
		tokens: 5000000,
		price: 8,
		priceId: env.STRIPE_PRICE_5M || 'price_5m',
		type: 'one-time'
	},
	{
		id: 'pack_10m',
		name: '10 Million Tokens',
		tokens: 10000000,
		price: 14,
		priceId: env.STRIPE_PRICE_10M || 'price_10m',
		type: 'one-time'
	},
	{
		id: 'pack_20m',
		name: '20 Million Tokens',
		tokens: 20000000,
		price: 25,
		priceId: env.STRIPE_PRICE_20M || 'price_20m',
		type: 'one-time'
	},
	{
		id: 'pack_50m',
		name: '50 Million Tokens',
		tokens: 50000000,
		price: 55,
		priceId: env.STRIPE_PRICE_50M || 'price_50m',
		type: 'one-time'
	},
	// Monthly subscriptions (10% discount)
	{
		id: 'sub_10m',
		name: '10M Tokens/Month',
		tokens: 10000000,
		price: 12.60,
		priceId: env.STRIPE_PRICE_SUB_10M || 'price_sub_10m',
		type: 'subscription'
	},
	{
		id: 'sub_20m',
		name: '20M Tokens/Month',
		tokens: 20000000,
		price: 22.50,
		priceId: env.STRIPE_PRICE_SUB_20M || 'price_sub_20m',
		type: 'subscription'
	},
	{
		id: 'sub_50m',
		name: '50M Tokens/Month',
		tokens: 50000000,
		price: 49.50,
		priceId: env.STRIPE_PRICE_SUB_50M || 'price_sub_50m',
		type: 'subscription'
	}
];

export const GET: RequestHandler = async () => {
	return json({
		success: true,
		data: CREDIT_PACKS
	});
};
