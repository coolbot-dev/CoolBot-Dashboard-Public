<script lang="ts">
  import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Badge } from '$lib/components/ui/badge';
  import { Collapsible } from 'bits-ui';
  import { ChevronDown, History } from 'lucide-svelte';
  import { cn } from '$lib/utils';
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import { formatFieldChange } from '$lib/utils/rosterChangelogFormatter';
  import { getRosterChangelog } from '$lib/client/rosterRealtime';

  interface Props {
    rosterId: string;
    serverId?: string;
  }

  let { rosterId, serverId }: Props = $props();

  let loading = $state(true);
  let changelog = $state<any[]>([]);
  let error = $state('');
  let expanded = $state(false);
  /** Editor ID -> { avatar_url, user_name, object_name } from bulk-members API */
  let userProfiles = $state<Record<string, { avatar_url?: string; user_name?: string; object_name?: string }>>({});

  async function fetchBulkMembers(editorIds: string[]) {
    if (!serverId || editorIds.length === 0) return;
    const unique = [...new Set(editorIds)].filter(Boolean);
    if (unique.length === 0) return;
    try {
      const res = await fetch('/api/bulk-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId, memberIds: unique })
      });
      if (!res.ok) return;
      const result = await res.json();
      if (result.success && result.data && typeof result.data === 'object') {
        userProfiles = { ...userProfiles, ...result.data };
      }
    } catch (e) {
      console.error('Error fetching bulk members for edit history:', e);
    }
  }

  async function fetchChangelog() {
    if (!rosterId || rosterId === '') {
      loading = false;
      return;
    }

    loading = true;
    error = '';
    userProfiles = {};

    try {
      changelog = await getRosterChangelog(rosterId, serverId);
      const editorIds = changelog
        .map((e: any) => e.editorId ?? e.editor?.object_id ?? e.editor?.id)
        .filter(Boolean);
      await fetchBulkMembers(editorIds);
    } catch (e) {
      console.error('Error fetching changelog:', e);
      error = 'Failed to load changelog';
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    if (rosterId && rosterId !== '') {
      fetchChangelog();
    }
  });

  function getEditorDisplay(entry: any): { name: string; avatarUrl?: string; initial: string } {
    const id = entry.editorId ?? entry.editor?.object_id ?? entry.editor?.id;
    const profile = id ? userProfiles[id] : null;
    const editor = entry.editor;
    const name = profile?.object_name || profile?.user_name || editor?.object_name || editor?.user_name || 'Unknown User';
    const avatarUrl = profile?.avatar_url ?? editor?.avatar_url;
    const initial = (name !== 'Unknown User' ? name[0] : '?').toUpperCase();
    return { name, avatarUrl, initial };
  }

  function formatRelativeTime(timestamp: number): string {
    const now = Date.now();
    const diff = now - timestamp;
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days} day${days > 1 ? 's' : ''} ago`;
    if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    if (minutes > 0) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
    return 'Just now';
  }

  function getFieldLabel(field: string): string {
    const labels: Record<string, string> = {
      name: 'Name',
      description: 'Description',
      location: 'Location',
      startTime: 'Start Time',
      readyTimeOffset: 'Ready Time',
      roles: 'Roles',
      tags: 'Tags',
      vcGroups: 'VC Groups',
      recurrence: 'Recurrence'
    };
    return labels[field] || field;
  }
</script>

<Card class="mb-6">
  <Collapsible.Root bind:open={expanded}>
    <Collapsible.Trigger
      class="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-accent"
    >
      <div class="flex items-center gap-2">
        <History class="h-4 w-4 text-primary" />
        <CardTitle class="mb-0 text-base">Edit History</CardTitle>
      </div>
      <ChevronDown
        class={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')}
      />
    </Collapsible.Trigger>

    <Collapsible.Content>
      <CardContent class="pt-0 pb-4">
        {#if loading}
          <div class="flex flex-col items-center justify-center gap-2 py-8">
            <LoadingSpinner size="small" />
            <p class="text-sm text-muted-foreground">Loading changelog...</p>
          </div>
        {:else if error}
          <div class="flex flex-col items-center justify-center gap-2 py-8">
            <p class="text-sm text-destructive">{error}</p>
          </div>
        {:else if changelog.length === 0}
          <div class="flex flex-col items-center justify-center gap-2 py-8">
            <p class="text-sm text-muted-foreground">No edit history available</p>
          </div>
        {:else}
          <div class="space-y-4 pt-2">
            {#each changelog as entry}
              {@const visibleChanges = (entry.changes || entry.changedFields || []).map((change: any) => {
                if (typeof change === 'string') {
                  return { type: 'string', field: change, visible: true };
                }
                const formatted = formatFieldChange(change.fieldName, change.oldValue, change.newValue);
                return { type: 'object', change, formatted, visible: formatted.hasChanges };
              }).filter((c: any) => c.visible)}
              {@const editorDisplay = getEditorDisplay(entry)}
              <div class="rounded-lg border-l-4 border-l-primary bg-muted/50 p-4">
                <div class="mb-3 flex items-center gap-3">
                  <Avatar class="h-8 w-8">
                    {#if editorDisplay.avatarUrl}
                      <AvatarImage src={editorDisplay.avatarUrl} alt="" />
                    {/if}
                    <AvatarFallback class="bg-primary text-primary-foreground">
                      {editorDisplay.initial}
                    </AvatarFallback>
                  </Avatar>
                  <div class="flex-1">
                    <div class="text-xs font-semibold text-foreground">
                      {editorDisplay.name}
                    </div>
                    <div class="text-[10px] text-muted-foreground">
                      {formatRelativeTime(entry.timestamp)}
                    </div>
                  </div>
                </div>
                {#if visibleChanges.length === 0}
                  <div class="text-xs text-muted-foreground italic">
                    No visible changes detected
                  </div>
                {:else}
                  <div class="space-y-2">
                    {#each visibleChanges as item}
                      {#if item.type === 'string'}
                        <!-- Old format: just field names -->
                        <Badge variant="outline" class="text-primary border-primary">
                          {getFieldLabel(item.field)}
                        </Badge>
                      {:else}
                        <div class="rounded-md border border-border bg-background p-3">
                          <div class="mb-2 text-xs font-semibold text-primary">
                            {getFieldLabel(item.change.fieldName)}
                          </div>
                          {#if item.formatted.details && item.formatted.details.length > 0}
                            <div class="space-y-1.5">
                              {#each item.formatted.details as detail}
                                <div class="rounded-md bg-muted/50 px-2.5 py-1.5 text-xs text-foreground">
                                  {detail}
                                </div>
                              {/each}
                            </div>
                          {:else}
                            <div class="text-xs text-muted-foreground italic">
                              {item.formatted.summary}
                            </div>
                          {/if}
                        </div>
                      {/if}
                    {/each}
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        {/if}
      </CardContent>
    </Collapsible.Content>
  </Collapsible.Root>
</Card>

