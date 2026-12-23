<script lang="ts">
  import { rosterVoteStore, type RosterVoteSlot } from '$lib/stores/rosterVoteStore';
  import { rosterStore } from '$lib/stores/rosterStore';
  import { wsStore } from '$lib/stores/wsStore';
  import MultiSelectField from '$lib/components/ui/MultiSelectField.svelte';
  import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '$lib/components/ui/sheet';
  import * as Dialog from '$lib/components/ui/dialog';
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import { Callout, Page, PageBody, PageState, PageToolbar, Panel } from '$lib/components/page';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Check, ChevronLeft, ChevronRight, Clock3, Link2, Settings2, Trash2, Vote } from 'lucide-svelte';
  import type { PageData } from './$types';

  type CalendarDay = { date: number; isCurrentMonth: boolean; slots: RosterVoteSlot[]; dateObj: Date };
  let { data }: { data: PageData } = $props();
  const serverId = $derived(data.serverId ?? '');
  const canConfigureRoster = $derived((data.canCreateRoster ?? false) || (data.canManageRoster ?? false));
  const voteState = $derived($rosterVoteStore);
  const rosterState = $derived($rosterStore);
  let activeVoteSlotId = $state<string | null>(null);
  const slots = $derived(voteState.slots);
  const slotResults = $derived(voteState.slotResults);
  const selectedSlotId = $derived(voteState.selectedSlotId);
  const activeVoteSlot = $derived(slots.find((slot) => slot.snowflakeID === activeVoteSlotId) ?? null);
  const activeVoteSlotResults = $derived(activeVoteSlotId ? slotResults[activeVoteSlotId] ?? null : null);
  const templateRosters = $derived(rosterState.serverId === serverId ? [...(rosterState.templateRosters ?? [])] : []);
  const templateOptions = $derived(templateRosters.map((roster) => ({ object_id: getRosterId(roster), object_name: roster?.name ?? getRosterId(roster) })));
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  let configureMode = $state(false), currentDate = $state(new Date()), saving = $state(false), submittingTemplateId = $state<string | null>(null);
  let editorDate = $state<Date | null>(null), editingSlotId = $state<string | null>(null), formError = $state('');
  let newTime = $state('20:00'), newTemplateIds = $state<string[]>([]), newVoteCloseHours = $state(24), repeatWeeklyUntil = $state(''), repeatOnWeekdays = $state<number[]>([]);
  let prevWsState = $state($wsStore.state), wsReconnectInitialized = $state(false);
  let voteModalOpen = $state(false), editorModalOpen = $state(false);
  let showDeleteSlotConfirm = $state(false), deleteSlotError = $state('');

  const currentMonth = $derived(currentDate.getMonth()), currentYear = $derived(currentDate.getFullYear());
  const editingSlot = $derived(slots.find((slot) => slot.snowflakeID === editingSlotId) ?? null);
  const upcomingSlots = $derived.by(() => (slots.filter((slot) => slot.scheduledAtMs >= Date.now()).length ? slots.filter((slot) => slot.scheduledAtMs >= Date.now()) : slots).slice(0, 6));
  const leaderSummary = $derived.by(() => activeVoteSlotResults?.leaderTemplateId ? { id: activeVoteSlotResults.leaderTemplateId, name: getTemplateName(activeVoteSlotResults.leaderTemplateId), count: getVoteCount(activeVoteSlotResults.leaderTemplateId) } : null);
  const calendarDays = $derived.by<CalendarDay[]>(() => {
    const first = new Date(currentYear, currentMonth, 1), last = new Date(currentYear, currentMonth + 1, 0), prevLast = new Date(currentYear, currentMonth, 0), out: CalendarDay[] = [];
    for (let i = first.getDay() - 1; i >= 0; i -= 1) { const d = new Date(currentYear, currentMonth - 1, prevLast.getDate() - i); out.push({ date: d.getDate(), isCurrentMonth: false, slots: getSlotsForDate(d), dateObj: d }); }
    for (let i = 1; i <= last.getDate(); i += 1) { const d = new Date(currentYear, currentMonth, i); out.push({ date: i, isCurrentMonth: true, slots: getSlotsForDate(d), dateObj: d }); }
    while (out.length % 7 !== 0) { const d = new Date(currentYear, currentMonth + 1, out.length - (first.getDay() + last.getDate()) + 1); out.push({ date: d.getDate(), isCurrentMonth: false, slots: getSlotsForDate(d), dateObj: d }); }
    return out;
  });

  function monthRange() { return { fromMs: new Date(currentYear, currentMonth, 1).getTime(), toMs: new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999).getTime() }; }
  function getRosterId(roster: any) { return roster?.snowflakeID ?? roster?.object_id ?? roster?.id ?? ''; }
  function getTemplateRoster(templateId: string) { return templateRosters.find((roster) => getRosterId(roster) === templateId) ?? null; }
  function getTemplateResult(slotId: string | null, templateId: string) { return slotId ? slotResults[slotId]?.results?.find((row) => row.templateId === templateId) ?? null : null; }
  function getTemplateName(templateId: string, slotId: string | null = activeVoteSlotId ?? selectedSlotId) { return getTemplateRoster(templateId)?.name ?? getTemplateResult(slotId, templateId)?.templateName ?? templateId; }
  function getSlotsForDate(date: Date) { return slots.filter((slot) => new Date(slot.scheduledAtMs).toDateString() === date.toDateString()); }
  function isVoteClosed(slot: RosterVoteSlot) { return Boolean(slot.voteClosesAtMs && slot.voteClosesAtMs <= Date.now()); }
  function canVoteOnSlot(slot: RosterVoteSlot) { return slot.status === 'open' && !isVoteClosed(slot); }
  function getSlotState(slot: RosterVoteSlot) { return slot.status === 'posted' ? { label: 'Posted', variant: 'success' as const } : (slot.status === 'closed' || isVoteClosed(slot)) ? { label: 'Closed', variant: 'muted' as const } : { label: 'Open', variant: 'info' as const }; }
  function formatDateTime(ms: number) { return new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); }
  function formatDate(ms: number) { return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }
  function formatTime(ms: number) { return new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  function getVoteCount(templateId: string) { return activeVoteSlotResults?.results?.find((row) => row.templateId === templateId)?.count ?? 0; }
  function getVotePercent(templateId: string) { return activeVoteSlotResults?.totalVotes ? Math.round((getVoteCount(templateId) / activeVoteSlotResults.totalVotes) * 100) : 0; }
  function isSelectedTemplate(templateId: string) { return activeVoteSlotResults?.myVote?.templateId === templateId; }
  function isLeadingTemplate(templateId: string) { return activeVoteSlotResults?.leaderTemplateId === templateId && getVoteCount(templateId) > 0; }

  async function refreshMonthSlots() { if (serverId) { const range = monthRange(); await rosterVoteStore.loadSlots(serverId, range.fromMs, range.toMs); } }
  async function refreshBoardStatus() { if (serverId) try { await rosterVoteStore.loadBoardStatus(serverId); } catch (e) { console.error(e); } }
  $effect(() => { if (serverId) void refreshMonthSlots(); });
  $effect(() => { if (serverId) void refreshBoardStatus(); });
  $effect(() => { if (serverId && canConfigureRoster) void rosterStore.loadRosters(serverId, true); });
  $effect(() => { if (serverId && activeVoteSlotId) void rosterVoteStore.ensureSlotResults(serverId, activeVoteSlotId); });
  $effect(() => { if (!configureMode || (editingSlotId && !editingSlot)) resetEditor(); });
  $effect(() => { if (!voteModalOpen && activeVoteSlotId) activeVoteSlotId = null; });
  $effect(() => { if (configureMode && (editorDate || editingSlotId) && !editorModalOpen) editorModalOpen = true; });
  $effect(() => { if (!editorModalOpen && (editorDate || editingSlotId)) resetEditor(); });
  $effect(() => { const wsState = $wsStore.state; if (!wsReconnectInitialized) { prevWsState = wsState; wsReconnectInitialized = true; return; } const reconnected = prevWsState !== 'connected' && wsState === 'connected'; prevWsState = wsState; if (reconnected && serverId) { void refreshMonthSlots(); void refreshBoardStatus(); if (canConfigureRoster) void rosterStore.loadRosters(serverId, true); } });

  function resetEditor() { editorDate = null; editingSlotId = null; formError = ''; newTime = '20:00'; newTemplateIds = []; newVoteCloseHours = 24; repeatWeeklyUntil = ''; repeatOnWeekdays = []; }
  function closeEditorModal() { editorModalOpen = false; resetEditor(); }
  function closeVoteModal() { voteModalOpen = false; activeVoteSlotId = null; }
  function openVoteSheet(slotId: string) { rosterVoteStore.setSelectedSlot(slotId); activeVoteSlotId = slotId; voteModalOpen = true; }
  function beginCreateSlot(date: Date) { editorDate = new Date(date); editingSlotId = null; formError = ''; newTime = '20:00'; newTemplateIds = []; newVoteCloseHours = 24; repeatWeeklyUntil = ''; repeatOnWeekdays = [date.getDay()]; }
  function beginEditSlot(slot: RosterVoteSlot) { editingSlotId = slot.snowflakeID; editorDate = null; formError = ''; newTime = new Date(slot.scheduledAtMs).toTimeString().slice(0, 5); newTemplateIds = [...slot.templateIds]; newVoteCloseHours = slot.voteClosesAtMs ? Math.max(1, Math.round((slot.scheduledAtMs - slot.voteClosesAtMs) / 3600000)) : 24; repeatWeeklyUntil = ''; repeatOnWeekdays = [new Date(slot.scheduledAtMs).getDay()]; }
  function previousMonth() { currentDate = new Date(currentYear, currentMonth - 1, 1); }
  function nextMonth() { currentDate = new Date(currentYear, currentMonth + 1, 1); }
  function goToToday() { currentDate = new Date(); }
  function toggleWeekday(day: number) { repeatOnWeekdays = repeatOnWeekdays.includes(day) ? repeatOnWeekdays.filter((entry) => entry !== day) : [...repeatOnWeekdays, day].sort((a, b) => a - b); }
  function toggleTemplate(templateId: string) { newTemplateIds = newTemplateIds.includes(templateId) ? newTemplateIds.filter((id) => id !== templateId) : [...newTemplateIds, templateId]; }
  function getCreateDates() { const source = editorDate ?? (editingSlot ? new Date(editingSlot.scheduledAtMs) : null); if (!source) return []; const [h, m] = newTime.split(':').map(Number); const primary = new Date(source.getFullYear(), source.getMonth(), source.getDate(), h, m, 0, 0); const dates = new Map<number, Date>(); dates.set(primary.getTime(), primary); if (editingSlot || repeatOnWeekdays.length === 0) return [...dates.values()].sort((a, b) => a.getTime() - b.getTime()); if (repeatWeeklyUntil) { const end = new Date(`${repeatWeeklyUntil}T23:59:59`); for (let t = primary.getTime(); t <= end.getTime(); t += 86400000) { const d = new Date(t); if (repeatOnWeekdays.includes(d.getDay())) dates.set(d.setHours(h, m, 0, 0), new Date(d)); } return [...dates.values()].sort((a, b) => a.getTime() - b.getTime()); } const weekStart = new Date(primary); weekStart.setDate(primary.getDate() - primary.getDay()); for (let i = 0; i < 7; i += 1) { const d = new Date(weekStart); d.setDate(weekStart.getDate() + i); if (d.getTime() >= primary.getTime() && repeatOnWeekdays.includes(d.getDay())) dates.set(d.setHours(h, m, 0, 0), new Date(d)); } return [...dates.values()].sort((a, b) => a.getTime() - b.getTime()); }
  async function saveSlot() { formError = ''; if (!serverId || newTemplateIds.length === 0) { formError = 'Select at least one template.'; return; } saving = true; try { const dates = getCreateDates(); if (dates.length === 0) throw new Error('Choose a valid slot date.'); if (editingSlot) { const scheduledAtMs = dates[0].getTime(), voteClosesAtMs = scheduledAtMs - newVoteCloseHours * 3600000; if (scheduledAtMs <= Date.now()) throw new Error('Scheduled time must be in the future.'); if (voteClosesAtMs <= Date.now()) throw new Error('Vote close time must be in the future.'); if (voteClosesAtMs >= scheduledAtMs) throw new Error('Vote close time must be before the slot starts.'); await rosterVoteStore.updateSlot(serverId, editingSlot.snowflakeID, { scheduledAtMs, voteClosesAtMs, templateIds: newTemplateIds }); } else { const futureDates = dates.filter((entry) => entry.getTime() > Date.now()); if (futureDates.length === 0) throw new Error('Each created slot must be in the future.'); for (const date of futureDates) { const scheduledAtMs = date.getTime(), voteClosesAtMs = scheduledAtMs - newVoteCloseHours * 3600000; if (voteClosesAtMs <= Date.now()) throw new Error('Vote close time must be in the future for every created slot.'); if (voteClosesAtMs >= scheduledAtMs) throw new Error('Vote close time must be before the slot starts.'); await rosterVoteStore.createSlot(serverId, scheduledAtMs, newTemplateIds, voteClosesAtMs); } } await refreshBoardStatus(); closeEditorModal(); } catch (e: any) { formError = e?.message ?? 'Failed to save slot.'; } finally { saving = false; } }
  function openDeleteSlotConfirm() {
    if (!editingSlot) return;
    deleteSlotError = '';
    showDeleteSlotConfirm = true;
  }

  async function confirmDeleteSlot() {
    if (!serverId || !editingSlot) return;
    saving = true;
    deleteSlotError = '';
    try {
      await rosterVoteStore.deleteSlot(serverId, editingSlot.snowflakeID);
      await refreshBoardStatus();
      showDeleteSlotConfirm = false;
      closeEditorModal();
    } catch (e: any) {
      deleteSlotError = e?.message ?? 'Failed to delete slot.';
    } finally {
      saving = false;
    }
  }
  async function handleVote(templateId: string) { if (!serverId || !activeVoteSlot || !canVoteOnSlot(activeVoteSlot) || submittingTemplateId) return; submittingTemplateId = templateId; try { await rosterVoteStore.voteForSlot(serverId, activeVoteSlot.snowflakeID, templateId); } finally { submittingTemplateId = null; } }
</script>

<svelte:head><title>Roster Vote - {(data as any).server?.object_name ?? 'Server'}</title></svelte:head>

<Page>
  <Dialog.Root bind:open={showDeleteSlotConfirm}>
    <Dialog.Content class="!max-w-md w-auto">
      <Dialog.Header>
        <Dialog.Title>Delete vote slot?</Dialog.Title>
        <Dialog.Description>
          {#if editingSlot}
            This removes the slot scheduled for <strong>{formatDateTime(editingSlot.scheduledAtMs)}</strong> and all votes cast for it. This cannot be undone.
          {:else}
            This vote slot will be removed. This cannot be undone.
          {/if}
        </Dialog.Description>
      </Dialog.Header>
      {#if deleteSlotError}
        <div class="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{deleteSlotError}</div>
      {/if}
      <Dialog.Footer class="gap-2 sm:gap-2">
        <Button variant="outline" onclick={() => (showDeleteSlotConfirm = false)} disabled={saving}>Cancel</Button>
        <Button variant="destructive" onclick={() => void confirmDeleteSlot()} disabled={saving}>
          {#if saving}Deleting...{:else}Delete slot{/if}
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>

  <PageToolbar>
    <span class="text-sm font-medium tabular-nums">{monthNames[currentMonth]} {currentYear}</span>
    <Button variant="outline" size="sm" onclick={previousMonth} aria-label="Previous month"><ChevronLeft class="size-4" /></Button>
    <Button variant="outline" size="sm" onclick={goToToday}>Today</Button>
    <Button variant="outline" size="sm" onclick={nextMonth} aria-label="Next month"><ChevronRight class="size-4" /></Button>
    <span class="hidden text-xs text-muted-foreground lg:inline">{configureMode ? 'Select a day to add a slot, or select a slot to edit it.' : 'Select a slot to review options and vote.'}</span>
    {#snippet actions()}
      <Button variant="outline" size="sm" onclick={() => void refreshBoardStatus()}><Link2 class="mr-2 size-4" />Sync board</Button>
      {#if canConfigureRoster}
        <Button variant={configureMode ? 'default' : 'outline'} size="sm" onclick={() => { configureMode = !configureMode; }}><Settings2 class="mr-2 size-4" />{configureMode ? 'Exit configure' : 'Configure slots'}</Button>
      {/if}
    {/snippet}
  </PageToolbar>

  <PageBody>
    {#if voteState.error}
      <Callout variant="danger">{voteState.error}</Callout>
    {/if}

    {#if voteState.boardStatus && !voteState.boardStatus.linked}
      <Callout variant="warning">
        <p class="font-medium">Discord board not linked</p>
        <p class="text-muted-foreground">
          Vote in Discord with <code class="font-mono text-[0.8125rem]">/rstr vote</code>.
          {#if canConfigureRoster}
            Run <code class="font-mono text-[0.8125rem]">/roster voteboard</code> to post the board.
          {:else}
            A manager can post the board with <code class="font-mono text-[0.8125rem]">/roster voteboard</code>.
          {/if}
        </p>
        {#if voteState.boardLoading}
          <span class="mt-1 flex items-center gap-2 text-xs text-muted-foreground"><LoadingSpinner size="small" />Updating...</span>
        {/if}
      </Callout>
    {/if}

    <Panel title="Next up">
      {#if upcomingSlots.length === 0}
        <div class="rounded-md border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">No slots scheduled this month.</div>
      {:else}
        <div class="grid gap-3 lg:grid-cols-2">
          {#each upcomingSlots as slot}
            <button type="button" class="rounded-lg border p-4 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 {selectedSlotId === slot.snowflakeID ? 'border-primary bg-primary/5' : 'border-border'}" onclick={() => { if (configureMode && canConfigureRoster) beginEditSlot(slot); else openVoteSheet(slot.snowflakeID); }}>
              <div class="flex items-start justify-between gap-3"><div><div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">{formatDate(slot.scheduledAtMs)}</div><div class="mt-1 text-lg font-semibold tabular-nums">{formatTime(slot.scheduledAtMs)}</div></div><Badge variant={getSlotState(slot).variant}>{getSlotState(slot).label}</Badge></div>
              <div class="mt-3 grid gap-2 text-sm text-muted-foreground"><div class="flex items-center gap-2"><Clock3 class="size-4" />Closes {slot.voteClosesAtMs ? formatDateTime(slot.voteClosesAtMs) : 'No close time'}</div><div>{slot.templateIds.length} option{slot.templateIds.length === 1 ? '' : 's'}</div></div>
            </button>
          {/each}
        </div>
      {/if}
    </Panel>

    {#if voteState.slotsLoading && slots.length === 0}
      <PageState variant="loading" skeleton="cards" />
    {:else}
      <div class="grid grid-cols-7 overflow-hidden rounded-lg border border-border">
        {#each dayNames as day}<div class="border-b border-r border-border bg-muted/40 px-3 py-2 text-center text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground last:border-r-0">{day}</div>{/each}
        {#each calendarDays as day}
          <div role="button" tabindex="0" class="min-h-[132px] border-b border-r border-border p-2 {day.isCurrentMonth ? 'bg-background' : 'bg-muted/25 text-muted-foreground'} {configureMode && canConfigureRoster ? 'cursor-pointer hover:bg-primary/5' : ''}" onclick={() => { if (configureMode && canConfigureRoster) beginCreateSlot(day.dateObj); }} onkeydown={(event) => { if ((event.key === 'Enter' || event.key === ' ') && configureMode && canConfigureRoster) { event.preventDefault(); beginCreateSlot(day.dateObj); } }}>
            <div class="flex items-center justify-between"><span class="text-sm font-semibold tabular-nums">{day.date}</span>{#if day.isCurrentMonth && configureMode && canConfigureRoster}<span class="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Add</span>{/if}</div>
            <div class="mt-2 space-y-2">
              {#each day.slots as slot}
                <button type="button" class="w-full rounded-md border px-2 py-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 {selectedSlotId === slot.snowflakeID ? 'border-primary bg-primary/5' : 'border-border'}" onclick={(event) => { event.stopPropagation(); if (configureMode && canConfigureRoster) beginEditSlot(slot); else openVoteSheet(slot.snowflakeID); }}>
                  <div class="flex items-center justify-between gap-2"><span class="truncate text-sm font-medium tabular-nums">{formatTime(slot.scheduledAtMs)}</span><Badge variant={getSlotState(slot).variant}>{getSlotState(slot).label}</Badge></div>
                  <div class="mt-1 text-xs text-muted-foreground">{slot.templateIds.length} option{slot.templateIds.length === 1 ? '' : 's'}</div>
                </button>
              {/each}
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </PageBody>

  {#if activeVoteSlot}
    <Sheet bind:open={voteModalOpen}>
      <SheetContent side="right" overlayClass="bg-transparent pointer-events-none" interactOutsideBehavior="ignore" onClose={closeVoteModal} class="w-[min(96vw,760px)] sm:max-w-[760px] overflow-y-auto p-0">
        <div class="overflow-hidden">
          <div class="border-b bg-muted/30 px-6 py-5">
            <div class="space-y-2 pr-8">
              <div class="flex flex-wrap items-center gap-2"><Badge variant={getSlotState(activeVoteSlot).variant}>{getSlotState(activeVoteSlot).label}</Badge>{#if activeVoteSlotResults?.tie}<Badge variant="secondary">Tie breaks by template order</Badge>{/if}</div>
              <SheetTitle class="text-xl">{formatDateTime(activeVoteSlot.scheduledAtMs)}</SheetTitle>
              <SheetDescription>Closes {activeVoteSlot.voteClosesAtMs ? formatDateTime(activeVoteSlot.voteClosesAtMs) : 'without a scheduled time'}.</SheetDescription>
            </div>
          </div>
          <div class="space-y-5 px-6 py-6">
            <div class="grid gap-3 sm:grid-cols-3">
              <div class="rounded-2xl border bg-muted/20 px-4 py-3"><div class="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Vote window</div><div class="mt-2 text-sm font-medium">{activeVoteSlot.voteClosesAtMs ? formatDateTime(activeVoteSlot.voteClosesAtMs) : 'No close time set'}</div></div>
              <div class="rounded-2xl border bg-muted/20 px-4 py-3"><div class="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Current leader</div><div class="mt-2 text-sm font-medium">{leaderSummary ? `${leaderSummary.name} (${leaderSummary.count})` : 'No votes yet'}</div></div>
              <div class="rounded-2xl border bg-muted/20 px-4 py-3"><div class="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Outcome</div><div class="mt-2 text-sm font-medium">{activeVoteSlot.status === 'posted' && activeVoteSlot.winnerTemplateId ? `Posted from ${getTemplateName(activeVoteSlot.winnerTemplateId)}` : activeVoteSlot.winnerTemplateId ? `Winner: ${getTemplateName(activeVoteSlot.winnerTemplateId)}` : activeVoteSlot.status === 'closed' ? 'Closed without a winner' : 'Still open'}</div></div>
            </div>
            {#if !activeVoteSlotResults}
              <div class="flex items-center gap-2 rounded-xl border border-border px-4 py-4 text-sm text-muted-foreground"><LoadingSpinner size="small" />Loading slot details...</div>
            {:else}
              <div class="space-y-4">
                {#each activeVoteSlot.templateIds as templateId}
                  {@const templateDescription = getTemplateRoster(templateId)?.description}
                  <article class="overflow-hidden rounded-2xl border border-border bg-card">
                    <div class="p-4">
                      <div class="flex items-start justify-between gap-3">
                        <div class="space-y-1">
                          <h3 class="text-base font-semibold">{getTemplateName(templateId)}</h3>
                          {#if templateDescription}
                            <p class="text-sm text-muted-foreground">{templateDescription}</p>
                          {/if}
                        </div>
                        <div class="flex flex-wrap gap-2">{#if isSelectedTemplate(templateId)}<Badge variant="default"><Check class="mr-1 size-3.5" />Your vote</Badge>{/if}{#if isLeadingTemplate(templateId)}<Badge variant={activeVoteSlotResults.tie ? 'secondary' : 'outline'}>{activeVoteSlotResults.tie ? 'Tied lead' : 'Leading'}</Badge>{/if}</div>
                      </div>
                      <div class="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                        <div class="space-y-2"><div class="flex items-center justify-between text-sm"><span class="text-muted-foreground">{getVoteCount(templateId)} vote{getVoteCount(templateId) === 1 ? '' : 's'}</span><span class="font-medium">{getVotePercent(templateId)}%</span></div><div class="h-2 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-primary transition-[width]" style={`width: ${getVotePercent(templateId)}%`}></div></div></div>
                        {#if canVoteOnSlot(activeVoteSlot)}<Button size="sm" variant={isSelectedTemplate(templateId) ? 'outline' : 'default'} disabled={Boolean(submittingTemplateId)} onclick={() => handleVote(templateId)}>{#if submittingTemplateId === templateId}<LoadingSpinner size="small" />{:else}<Vote class="mr-2 size-4" />{/if}{isSelectedTemplate(templateId) ? 'Update vote' : 'Vote'}</Button>{/if}
                      </div>
                    </div>
                  </article>
                {/each}
              </div>
            {/if}
            <div class="flex justify-end">
              <Button variant="outline" onclick={closeVoteModal}>Close</Button>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  {/if}

  {#if configureMode && (editorDate || editingSlotId)}
    <Sheet bind:open={editorModalOpen}>
      <SheetContent side="right" overlayClass="bg-transparent" onClose={closeEditorModal} class="w-[min(96vw,680px)] sm:max-w-[680px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{editingSlot ? 'Edit slot' : 'New slot'}</SheetTitle>
          <SheetDescription>{editingSlot ? 'Update timing and templates for this slot.' : 'Create one or more slots from the selected day.'}</SheetDescription>
        </SheetHeader>
        <div class="space-y-5">
          {#if formError}<div class="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</div>{/if}
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-2"><div class="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Date</div><div class="rounded-xl border bg-muted/30 px-3 py-2 text-sm">{editingSlot ? formatDateTime(editingSlot.scheduledAtMs) : editorDate ? editorDate.toLocaleDateString(undefined, { dateStyle: 'full' }) : 'Choose a date'}</div></div>
            <div class="space-y-2"><label for="slot-time" class="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Start time</label><input id="slot-time" type="time" bind:value={newTime} class="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20" /></div>
          </div>
          <div class="space-y-2"><label for="close-hours" class="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Vote closes (hours before start)</label><input id="close-hours" type="number" min="1" max="168" bind:value={newVoteCloseHours} class="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20" /></div>
          {#if !editingSlot}
            <div class="space-y-3">
              <div class="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Repeat weekdays</div>
              <div class="flex flex-wrap gap-2">{#each dayNames as label, day}<button type="button" class="rounded-full border px-3 py-1.5 text-sm transition-colors {repeatOnWeekdays.includes(day) ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted/50'}" onclick={() => toggleWeekday(day)}>{label}</button>{/each}</div>
              <input type="date" bind:value={repeatWeeklyUntil} class="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>
          {/if}
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div class="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Candidate templates</div>
              <div class="text-xs text-muted-foreground">{newTemplateIds.length} selected</div>
            </div>
            {#if templateRosters.length === 0}
              <div class="rounded-xl border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">No templates available yet.</div>
            {:else}
              <MultiSelectField
                options={templateOptions}
                bind:selectedValues={newTemplateIds}
                placeholder="Search templates..."
                type="template"
                emptyValueBehavior="empty-array"
              />
            {/if}
          </div>
        </div>
        <SheetFooter>
          <Button size="sm" variant="outline" disabled={saving} onclick={closeEditorModal}>Cancel</Button>
          {#if editingSlot}<Button size="sm" variant="outline" class="text-destructive" disabled={saving} onclick={openDeleteSlotConfirm}><Trash2 class="mr-2 size-4" />Delete slot</Button>{/if}
          <Button size="sm" disabled={saving} onclick={saveSlot}>{editingSlot ? 'Save slot' : 'Create slot'}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  {/if}
</Page>
