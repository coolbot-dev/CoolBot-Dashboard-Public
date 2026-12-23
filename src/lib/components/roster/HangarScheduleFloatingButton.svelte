<script lang="ts">
  import { onMount } from 'svelte';
  import { isExecHangarRoster } from '$lib/utils/execHangarUtils';
  import { Button } from '$lib/components/ui/button';
  import * as Table from '$lib/components/ui/table';
  import { Badge } from '$lib/components/ui/badge';
  import { Clock, Loader2, AlertCircle, X } from 'lucide-svelte';

  const LOG_PREFIX = '[HangarSchedule]';

  interface Props {
    rosterName: string | null | undefined;
    /** Roster start time in Unix seconds */
    startTime: number | null | undefined;
  }

  let { rosterName, startTime }: Props = $props();

  const showButton = $derived(
    isExecHangarRoster(rosterName) &&
    startTime != null &&
    startTime > 0
  );

  /** Expanded = full panel visible. Collapsed = only floating button. */
  let expanded = $state(true);
  let loading = $state(true);
  let hangarAvailable: boolean | null = $state(null);
  let initialOpenTime: Date | null = $state(null);
  let scheduleRows: { status: string; time: string }[] = $state([]);
  /** Roster start row: highlight the transition that *started* the segment containing roster start (last of "before" events) */
  const BEFORE_COUNT = 2;
  const AFTER_COUNT = 2;
  const highlightedIndex = BEFORE_COUNT - 1;

  const OPEN_DURATION = 3900246;
  const CLOSE_DURATION = 7200453;
  const CYCLE_DURATION = OPEN_DURATION + CLOSE_DURATION;

  function generateScheduleAroundTime(targetTime: Date): void {
    if (!initialOpenTime) {
      console.warn(LOG_PREFIX, 'generateScheduleAroundTime skipped: no initialOpenTime');
      return;
    }
    const schedule: { status: string; time: string }[] = [];
    const elapsedTimeSinceInitialOpen = targetTime.getTime() - initialOpenTime.getTime();
    const timeInCurrentCycle = elapsedTimeSinceInitialOpen % CYCLE_DURATION;

    let nextChangeTime: Date;
    let nextStatus: string;

    if (timeInCurrentCycle < OPEN_DURATION) {
      nextStatus = 'OFFLINE';
      nextChangeTime = new Date(targetTime.getTime() + (OPEN_DURATION - timeInCurrentCycle));
    } else {
      nextStatus = 'ONLINE';
      const remainingCloseDuration = timeInCurrentCycle - OPEN_DURATION;
      nextChangeTime = new Date(targetTime.getTime() + (CLOSE_DURATION - remainingCloseDuration));
    }

    let workingTime = new Date(nextChangeTime.getTime());
    let workingStatus = nextStatus;
    const beforeEvents: { status: string; time: string }[] = [];

    for (let i = 0; i < BEFORE_COUNT; i++) {
      if (workingStatus === 'ONLINE') {
        workingTime = new Date(workingTime.getTime() - CLOSE_DURATION);
        workingStatus = 'OFFLINE';
      } else {
        workingTime = new Date(workingTime.getTime() - OPEN_DURATION);
        workingStatus = 'ONLINE';
      }
      beforeEvents.unshift({
        status: workingStatus,
        time: workingTime.toLocaleString()
      });
    }

    schedule.push(...beforeEvents);
    workingTime = new Date(nextChangeTime.getTime());
    workingStatus = nextStatus;

    for (let i = 0; i < AFTER_COUNT + 1; i++) {
      schedule.push({
        status: workingStatus,
        time: workingTime.toLocaleString()
      });
      if (workingStatus === 'ONLINE') {
        workingTime = new Date(workingTime.getTime() + OPEN_DURATION);
        workingStatus = 'OFFLINE';
      } else {
        workingTime = new Date(workingTime.getTime() + CLOSE_DURATION);
        workingStatus = 'ONLINE';
      }
    }

    scheduleRows = schedule;
  }

  function safeParseOpenTime(value: string | null | undefined): Date | null {
    if (value == null || value === '') return null;
    try {
      const d = new Date(value);
      return isNaN(d.getTime()) ? null : d;
    } catch {
      return null;
    }
  }

  async function fetchHangarData() {
    loading = true;
    try {
      const res = await fetch('/api/hangar-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = res.ok ? await res.json().catch((e) => {
        console.error(LOG_PREFIX, 'res.json() failed', e);
        return null;
      }) : null;
      if (data?.success && data?.data) {
        hangarAvailable = data.data.hangarAvailable ?? null;
        const parsed = safeParseOpenTime(data.data.initialOpenTime);
        if (parsed) {
          initialOpenTime = parsed;
          if (startTime != null && startTime > 0) {
            const targetTime = new Date(startTime * 1000);
            generateScheduleAroundTime(targetTime);
          }
        } else {
          console.warn(LOG_PREFIX, 'no valid initialOpenTime from API', data.data.initialOpenTime);
        }
      } else {
        console.warn(LOG_PREFIX, 'no valid response', res.ok ? 'success/data missing' : `status ${res.status}`);
      }
    } catch (e) {
      console.error(LOG_PREFIX, 'fetch error', e);
    } finally {
      loading = false;
    }
  }

  onMount(async () => {
    if (!showButton) {
      loading = false;
      return;
    }
    await fetchHangarData();
  });

  $effect(() => {
    if (showButton && !initialOpenTime) {
      fetchHangarData();
    }
  });

  $effect(() => {
    if (!loading && initialOpenTime && startTime != null && startTime > 0) {
      const targetTime = new Date(startTime * 1000);
      if (!isNaN(targetTime.getTime())) {
        generateScheduleAroundTime(targetTime);
      }
    }
  });
