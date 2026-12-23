import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from './export/[guildId]/+server';
import { GET } from './download/[guildId]/[jobId]/+server';

const { apiFetch, owner } = vi.hoisted(() => ({ apiFetch: vi.fn(), owner: vi.fn() }));
vi.mock('$lib/server/apiClient', () => ({ apiFetch }));
vi.mock('$lib/server/owner', () => ({ checkIsOwnerSession: owner }));

const guildId = '123456789012345678';

function event(id = guildId, body: object = { format: 'raw' }) {
	return {
		params: { guildId: id, jobId: 'job' },
		locals: { getSession: async () => ({ user: { id: 'owner' } }) },
		request: new Request('http://localhost/export', { method: 'POST', body: JSON.stringify(body) })
	} as never;
}

describe('owner guild exports', () => {
	beforeEach(() => {
		apiFetch.mockReset();
		owner.mockResolvedValue(true);
	});

	it('rejects non-owners for both start and download', async () => {
		owner.mockResolvedValue(false);
		expect((await POST(event())).status).toBe(403);
		expect((await GET(event())).status).toBe(403);
		expect(apiFetch).not.toHaveBeenCalled();
	});

	it('rejects invalid raw guild IDs locally', async () => {
		expect((await POST(event('abc'))).status).toBe(400);
		expect(apiFetch).not.toHaveBeenCalled();
	});

	it('only requests raw mode for explicit raw exports', async () => {
		apiFetch.mockImplementation(async () => Response.json({ jobId: 'job' }));
		expect((await POST(event())).status).toBe(200);
		expect((await POST(event(guildId, { passphrase: 'long enough' }))).status).toBe(200);
		const path = `/owner/guilds/${guildId}/full-export`;
		expect(apiFetch.mock.calls.map((call) => call[1])).toEqual([path + '?format=raw', path]);
	});

	it.each([
		['application/zip', '-raw.zip'],
		['application/octet-stream', '.coolbot-guild']
	])('streams %s with the correct filename', async (type, suffix) => {
		apiFetch.mockResolvedValue(new Response('bytes', { headers: { 'Content-Type': type } }));
		const response = await GET(event());
		expect(response.headers.get('Content-Disposition')).toContain(`guild-${guildId}${suffix}`);
		expect(response.headers.get('Cache-Control')).toBe('no-store');
		expect(await response.text()).toBe('bytes');
	});
});
