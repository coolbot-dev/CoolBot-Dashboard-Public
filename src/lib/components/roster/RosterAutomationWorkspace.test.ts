import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RosterAutomationWorkspace from './RosterAutomationWorkspace.svelte';
import { newRosterRule } from '$lib/roster/automations';
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn() }));

const roster = { id: 'patrol', name: 'Friday patrol', template: false, draft: false };
const template = { id: 'weekly', name: 'Weekly patrol', template: true, draft: false };
let global = false;
const fetchMock = vi.fn();
beforeEach(() => {
  global = false;
  fetchMock.mockImplementation(async (_url, options) => ({ ok: true, json: async () => options?.method === 'POST'
    ? { success: true, data: { id: 'new' } }
    : { success: true, data: { items: [], rosters: [roster, template], canManageGlobal: global, channels: [{ id: '123', name: 'operations' }] } } }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('roster automations', () => {
  it('opens a saved reactive rule without losing its settings', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ success: true, data: {
      items: [{ id: 'saved', name: 'Existing reminder', active: false, simple: true, rule: newRosterRule(roster), lastRun: null }],
      rosters: [roster], channels: [], canManageGlobal: false
    } }) });
    render(RosterAutomationWorkspace, { props: { serverId: '123', initialRosterId: 'patrol' } });
    await fireEvent.click(await screen.findByRole('button', { name: 'Edit rule' }));
    expect(screen.getByLabelText('Automation name')).toHaveValue('Existing reminder');
    expect(screen.getByRole('checkbox', { name: 'Enabled' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Save paused' })).toBeInTheDocument();
  });
  it('shows inherited template rules without editing or deleting them from the operation', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ success: true, data: {
      items: [{ id: 'inherited', name: 'Template reminder', active: true, simple: true, rule: newRosterRule(template), lastRun: null }],
      rosters: [{ ...roster, parentTemplateId: 'weekly' }, template], channels: [], canManageGlobal: false
    } }) });
    render(RosterAutomationWorkspace, { props: { serverId: '123', initialRosterId: 'patrol' } });
    expect(await screen.findByText('Template reminder')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View template workflows' })).toHaveAttribute('href', '/u/123/roster/weekly/workflow');
    expect(screen.queryByRole('button', { name: 'Edit rule' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete Template reminder' })).not.toBeInTheDocument();
  });
  it('limits organizer scope and action choices, then saves a staffing rule for the selected operation', async () => {
    render(RosterAutomationWorkspace, { props: { serverId: '123', initialRosterId: 'patrol' } });
    await fireEvent.click(await screen.findByRole('button', { name: 'Staffing alert' }));
    expect(screen.queryByRole('option', { name: 'Any roster in this server' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Send to another channel' })).not.toBeInTheDocument();
    expect(screen.getByText('Applies only to this operation.')).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('button', { name: 'Save automation' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(c => c[1]?.method === 'POST')).toBe(true));
    const body = JSON.parse(fetchMock.mock.calls.find(c => c[1]?.method === 'POST')![1].body);
    expect(body.rule).toMatchObject({ scope: 'roster', rosterId: 'patrol', belowSignups: 5, actions: [{ kind: 'notify_organizer' }] });
  });
  it('keeps template rules on the template subpage and exposes advanced tools only to server managers', async () => {
    global = true;
    render(RosterAutomationWorkspace, { props: { serverId: '123', initialRosterId: 'weekly' } });
    await fireEvent.click(await screen.findByRole('button', { name: 'New automation' }));
    expect(screen.queryByRole('option', { name: 'Any roster in this server' })).not.toBeInTheDocument();
    expect(screen.getByText('Applies to every operation created from this template.')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Send to another channel' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the global workflow editor' })).toHaveAttribute('href', '/u/123/workflow/new/edit?starter=roster');
  });
  it('keeps edits on save failure and offers retry', async () => {
    render(RosterAutomationWorkspace, { props: { serverId: '123', initialRosterId: 'patrol' } });
    await fireEvent.click(await screen.findByRole('button', { name: 'Crew reminder' }));
    fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({ error: { message: 'Your roster access has changed.' } }) });
    await fireEvent.click(screen.getByRole('button', { name: 'Save automation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your roster access has changed.');
    expect(screen.getByLabelText('Automation name')).toHaveValue('Crew reminder');
    expect(screen.getByRole('button', { name: 'Save automation' })).toBeEnabled();
  });
  it('previews without saving and explains when the signup condition does not pass', async () => {
    render(RosterAutomationWorkspace, { props: { serverId: '123', initialRosterId: 'patrol' } });
    await fireEvent.click(await screen.findByRole('button', { name: 'Staffing alert' }));
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ success: true, data: { conditionMet: false, previews: [{ details: { message: 'Friday patrol has 8 signups.' } }] } }) });
    await fireEvent.click(screen.getByRole('button', { name: 'Test rule' }));
    expect(await screen.findByText('Friday patrol has 8 signups.')).toBeInTheDocument();
    expect(screen.getByText(/These actions would be skipped/)).toBeInTheDocument();
    const posts = fetchMock.mock.calls.filter(c => c[1]?.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(posts[0][0]).toContain('id=preview');
    expect(screen.getByLabelText('Automation name')).toHaveValue('Staffing alert');
  });
});
