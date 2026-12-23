<script lang="ts">
  import VoiceTimeline from '$lib/VoiceTimeline.svelte';
  import { Page, PageBody, PageState, PageToolbar, Panel } from '$lib/components/page';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { toast } from '$lib/toast/toast.svelte';
  import { ArrowLeft } from 'lucide-svelte';
  import { goto } from '$app/navigation';
  import type { VoiceEvent, Timeline } from '$lib/types.js';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  
  let { timeline, tags, serverId, timelineId, server, permissions, error } = $derived(data);
  let basePath = $derived('s');
  let tagLabel = $state('');
  let tagType = $state('manual');
  let tagNote = $state('');
  let tagBusy = $state(false);
  
  function parseComplexTimestamp(timestamp: string): Date | null {
    try {
      const mainPart = timestamp.split('[')[0];
      const date = new Date(mainPart);
      if (isNaN(date.getTime())) {
        return null;
      }
      return date;
    } catch {
      return null;
    }
  }
  
  // Convert API events to VoiceEvent format
  let apiEvents = $derived(timeline?.events || {});
  let currentEvents = $derived((() => {
    if (!apiEvents || typeof apiEvents !== 'object') return [];
    
    const allEvents: VoiceEvent[] = [];
    let eventId = 0;
    
    const userLatestNames: Record<string, { username: string; avatar: string }> = {};
    
    Object.entries(apiEvents).forEach(([userId, userEvents]) => {
      if (Array.isArray(userEvents)) {
        let latestEvent: any = null;
        let latestTimestamp: Date | null = null;
        
        userEvents.forEach(event => {
          const parsedTimestamp = parseComplexTimestamp(event.timestamp);
          if (parsedTimestamp && (!latestTimestamp || parsedTimestamp > latestTimestamp)) {
            latestTimestamp = parsedTimestamp;
            latestEvent = event;
          }
        });
        
        if (latestEvent) {
          userLatestNames[userId] = {
            username: latestEvent.username,
            avatar: latestEvent.avatar
          };
        }
      }
    });
    
    Object.entries(apiEvents).forEach(([userId, userEvents]) => {
      if (Array.isArray(userEvents)) {
        const userInfo = userLatestNames[userId];
        if (userInfo) {
          userEvents.forEach((event: any) => {
            const parsedTimestamp = parseComplexTimestamp(event.timestamp);
            if (parsedTimestamp) {
              allEvents.push({
                id: eventId++,
                type: event.type,
                username: event.username,
                avatar: event.avatar,
                timestamp: parsedTimestamp,
                channel: 'Voice Channel',
                duration: null,
                userId: userId,
                latestUsername: userInfo.username,
                latestAvatar: userInfo.avatar
              } as VoiceEvent);
            }
          });
        }
      }
    });
    
    return allEvents.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  })());

  async function createTag() {
    if (!tagLabel.trim()) {
      toast.error('Label is required.');
      return;
    }

    tagBusy = true;
    try {
      const response = await fetch(`/api/v2/guilds/${serverId}/timelines/${timelineId}/tags`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: tagLabel.trim(),
          tagType: tagType.trim() || 'manual',
          note: tagNote.trim() || null
        })
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error?.message || 'Failed to create tag');
      }

      tagLabel = '';
      tagType = 'manual';
      tagNote = '';
      await goto(`/u/${serverId}/timeline/${timelineId}`, { invalidateAll: true, replaceState: true, noScroll: true });
    } catch (err) {
      toast.fail(err, 'Failed to create tag');
    } finally {
      tagBusy = false;
    }
  }

  async function deleteTag(tagId: string) {
    tagBusy = true;
    try {
      const response = await fetch(`/api/v2/guilds/${serverId}/timelines/${timelineId}/tags/${tagId}`, {
        method: 'DELETE'
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error?.message || 'Failed to delete tag');
      }
      await goto(`/u/${serverId}/timeline/${timelineId}`, { invalidateAll: true, replaceState: true, noScroll: true });
    } catch (err) {
      toast.fail(err, 'Failed to delete tag');
    } finally {
      tagBusy = false;
    }
  }
</script>

<svelte:head>
  <title>{timeline?.name || 'Timeline'} - Server {serverId}</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Button variant="ghost" size="icon" class="h-8 w-8" onclick={() => goto(`/u/${serverId}/timeline`)} title="Back" aria-label="Back">
      <ArrowLeft class="h-4 w-4" />
    </Button>
    {#if timeline && !error}
      <span class="min-w-0 truncate text-sm font-medium">{timeline.name}</span>
      {#if timeline.readOnly}
        <Badge variant="muted">Read Only</Badge>
      {/if}
      {#if timeline.deleted}
        <Badge variant="danger">Deleted</Badge>
      {/if}
    {/if}
  </PageToolbar>

  {#if error}
    <PageBody>
      <PageState variant="error" title="Error loading timeline" message={error} />
    </PageBody>
  {:else if !timeline}
    <PageBody>
      <PageState variant="empty" title="Timeline not found" />
    </PageBody>
  {:else}
    <PageBody>
      <div class="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]">
        <div class="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
          <VoiceTimeline
            events={currentEvents}
            serverId={serverId}
            timelineId={timelineId}
          />
        </div>

        <div class="space-y-4">
          <Panel title="Timeline Tags">
            <div class="space-y-3">
              <div class="space-y-2">
                <Label for="tag-label">Label</Label>
                <Input id="tag-label" bind:value={tagLabel} placeholder="e.g. Briefing started" />
              </div>
              <div class="space-y-2">
                <Label for="tag-type">Type</Label>
                <Input id="tag-type" bind:value={tagType} placeholder="manual" />
              </div>
              <div class="space-y-2">
                <Label for="tag-note">Note</Label>
                <Input id="tag-note" bind:value={tagNote} placeholder="Optional context" />
              </div>
              <Button size="sm" onclick={createTag} disabled={tagBusy}>Add Tag</Button>
            </div>
          </Panel>

          <Panel title="Saved Tags ({Array.isArray(tags) ? tags.length : 0})">
            <div class="space-y-3">
              {#if !Array.isArray(tags) || tags.length === 0}
                <p class="text-sm text-muted-foreground">No tags saved yet.</p>
              {:else}
                {#each tags as tag}
                  <div class="rounded-md border border-border p-3">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <p class="text-sm font-medium">{tag.label}</p>
                        <p class="text-xs text-muted-foreground tabular-nums">{tag.tagType} • {new Date(tag.createdAt).toLocaleString()}</p>
                        {#if tag.note}
                          <p class="mt-1 text-sm text-muted-foreground">{tag.note}</p>
                        {/if}
                      </div>
                      <Button variant="outline" size="sm" onclick={() => deleteTag(tag.snowflakeID)} disabled={tagBusy}>Delete</Button>
                    </div>
                  </div>
                {/each}
              {/if}
            </div>
          </Panel>
        </div>
      </div>
    </PageBody>
  {/if}
</Page>