</script>

{#if showButton}
  {#if expanded}
    <div
      class="fixed bottom-6 right-6 z-40 w-[380px] rounded-lg border bg-card shadow-lg flex flex-col max-h-[min(80vh,480px)]"
      role="region"
      aria-label="Executive hangar schedule"
    >
      <div class="flex items-center justify-between p-3 border-b shrink-0">
        <div>
          <p class="text-sm font-medium">Executive Hangar Schedule</p>
          <p class="text-xs text-muted-foreground">Around roster start time</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          class="h-8 w-8 shrink-0"
          onclick={() => (expanded = false)}
          aria-label="Collapse to button"
        >
          <X class="h-4 w-4" />
        </Button>
      </div>
      <div class="p-3 overflow-y-auto min-h-0">
        {#if loading}
          <div class="flex items-center justify-center gap-2 py-8 text-muted-foreground">
            <Loader2 class="h-5 w-5 animate-spin" />
            <span class="text-sm">Loading schedule...</span>
          </div>
        {:else if scheduleRows.length > 0}
          <Table.Root class="whitespace-nowrap">
            <Table.Header>
              <Table.Row>
                <Table.Head class="w-[100px]">Status</Table.Head>
                <Table.Head>Time</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each scheduleRows as row, index}
                <Table.Row class={index === highlightedIndex ? 'bg-muted/50' : ''}>
                  <Table.Cell class="align-middle whitespace-nowrap">
                    <Badge
                      variant={row.status === 'ONLINE' ? 'default' : 'secondary'}
                      class={row.status === 'ONLINE' ? 'bg-green-500/20 text-green-500 border-green-500/50' : ''}
                    >
                      {row.status}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell class="text-sm text-muted-foreground align-middle whitespace-nowrap">
                    {#if index === highlightedIndex}
                      <span class="inline-flex items-center gap-1.5">
                        <Badge
                        class="shrink-0 py-0 px-1.5 text-xs font-normal border-transparent bg-[hsl(var(--sidebar-primary))] text-[hsl(var(--sidebar-primary-foreground))]"
                        title="Roster start"
                      >←</Badge>
                        <span>{row.time}</span>
                      </span>
                    {:else}
                      {row.time}
                    {/if}
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        {:else}
          <div class="flex flex-col items-center justify-center gap-2 py-6 text-center text-muted-foreground">
            <AlertCircle class="h-10 w-10 opacity-50" />
            <p class="text-sm">Schedule data is not available.</p>
            <p class="text-xs">Check the console for [HangarSchedule] logs.</p>
          </div>
        {/if}
      </div>
    </div>
  {:else}
    <button
      type="button"
      class="fixed bottom-6 right-6 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
      aria-label="Show executive hangar schedule"
      onclick={() => (expanded = true)}
    >
      <Clock class="h-5 w-5" />
    </button>
  {/if}
{/if}
