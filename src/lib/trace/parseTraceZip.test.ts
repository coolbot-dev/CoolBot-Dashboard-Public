import { describe, expect, it } from 'vitest';
import { zipSync } from 'fflate';
import { parseTraceZipBytes } from './parseTraceZip';

describe('parseTraceZipBytes', () => {
	it('extracts manifest, client trace, and log tails from a zip', async () => {
		const clientTrace = {
			events: [{ type: 'click', ts: 1, target: { tag: 'button' } }],
			meta: {
				userAgent: 'test',
				viewport: { width: 100, height: 100 },
				sessionStartedAt: 0,
				exportedAt: 1,
				url: 'https://example.com'
			}
		};
		const files: Record<string, Uint8Array> = {
			'manifest.json': new TextEncoder().encode(
				JSON.stringify({ feedbackId: 'abc', files: ['client-trace.json'] })
			),
			'client-trace.json': new TextEncoder().encode(JSON.stringify(clientTrace)),
			'ring-buffer.txt': new TextEncoder().encode('line one'),
			'Bot-2026-05-18.log.tail.txt': new TextEncoder().encode('bot line'),
			'API-2026-05-18.log.tail.txt': new TextEncoder().encode('api line')
		};
		const zipped = zipSync(files);
		const parsed = await parseTraceZipBytes(zipped, 'feedback-test-trace.zip');

		expect(parsed.manifest?.feedbackId).toBe('abc');
		expect(parsed.clientTrace?.events).toHaveLength(1);
		expect(parsed.ringBuffer).toContain('line one');
		expect(parsed.botLog).toContain('bot line');
		expect(parsed.apiLog).toContain('api line');
	});
});
