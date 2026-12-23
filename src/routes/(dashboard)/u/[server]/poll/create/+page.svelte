<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import { pollStore } from '$lib/stores/pollStore';
  import { Page, PageBody, PageFooter, PageSection } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Textarea } from '$lib/components/ui/textarea';
  import { Label } from '$lib/components/ui/label';
  import { Switch } from '$lib/components/ui/switch';
  import ImageUploadZone from '$lib/components/ImageUploadZone.svelte';
  import DateTimePicker from '$lib/components/DateTimePickerCustom.svelte';
  import MentionResolutionHint from '$lib/components/MentionResolutionHint.svelte';
  import { GripVertical, Plus, Trash2 } from 'lucide-svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();

  let name = $state('');
  let description = $state('');
  let choices = $state<Array<{ id: string; label: string; order: number }>>([{ id: crypto.randomUUID().slice(0, 16), label: '', order: 0 }]);
  let maxChoicesPerUser = $state(1);
  let anonymous = $state(false);
  let endTime = $state('');
  let mediaUrls = $state<string[]>([]);

  let saving = $state(false);

  const serverId = $derived((data.server as any)?.object_id ?? data.serverId ?? '');
  const basePath = $derived(`/u/${serverId}/poll`);

  onMount(() => {
    const templateId = page.url.searchParams.get('template');
    if (templateId) {
      loadTemplate(templateId);
    }
  });

  async function loadTemplate(templateId: string) {
    try {
      const p = await pollStore.getPoll(templateId);
      if (p?.state === 'TEMPLATE') {
        name = p.name || '';
        description = p.description || '';
        const ch = p.choices;
        if (ch && typeof ch === 'object') {
          choices = Object.entries(ch).map(([id, c]: [string, any], i) => ({
            id: id,
            label: c?.label ?? '',
            order: i
          }));
          if (choices.length === 0) choices = [{ id: crypto.randomUUID().slice(0, 16), label: '', order: 0 }];
        }
        maxChoicesPerUser = Math.min(25, Math.max(1, p.maxChoicesPerUser ?? 1));
        anonymous = p.anonymous ?? false;
        const urls = p.mediaUrls;
        mediaUrls = Array.isArray(urls) ? urls.filter((u: any) => u && String(u).trim()).slice(0, 4) : [];
        if (p.endTime && p.endTime > 0) {
          const d = new Date(p.endTime * 1000);
          endTime = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        }
      }
    } catch (e) {
      console.error('Failed to load template:', e);
    }
  }

  function addChoice() {
    if (choices.length >= 25) return;
    choices = [...choices, { id: crypto.randomUUID().slice(0, 16), label: '', order: choices.length }];
  }

  function removeChoice(idx: number) {
    if (choices.length <= 1) return;
    choices = choices.filter((_, i) => i !== idx).map((c, i) => ({ ...c, order: i }));
  }

  function moveChoice(idx: number, dir: -1 | 1) {
    const next = idx + dir;
    if (next < 0 || next >= choices.length) return;
    const arr = [...choices];
    [arr[idx], arr[next]] = [arr[next], arr[idx]];
    choices = arr.map((c, i) => ({ ...c, order: i }));
  }

  async function handleCreate() {
    const validChoices = choices.filter((c) => c.label?.trim());
    if (validChoices.length === 0) {
      toast.error('Add at least one choice.');
      return;
    }
    if (!name?.trim()) {
      toast.error('Name is required.');
      return;
    }

    saving = true;
    try {
      const body: Record<string, unknown> = {
        guildID: serverId,
        name: name.trim(),
        description: description.trim(),
        asTemplate: true,
        choices: validChoices.map((c) => ({ label: c.label.trim() })),
        maxChoicesPerUser: Math.min(25, Math.max(1, maxChoicesPerUser)),
        anonymous
      };
      if (endTime) {
        body.endTime = Math.floor(new Date(endTime).getTime() / 1000);
      }
      if (mediaUrls.length > 0) {
        body.mediaUrls = mediaUrls.slice(0, 4);
      }

      const r = await fetch('/api/poll-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const result = await r.json();

      if (!r.ok) {
        toast.error(result?.error || 'Failed to create poll');
        return;
      }

      const poll = result?.data ?? result;
      const id = poll?.snowflakeID ?? poll?.id;

      await pollStore.invalidatePoll(id);
      goto(`${basePath}/${id}`);
    } catch (e) {
      console.error('Create error:', e);
      toast.fail(e, 'Failed to create poll');
    } finally {
      saving = false;
    }
  }
</script>

<svelte:head>
  <title>Create Poll - {(data.server as any)?.object_name}</title>
</svelte:head>

<Page>
  <PageBody width="narrow">
    <PageSection title="Details">
      <div class="space-y-2">
        <Label for="name">Name *</Label>
        <Input id="name" bind:value={name} placeholder="Poll title" />
      </div>
      <div class="space-y-2">
        <Label for="desc">Description</Label>
        <Textarea id="desc" bind:value={description} mentionAutocomplete={{ serverId: data.serverId }} placeholder="Optional description" rows={3} />
        <MentionResolutionHint content={description} serverId={data.serverId} />
      </div>
      <div class="space-y-2">
        <Label>Media (up to 4 images)</Label>
        {#if mediaUrls.length > 0}
          <div class="flex flex-wrap gap-2">
            {#each mediaUrls as url}
              <img src={url} alt="Poll media" class="max-h-[120px] rounded-lg object-contain border" />
            {/each}
          </div>
          <Button type="button" variant="outline" size="sm" onclick={() => (mediaUrls = [])} disabled={saving}>
            Clear media
          </Button>
        {/if}
        <ImageUploadZone
          endpoint="pollMedia"
          label={mediaUrls.length > 0 ? 'Drop to add or replace (up to 4)' : 'Drop images here or click to choose'}
          hint="Optional. PNG, JPG, or WebP up to 4 MB each."
          onComplete={(files) => {
            mediaUrls = files.map((f) => f.ufsUrl).slice(0, 4);
          }}
        />
      </div>
    </PageSection>

    <PageSection title="Choices">
      <div class="space-y-3">
        {#each choices as choice, idx}
          <div class="flex items-center gap-2">
            <div class="flex flex-col gap-0.5">
              <Button variant="ghost" size="icon" class="h-6 w-6" onclick={() => moveChoice(idx, -1)} disabled={idx === 0}>
                ↑
              </Button>
              <Button
                variant="ghost"
                size="icon"
                class="h-6 w-6"
                onclick={() => moveChoice(idx, 1)}
                disabled={idx === choices.length - 1}
              >
                ↓
              </Button>
            </div>
            <Input
              value={choice.label}
              oninput={(e) => {
                const next = [...choices];
                next[idx] = { ...next[idx], label: e.currentTarget.value };
                choices = next;
              }}
              placeholder="Choice {idx + 1}"
              class="flex-1"
            />
            <Button variant="ghost" size="icon" onclick={() => removeChoice(idx)} disabled={choices.length <= 1}>
              <Trash2 class="h-4 w-4" />
            </Button>
          </div>
        {/each}
        {#if choices.length < 25}
          <Button variant="outline" size="sm" onclick={addChoice}><Plus class="h-4 w-4 mr-2" />Add choice</Button>
        {/if}
      </div>
    </PageSection>

    <PageSection title="Settings">
      <div class="space-y-2">
        <Label for="maxChoices">Max choices per user (1-25)</Label>
        <Input
          id="maxChoices"
          type="number"
          min={1}
          max={25}
          bind:value={maxChoicesPerUser}
          class="w-24"
        />
      </div>
      <div class="flex items-center gap-2">
        <Switch id="anonymous" checked={anonymous} onCheckedChange={(v) => (anonymous = v)} />
        <Label for="anonymous">Anonymous (hide voter identities)</Label>
      </div>
      <div class="space-y-2">
        <Label for="endTime">End time (optional)</Label>
        <DateTimePicker
          id="endTime"
          bind:value={endTime}
          disabled={saving}
          placeholder="Select when the poll closes"
        />
      </div>
    </PageSection>
  </PageBody>

  <PageFooter>
    <Button variant="outline" onclick={() => goto(`${basePath}/list`)}>Cancel</Button>
    <Button onclick={handleCreate} disabled={saving}>
      {#if saving}<LoadingSpinner size="small" />{/if}
      {saving ? 'Creating...' : 'Create Poll'}
    </Button>
  </PageFooter>
</Page>
