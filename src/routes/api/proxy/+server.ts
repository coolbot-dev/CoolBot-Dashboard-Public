import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { assertSafeProxyTarget, ProxyValidationError } from '$lib/server/proxySecurity';

const PROXY_REQUEST_TIMEOUT_MS = 10_000;
const MAX_PROXY_RESPONSE_BYTES = 2_000_000;

function isErrorWithStatus(errorValue: unknown): errorValue is { status: number } {
  return typeof errorValue === 'object' && errorValue !== null && 'status' in errorValue;
}

async function readLimitedResponseText(response: Response, maxBytes: number): Promise<string> {
  const contentLengthHeader = response.headers.get('content-length');
  const contentLength = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : NaN;
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw error(413, 'Proxy response too large');
  }

  if (!response.body) {
    return response.text();
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let output = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      throw error(413, 'Proxy response too large');
    }

    output += decoder.decode(value, { stream: true });
  }

  output += decoder.decode();
  return output;
}

export const GET: RequestHandler = async ({ url, fetch }) => {
	const targetUrl = url.searchParams.get('url');

	if (!targetUrl) {
		throw error(400, 'Missing url parameter');
	}

	const validatedTarget = await assertSafeProxyTarget(targetUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROXY_REQUEST_TIMEOUT_MS);
	try {
		const response = await fetch(validatedTarget.toString(), {
			headers: {
				'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
			},
      redirect: 'manual',
      signal: controller.signal
		});

    if (response.status >= 300 && response.status < 400) {
      throw error(502, 'Proxy redirects are not allowed');
    }

		if (!response.ok) {
			throw error(response.status, `Failed to fetch URL: ${response.statusText}`);
		}

		const html = await readLimitedResponseText(response, MAX_PROXY_RESPONSE_BYTES);
    const contentType = response.headers.get('content-type') ?? 'text/html; charset=utf-8';
    const safeContentType = contentType.toLowerCase().startsWith('text/html')
      ? contentType
      : 'text/html; charset=utf-8';

		return new Response(html, {
			headers: {
				'Content-Type': safeContentType,
        'Cache-Control': 'private, max-age=60'
			}
		});
	} catch (err: unknown) {
    if (err instanceof ProxyValidationError) {
      throw error(err.status, err.message);
    }

    if (err instanceof DOMException && err.name === 'AbortError') {
      throw error(504, 'Proxy request timed out');
    }

    if (isErrorWithStatus(err)) {
      throw err;
    }

		throw error(502, 'Failed to fetch URL');
  } finally {
    clearTimeout(timeout);
	}
};

