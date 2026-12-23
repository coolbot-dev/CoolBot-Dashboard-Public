import Stripe from 'stripe';
import { env as privateEnv } from '$env/dynamic/private';

/** Single API version for checkout + webhooks (Stripe types expect one pinned version). */
const STRIPE_API_VERSION = '2025-02-24.acacia' as const;

let stripeCheckout: Stripe | null | undefined;
let stripeWebhook: Stripe | null | undefined;

function readPrivateEnv(name: string): string {
  const v = (privateEnv as Record<string, unknown>)[name];
  return typeof v === 'string' ? v.trim() : '';
}

function secretKey(): string {
  const fromKit = readPrivateEnv('STRIPE_SECRET_KEY');
  if (fromKit) return fromKit;
  return process.env.STRIPE_SECRET_KEY?.trim() ?? '';
}

/** Stripe client for checkout / subscription API routes (lazy; null if not configured). */
export function getStripeForCheckout(): Stripe | null {
  if (stripeCheckout !== undefined) return stripeCheckout;
  const key = secretKey();
  if (!key) {
    stripeCheckout = null;
    return null;
  }
  stripeCheckout = new Stripe(key, { apiVersion: STRIPE_API_VERSION });
  return stripeCheckout;
}

/** Stripe client for webhooks (API version matches webhook signing expectations). */
export function getStripeForWebhook(): Stripe | null {
  if (stripeWebhook !== undefined) return stripeWebhook;
  const key = secretKey();
  if (!key) {
    stripeWebhook = null;
    return null;
  }
  stripeWebhook = new Stripe(key, { apiVersion: STRIPE_API_VERSION });
  return stripeWebhook;
}
