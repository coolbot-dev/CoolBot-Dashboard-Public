<script lang="ts">
  import { onMount } from 'svelte';
  import { beforeNavigate } from '$app/navigation';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import { Badge } from '$lib/components/ui/badge';
  import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '$lib/components/ui/card';
  import { Callout, Page, PageBody, PageState, PageToolbar, Panel } from '$lib/components/page';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Plus, ArrowLeft, Trash2, ExternalLink, Workflow, ChevronDown } from 'lucide-svelte';
  import { describeRosterRule, newRosterRule, rosterEvents, rosterScopeLabel, type RosterAutomation, type RosterAutomationData, type RosterRule } from '$lib/roster/automations';

  let { serverId, initialRosterId = '' }: { serverId: string; initialRosterId?: string } = $props();
  let payload = $state<RosterAutomationData>({ items: [], rosters: [], channels: [], canManageGlobal: false });
  let loading = $state(true);
  let error = $state('');
  let notice = $state('');
  let editing = $state(false);
  let saving = $state(false);
  let deleting = $state<RosterAutomation | null>(null);
  let busyDelete = $state(false);
  let id = $state<string | null>(null);
  let name = $state('');
  let active = $state(true);
  let rule = $state<RosterRule>(newRosterRule());
  let savedSnapshot = $state('');
  let previewing = $state(false);
  let preview = $state<{ previews: { details: { message?: string } }[]; conditionMet: boolean } | null>(null);
  let previewSnapshot = $state('');
  const snapshot = $derived(JSON.stringify({ name, active, rule }));
  const dirty = $derived(editing && snapshot !== savedSnapshot);
  const selectedRoster = $derived(payload.rosters.find(r => r.id === rule.rosterId));
  const currentRoster = $derived(payload.rosters.find(r => r.id === initialRosterId));
  const visible = $derived(payload.items.filter(item => item.rule.rosterId === initialRosterId || (item.rule.scope === 'template' && !!currentRoster?.parentTemplateId && item.rule.rosterId === currentRoster.parentTemplateId)));
  const valid = $derived(name.trim().length > 0 && (rule.scope === 'guild' || !!rule.rosterId) && rule.actions.length > 0
    && rule.actions.every(a => a.message.trim().length > 0 && (a.kind !== 'send_channel' || !!a.channelId)));

  // TODO(ConfirmDialog): replace native confirm()
  beforeNavigate(({ cancel }) => { if (dirty && !window.confirm('Discard your unsaved automation changes?')) cancel(); });
  function beforeUnload(event: BeforeUnloadEvent) { if (dirty) event.preventDefault(); }
  async function api(method = 'GET', body?: unknown, automationId?: string) {
    const response = await fetch(`/api/roster-automations?guild=${encodeURIComponent(serverId)}${automationId ? `&id=${encodeURIComponent(automationId)}` : ''}`, {
      method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
    });
    const result = await response.json();
    if (!response.ok || result.success === false) throw new Error(typeof result.error === 'string' ? result.error : result.error?.message || 'Could not save your changes.');
    return result.data ?? result;
  }
  async function load() {
    loading = true; error = '';
    try { payload = await api(); }
    catch (e) { error = e instanceof Error ? e.message : 'Could not load automations.'; }
    finally { loading = false; }
  }
  onMount(load);
  function open(item?: RosterAutomation) {
    id = item?.id ?? null; name = item?.name ?? ''; active = item?.active ?? true;
    rule = item ? structuredClone($state.snapshot(item.rule)) : newRosterRule(currentRoster);
    savedSnapshot = JSON.stringify({ name, active, rule });
    error = ''; notice = ''; preview = null; editing = true;
  }
  // TODO(ConfirmDialog): replace native confirm()
  function close() { if (!dirty || window.confirm('Discard your unsaved automation changes?')) { editing = false; error = ''; } }
  async function save() {
    saving = true; error = '';
    try {
      await api('POST', { id, name, active, rule });
      savedSnapshot = snapshot; editing = false; notice = 'Automation saved.'; await load();
    } catch (e) { error = e instanceof Error ? e.message : 'Could not save automation.'; }
    finally { saving = false; }
  }
  async function testRule() {
    previewing = true; error = ''; preview = null;
    const testedSnapshot = snapshot;
    try { preview = await api('POST', { id, name, active, rule }, 'preview'); previewSnapshot = testedSnapshot; }
    catch (e) { error = e instanceof Error ? e.message : 'Could not preview this rule.'; }
    finally { previewing = false; }
  }
  async function remove() {
    if (!deleting) return;
    busyDelete = true; error = '';
    try { await api('DELETE', undefined, deleting.id); deleting = null; notice = 'Automation deleted.'; await load(); }
    catch (e) { error = e instanceof Error ? e.message : 'Could not delete automation.'; }
    finally { busyDelete = false; }
  }
  const tokenNames = ['name', 'signup_count', 'start_time', 'url'] as const;
