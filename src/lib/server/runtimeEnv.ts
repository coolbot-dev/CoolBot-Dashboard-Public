import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';

function trimOrNull(value: string | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getApiBaseUrl(): string {
  return trimOrNull(env.API_BASE_URL) ?? 'http://localhost:8080/api/v1';
}

export function getApiBaseUrlV2(): string {
  const configured = trimOrNull(env.API_BASE_URL_V2);
  if (configured) {
    return configured;
  }

  const base = getApiBaseUrl().replace(/\/+$/, '');
  if (base.endsWith('/api/v2')) return base;
  if (base.endsWith('/api/v1')) return `${base.slice(0, -3)}2`;
  if (base.endsWith('/api')) return `${base}/v2`;
  return `${base}/api/v2`;
}

export function getApiBaseUrlV3(): string {
  const configured = trimOrNull(env.API_BASE_URL_V3);
  if (configured) {
    return configured;
  }

  const base = getApiBaseUrl().replace(/\/+$/, '');
  if (base.endsWith('/api/v3')) return base;
  if (base.endsWith('/api/v1')) return `${base.slice(0, -3)}3`;
  if (base.endsWith('/api')) return `${base}/v3`;
  return `${base}/api/v3`;
}

export function getApiBearerToken(): string | null {
  return trimOrNull(env.API_BEARER_TOKEN);
}

/** Dev-only fallback for routes that historically used a mock bearer token locally. */
export function getApiBearerTokenOrDevFallback(): string {
  const token = getApiBearerToken();
  if (token) return token;
  if (dev) return 'mock-bearer-token';
  throw new Error('API_BEARER_TOKEN is required');
}
