import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GuildAdministrationEditor from '$lib/components/server/GuildAdministrationEditor.svelte';
import { fetchAdministration, type AdministrationPayload } from './guildAdministration';
import { getVisibleServerDashboardNavNodes, resolveServerDashboardRoute } from '$lib/dashboard/serverShell';

vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn() }));
const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);
beforeEach(() => fetchMock.mockReset());
afterEach(cleanup);
const serverId = '123456789012345678';
const payload: AdministrationPayload = { settings: { ignoredChannelIds: [] }, revision: 'initial', channels: [{ id: '234567890123456789', name: 'Private voice', type: 'VOICE' }], roles: [] };

describe('separate guild administration', () => {
  it('keeps Administration out of the sidebar and preserves the existing Settings destination', () => {
    const context = { serverId, permissions: { manage: true } };
    const nodes = getVisibleServerDashboardNavNodes(context);
    expect(nodes.find(node => node.id === 'settings')?.href(serverId)).toBe(`/u/${serverId}/edit`);
    expect(nodes.some(node => node.id === 'guild-administration')).toBe(false);
    expect(resolveServerDashboardRoute(`/u/${serverId}/admin/reports`, context)?.page.title).toBe('Scheduled analytics reports');
    expect(getVisibleServerDashboardNavNodes({ serverId, permissions: { manage: false } }).some(node => node.id === 'guild-administration')).toBe(false);
  });

  it('preserves exclusion selections on a conflict without showing Saved', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ success: false, error: { message: 'Settings changed. Reload before saving.' } }) });
    render(GuildAdministrationEditor, { props: { serverId, section: 'timeline', payload } });
    await fireEvent.click(screen.getByLabelText('Private voice'));
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Settings changed'));
    expect(screen.getByLabelText('Private voice')).toBeChecked();
    expect(screen.queryByText('Saved.')).toBeNull();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ expectedRevision: 'initial', values: { ignoredChannelIds: ['234567890123456789'] } });
  });

  it('uses the saved revision for subsequent changes', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ success: true, data: { settings: { ignoredChannelIds: ['234567890123456789'] }, revision: 'saved', warnings: [] } }) });
    render(GuildAdministrationEditor, { props: { serverId, section: 'timeline', payload } });
    await fireEvent.click(screen.getByLabelText('Private voice'));
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.getByText('Saved.')).toBeInTheDocument());
    await fireEvent.click(screen.getByLabelText('Private voice'));
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).expectedRevision).toBe('saved');
  });

  it('does not treat an unsuccessful API envelope as a successful save', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ success: false, error: { message: 'Permission denied' } }) });
    await expect(fetchAdministration(serverId, 'tags', 'PATCH', {})).rejects.toThrow('Permission denied');
  });
});
