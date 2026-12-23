<script lang="ts">
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';

  let {
    rosterId,
    rosterStartMs = null,
    gated = false,
    onCreated
  }: {
    rosterId: string;
    rosterStartMs?: number | null;
    gated?: boolean;
    onCreated?: () => void | Promise<void>;
  } = $props();

  let label = $state('');
  let body = $state('');
  let eventAtLocal = $state(toDatetimeLocalValue(Date.now()));
  let submitting = $state(false);
  let message = $state<{ ok: boolean; text: string } | null>(null);

  function toDatetimeLocalValue(ms: number): string {
    if (!Number.isFinite(ms) || ms <= 0) return '';
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!label.trim() || !body.trim() || submitting) return;
    submitting = true;
    message = null;
    try {
      // datetime-local has no zone; resolve it in the browser so the note lands at the user's local time.
      const eventAt = eventAtLocal ? new Date(eventAtLocal).getTime() : Date.now();
      const response = await fetch(`/api/roster-timeline/${encodeURIComponent(rosterId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: label.trim(), body: body.trim(), eventAt })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || 'Failed to create timeline entry');
      }
      label = '';
      body = '';
      eventAtLocal = toDatetimeLocalValue(Date.now());
      message = { ok: true, text: result?.message ?? 'Timeline entry created.' };
      await onCreated?.();
    } catch (error) {
      console.error('Error creating timeline note:', error);
      message = { ok: false, text: error instanceof Error ? error.message : 'Failed to create timeline entry' };
    } finally {
      submitting = false;
    }
  }
</script>

<form class="space-y-3" onsubmit={submit}>
  <div class="space-y-2">
    <Label for="entry-label">Label</Label>
    <Input id="entry-label" bind:value={label} placeholder="e.g. Griefed" required />
  </div>
  <div class="space-y-2">
    <Label for="entry-body">Details</Label>
    <Textarea id="entry-body" bind:value={body} class="min-h-[120px]" placeholder="What happened…" required />
  </div>
  <div class="space-y-2">
    <Label for="entry-when">When</Label>
    <Input id="entry-when" type="datetime-local" bind:value={eventAtLocal} required />
    <div class="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" onclick={() => (eventAtLocal = toDatetimeLocalValue(Date.now()))}>
        Now
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onclick={() => rosterStartMs && (eventAtLocal = toDatetimeLocalValue(rosterStartMs))}
        disabled={!rosterStartMs}
      >
        Roster start
      </Button>
    </div>
  </div>
  <Button type="submit" disabled={gated || submitting}>
    {submitting ? 'Adding…' : 'Add note'}
  </Button>
  {#if gated}
    <p class="text-xs text-muted-foreground">Upgrade to Pro to add notes when plan gating is on.</p>
  {/if}
  {#if message}
    <p class="text-sm {message.ok ? 'text-emerald-500' : 'text-destructive'}">{message.text}</p>
  {/if}
</form>
