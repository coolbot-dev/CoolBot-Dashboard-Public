import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const ALLOWED_PROXY_HOSTS = ['robertsspaceindustries.com'] as const;

export class ProxyValidationError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'ProxyValidationError';
  }
}

export function isAllowedProxyHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) {
    return false;
  }

  return ALLOWED_PROXY_HOSTS.some(
    (allowedHost) =>
      normalized === allowedHost || normalized.endsWith(`.${allowedHost}`)
  );
}

export function isPrivateAddress(address: string): boolean {
  const normalized = address.trim().toLowerCase();
  if (!normalized) {
    return true;
  }

  if (normalized === '::1' || normalized === '0:0:0:0:0:0:0:1' || normalized === '::') {
    return true;
  }

  if (normalized.startsWith('::ffff:')) {
    return isPrivateAddress(normalized.slice('::ffff:'.length));
  }

  const ipVersion = isIP(normalized);
  if (ipVersion === 4) {
    const octets = normalized.split('.').map((part) => Number.parseInt(part, 10));
    if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
      return true;
    }

    const [first, second] = octets;
    return (
      first === 0 ||
      first === 10 ||
      first === 127 ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      (first === 100 && second >= 64 && second <= 127) ||
      (first === 198 && (second === 18 || second === 19))
    );
  }

  if (ipVersion === 6) {
    return (
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80:')
    );
  }

  return true;
}

export async function assertSafeProxyTarget(targetUrl: string): Promise<URL> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    throw new ProxyValidationError('Invalid URL', 400);
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new ProxyValidationError('Only HTTP(S) proxy targets are allowed', 400);
  }

  if (!isAllowedProxyHostname(parsedUrl.hostname)) {
    throw new ProxyValidationError('Only robertsspaceindustries.com URLs are allowed', 403);
  }

  const resolvedAddresses = await resolveHostnameAddresses(parsedUrl.hostname);
  if (resolvedAddresses.length === 0 || resolvedAddresses.some(isPrivateAddress)) {
    throw new ProxyValidationError('Proxy target resolved to a private or unsafe address', 403);
  }

  return parsedUrl;
}

async function resolveHostnameAddresses(hostname: string): Promise<string[]> {
  if (isIP(hostname)) {
    return [hostname];
  }

  try {
    const resolved = await lookup(hostname, { all: true, verbatim: true });
    return resolved.map((entry) => entry.address);
  } catch {
    throw new ProxyValidationError('Failed to resolve proxy target', 502);
  }
}