</script>

<svelte:window onbeforeunload={beforeUnload} />
<Page>
  <PageToolbar>
    {#if !editing}
      <Button variant="ghost" size="sm" href={`/u/${serverId}/roster/${initialRosterId}`}><ArrowLeft class="mr-2 size-4" /> Back to roster</Button>
    {:else}
      <Button variant="ghost" size="sm" onclick={close} disabled={saving}><ArrowLeft class="mr-2 size-4" /> Back to workflows</Button>
      <span class="text-xs text-muted-foreground">{dirty ? 'Unsaved changes' : id ? 'Saved' : 'Not saved yet'} &middot; {id ? 'Edit automation' : 'New automation'}</span>
    {/if}
    {#snippet actions()}
      {#if !editing && !loading}
        <Button size="sm" onclick={() => open()} disabled={!currentRoster}><Plus class="mr-2 size-4" /> New automation</Button>
      {/if}
    {/snippet}
  </PageToolbar>
  <PageBody width="wide">
  {#if notice}<Callout variant="info">{notice}</Callout>{/if}
  {#if error}<Callout variant="danger">{error}</Callout>{/if}
  {#if loading}
    <PageState variant="loading" skeleton="cards" />
  {:else if editing}
    <div class="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <form class="min-w-0 space-y-6" onsubmit={(event) => { event.preventDefault(); if (valid && !saving) void save(); }}>
        <fieldset disabled={saving} class="min-w-0 space-y-6">
        <Panel bodyClass="p-0"><CardContent class="space-y-5 pt-6">
          <div class="space-y-2"><Label for="automation-name">Automation name</Label><Input id="automation-name" bind:value={name} maxlength={100} placeholder="e.g. Remind the crew before departure" required /></div>
          <div class="space-y-1"><p class="text-sm font-medium">{currentRoster?.name ?? 'This roster'}</p><p class="text-sm text-muted-foreground">{currentRoster?.template ? 'Applies to every operation created from this template.' : 'Applies only to this operation.'}</p></div>
          <p class="text-xs leading-5 text-muted-foreground">{rule.scope === 'template' ? 'Runs for each operation created from this template. Editing this rule updates future runs; completed events do not replay.' : rule.scope === 'guild' ? 'Runs independently for each matching roster, including new rosters.' : 'Each event runs once. Completed events do not replay.'}</p>
        </CardContent></Panel>
        <Panel bodyClass="p-0"><CardHeader><CardTitle class="text-base">When</CardTitle><CardDescription>Choose what starts this automation.</CardDescription></CardHeader><CardContent class="space-y-4">
          <div class="grid gap-4 sm:grid-cols-2"><div class="space-y-2"><Label for="automation-event">Roster event</Label><select id="automation-event" class="field" bind:value={rule.event}>{#each rosterEvents as event}<option value={event.value}>{event.label}</option>{/each}</select></div>
          {#if rule.event === 'starts_in'}<div class="space-y-2"><Label for="automation-lead">Minutes before scheduled start</Label><Input id="automation-lead" type="number" min={0} max={10080} step={1} bind:value={rule.minutesBefore} required /></div>{/if}</div>
          {#if rule.event === 'started'}<p class="text-xs leading-5 text-muted-foreground">Runs when an organizer starts the operation. Use “Scheduled start time arrives” to run by the clock instead.</p>{/if}
          <details class="rounded-md border border-border"><summary class="flex cursor-pointer items-center justify-between px-4 py-3 text-sm font-medium">Only if… <ChevronDown class="size-4 text-muted-foreground" /></summary><div class="space-y-3 border-t border-border p-4">
            <label class="flex items-center gap-2 text-sm"><input type="checkbox" class="accent-primary" checked={rule.belowSignups !== null} onchange={(e) => rule.belowSignups = e.currentTarget.checked ? 5 : null} /> Fewer than a minimum number of confirmed signups</label>
            {#if rule.belowSignups !== null}<div class="max-w-xs space-y-2"><Label for="automation-threshold">Run when fewer than this many are signed up</Label><Input id="automation-threshold" type="number" min={1} max={10000} step={1} bind:value={rule.belowSignups} required /></div>{/if}
            <p class="text-xs text-muted-foreground">Checked when the event fires. Tentative signups are excluded.</p>
          </div></details>
        </CardContent></Panel>
        <Panel bodyClass="p-0"><CardHeader><CardTitle class="text-base">Then</CardTitle><CardDescription>Choose what happens next. Actions run in order.</CardDescription></CardHeader><CardContent class="space-y-6">
          {#each rule.actions as action, index}
            <div class="space-y-4 border-b border-border pb-6 last:border-0 last:pb-0">
              <div class="flex items-end gap-3"><div class="min-w-0 flex-1 space-y-2"><Label for={`action-${index}`}>Action {index + 1}</Label><select id={`action-${index}`} class="field" bind:value={action.kind}><option value="post_roster">Post in the roster’s channel</option><option value="notify_organizer">DM the roster organizer</option>{#if payload.canManageGlobal}<option value="send_channel">Send to another channel</option>{/if}</select></div>
                {#if rule.actions.length > 1}<Button type="button" variant="ghost" size="icon" aria-label={`Remove action ${index + 1}`} onclick={() => rule.actions = rule.actions.filter((_, i) => i !== index)}><Trash2 class="size-4" /></Button>{/if}
              </div>
              {#if action.kind === 'send_channel'}<div class="space-y-2"><Label for={`channel-${index}`}>Channel</Label><select id={`channel-${index}`} class="field" bind:value={action.channelId} required><option value="" disabled>Choose a channel</option>{#each payload.channels as channel}<option value={channel.id}>#{channel.name}</option>{/each}</select></div>{/if}
              <div class="space-y-2"><Label for={`message-${index}`}>Message</Label><Textarea id={`message-${index}`} rows={4} bind:value={action.message} maxlength={2000} required /><div class="flex flex-wrap items-center gap-1"><span class="mr-1 text-xs text-muted-foreground">Insert:</span>{#each tokenNames as token}<button type="button" class="rounded px-2 py-1 text-xs text-primary hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onclick={() => action.message += `{{ vars.event_roster.${token} }}`}>{token.replaceAll('_', ' ')}</button>{/each}</div></div>
            </div>
          {/each}
          {#if rule.actions.length < 5}<Button type="button" variant="outline" onclick={() => rule.actions = [...rule.actions, { kind: 'post_roster', channelId: '', message: '' }]}><Plus class="mr-2 size-4" /> Add action</Button>{/if}
        </CardContent></Panel>
        <div class="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card p-4">
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" class="accent-primary" bind:checked={active} /> Enabled</label>
          <div class="flex flex-wrap gap-2"><Button type="button" variant="outline" onclick={testRule} disabled={!valid || previewing || saving}>{previewing ? 'Testing…' : 'Test rule'}</Button><Button type="button" variant="outline" onclick={close} disabled={saving}>Cancel</Button><Button type="submit" disabled={!valid || saving}>{saving ? 'Saving…' : active ? 'Save automation' : 'Save paused'}</Button></div>
        </div>
        </fieldset>
      </form>
      <aside class="space-y-5 xl:sticky xl:top-6">
        <Panel bodyClass="p-0"><CardHeader><CardTitle class="text-sm">Rule summary</CardTitle></CardHeader><CardContent class="space-y-4 text-sm leading-6">
          <p class="font-medium">{rosterScopeLabel(rule, payload.rosters)}</p><p class="text-muted-foreground">{describeRosterRule(rule)}</p>
          <ol class="list-inside list-decimal space-y-2">{#each rule.actions as action}<li>{action.kind === 'notify_organizer' ? 'DM the organizer' : action.kind === 'send_channel' ? `Post in #${payload.channels.find(c => c.id === action.channelId)?.name ?? '…'}` : 'Post in the roster’s channel'}</li>{/each}</ol>
          <Badge variant={active ? 'default' : 'muted'}>{active ? 'Enabled after saving' : 'Paused'}</Badge>
        </CardContent></Panel>
        {#if preview}<Panel bodyClass="p-0"><CardHeader><CardTitle class="text-sm">Test result</CardTitle><CardDescription>No messages were sent. Uses this roster’s current data.</CardDescription></CardHeader><CardContent class="space-y-4 text-sm">
          {#if previewSnapshot !== snapshot}<p class="text-xs text-muted-foreground">Rule changed. Test again to update this preview.</p>{/if}
          <p>{preview.conditionMet ? 'The signup condition passes.' : 'The signup condition does not pass. These actions would be skipped.'}</p>
          {#each preview.previews as item, index}<div class="space-y-2"><p class="text-xs font-medium text-muted-foreground">Action {index + 1}</p><p class="whitespace-pre-wrap break-words rounded-md border border-border bg-muted/30 p-3">{item.details.message ?? 'No message content.'}</p></div>{/each}
        </CardContent></Panel>{/if}
        <p class="text-xs leading-5 text-muted-foreground">Actions use the permissions of the person who last saved the rule. Access is checked again each time it runs.</p>
        {#if selectedRoster?.draft}<p class="text-xs leading-5 text-muted-foreground">This operation is a draft. Automations begin after it is published.</p>{/if}
        {#if payload.canManageGlobal}<p class="text-xs leading-5 text-muted-foreground">Need a server-wide rule with branches or variables? <a class="text-primary underline underline-offset-4" href={`/u/${serverId}/workflow/new/edit?starter=roster`}>Open the global workflow editor</a>.</p>{/if}
      </aside>
    </div>
  {:else}
    <p class="text-xs leading-5 text-muted-foreground">{currentRoster?.template ? 'Rules run for each operation created from this template.' : 'Rules run only for this operation.'}</p>
    {#if currentRoster?.parentTemplateId}<p class="text-xs leading-5 text-muted-foreground">This operation also inherits workflows from its template. Template rules apply in addition to rules created here.</p>{/if}
    {#if visible.length}
      <Panel bodyClass="p-0"><CardContent class="divide-y divide-border px-4 py-0 sm:px-6">
        {#each visible as item}
          <div class="flex flex-wrap items-center justify-between gap-4 py-5"><div class="min-w-0 flex-1 space-y-2"><div class="flex flex-wrap items-center gap-2"><h3 class="break-words text-sm font-semibold">{item.name}</h3><Badge variant={item.active ? 'outline' : 'muted'}>{item.active ? 'Enabled' : 'Paused'}</Badge>{#if item.rule.rosterId !== initialRosterId}<Badge variant="muted">From template</Badge>{/if}{#if !item.simple}<Badge variant="muted">Advanced</Badge>{/if}</div><p class="text-sm text-muted-foreground">{describeRosterRule(item.rule)}</p><p class="text-xs text-muted-foreground">{rosterScopeLabel(item.rule, payload.rosters)} · {item.lastRun ? `${item.lastRun.status === 'success' ? 'Last ran' : item.lastRun.status === 'running' ? 'Running since' : item.lastRun.status === 'skipped' ? 'Condition not met' : item.lastRun.status === 'blocked' ? 'Author access changed' : 'Last run failed'} ${new Date(item.lastRun.at).toLocaleString()}` : 'Has not run yet'}</p></div><div class="flex gap-2">{#if item.rule.rosterId !== initialRosterId}<Button variant="outline" href={`/u/${serverId}/roster/${item.rule.rosterId}/workflow`}>View template workflows</Button>{:else if item.simple}<Button variant="outline" onclick={() => open(item)}>Edit rule</Button>{:else}<Button variant="outline" href={`/u/${serverId}/workflow/${item.id}/edit`}>Open workflow <ExternalLink class="ml-2 size-3" /></Button>{/if}{#if item.rule.rosterId === initialRosterId}<Button variant="ghost" size="icon" aria-label={`Delete ${item.name}`} onclick={() => deleting = item}><Trash2 class="size-4" /></Button>{/if}</div></div>
        {/each}
      </CardContent></Panel>
    {:else if !error}
      <Panel bodyClass="p-0"><CardContent class="py-10"><div class="mx-auto max-w-lg space-y-5"><Workflow class="size-5 text-muted-foreground" /><div class="space-y-2"><h3 class="font-semibold">Let the roster handle the follow-up</h3><p class="text-sm leading-6 text-muted-foreground">Start with a 30-minute crew reminder, or alert the organizer when an operation is short on signups.</p></div><div class="flex flex-wrap gap-2"><Button variant="outline" disabled={!currentRoster} onclick={() => { open(); name = 'Crew reminder'; }}>Crew reminder</Button><Button variant="outline" disabled={!currentRoster} onclick={() => { open(); name = 'Staffing alert'; rule.belowSignups = 5; rule.actions[0].kind = 'notify_organizer'; rule.actions[0].message = '{{ vars.event_roster.name }} has only {{ vars.event_roster.signup_count }} confirmed signups.\n{{ vars.event_roster.url }}'; }}>Staffing alert</Button></div>{#if !currentRoster}<p class="text-xs text-muted-foreground">This roster is unavailable or you do not have permission to configure its workflows.</p>{/if}</div></CardContent></Panel>
    {/if}
    {#if error}<Button variant="outline" onclick={load}>Try again</Button>{/if}
  {/if}
  </PageBody>
</Page>

<Dialog.Root open={deleting !== null} onOpenChange={(open) => { if (!open && !busyDelete) deleting = null; }}><Dialog.Content><Dialog.Header><Dialog.Title>Delete automation?</Dialog.Title><Dialog.Description>“{deleting?.name}” will stop running. Completed actions cannot be undone.</Dialog.Description></Dialog.Header><Dialog.Footer><Button variant="outline" disabled={busyDelete} onclick={() => deleting = null}>Cancel</Button><Button variant="destructive" disabled={busyDelete} onclick={remove}>{busyDelete ? 'Deleting…' : 'Delete automation'}</Button></Dialog.Footer></Dialog.Content></Dialog.Root>

<style>
  .field { width: 100%; min-height: 2.5rem; border: 1px solid hsl(var(--input)); border-radius: var(--radius-md, .375rem); background: hsl(var(--background)); color: hsl(var(--foreground)); padding: .5rem .75rem; font-size: .875rem; }
  .field:focus-visible { outline: 2px solid hsl(var(--ring)); outline-offset: 2px; }
  summary { list-style: none; } summary::-webkit-details-marker { display: none; }
</style>

