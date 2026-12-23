<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import type { PageData } from './$types';
  import { Page, PageToolbar, PageBody, PageState } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Button } from '$lib/components/ui/button';
  import { CheckCircle2, AlertCircle, ArrowLeft, Loader2, Save } from 'lucide-svelte';
  import MessageEditor from '$lib/workflow/components/MessageEditor.svelte';
  import {
    createEmptyMessageTemplate,
    normalizeMessageTemplate,
    serializeMessageTemplate,
    type MessageTemplate
  } from '$lib/message-template';

  let { data }: { data: PageData } = $props();

  let messageTemplate = $state<MessageTemplate>(createEmptyMessageTemplate());
  let loadedEmbed: any = $state(null);
  let loadedLastUpdated: number | null = $state(null);
  let loading = $state(false);
  let saving = $state(false);
  let error = $state<string | null>(null);
  let saveStatus: 'saved' | 'not-saved' | 'saving' = $state('saved');
  let lastSaveTime: Date | null = $state(null);
  let isInitialLoad = $state(true);

  const serverId = $derived(data.serverId);
  const embedId = $derived(data.embedId);
  const isCreate = $derived(data.isCreate);
  const basePath = $derived(`/u/${serverId}/components`);

  let saveStatusText = $derived.by(() => {
    if (saveStatus === 'saving') return 'Saving...';
    if (saveStatus === 'saved' && lastSaveTime instanceof Date) {
      return `Saved: ${lastSaveTime.toLocaleTimeString()}`;
    }
    if (saveStatus === 'saved') return 'No changes made';
    return 'Pending changes';
  });

  $effect(() => {
    void messageTemplate;
    if (!isInitialLoad && saveStatus === 'saved') {
      saveStatus = 'not-saved';
    }
  });

  async function loadEmbed() {
    if (isCreate || !embedId) {
      loading = false;
      isInitialLoad = false;
      return;
    }

    loading = true;
    error = null;
    try {
      const response = await fetch(`/api/embeds?path=/embeds/${embedId}`);
      if (!response.ok) {
        throw new Error('Failed to load message template');
      }

      const embed = await response.json();
      loadedEmbed = embed;
      loadedLastUpdated = embed.lastUpdated || null;
      messageTemplate = normalizeMessageTemplate(embed);
      saveStatus = 'saved';
      lastSaveTime = null;
      isInitialLoad = false;
    } catch (err: any) {
      error = err.message || 'Failed to load message template';
    } finally {
      loading = false;
    }
  }

  async function saveEmbed() {
    saving = true;
    saveStatus = 'saving';

    try {
      const serialized = serializeMessageTemplate(messageTemplate);
      const embedData: any = {
        guildID: serverId,
        draft: loadedEmbed?.draft ?? true,
        content: serialized.content,
        embed: serialized.embed,
        linkButtons: serialized.linkButtons
      };

      let response: Response;
      if (isCreate) {
        response = await fetch('/api/embeds', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            path: '/embeds',
            ...embedData
          })
        });
      } else {
        response = await fetch('/api/embeds', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            path: `/embeds/${embedId}`,
            ...embedData,
            snowflakeID: embedId,
            lastUpdated: loadedLastUpdated || Date.now()
          })
        });
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || errorData.message || `Failed to ${isCreate ? 'create' : 'update'} message template`);
      }

      const result = await response.json();
      loadedEmbed = result;
      loadedLastUpdated = result?.lastUpdated || Date.now();
      saveStatus = 'saved';
      lastSaveTime = new Date();
      isInitialLoad = false;
      toast.success(isCreate ? 'Message template created successfully.' : 'Message template updated successfully.');
      setTimeout(() => {
        goto(`${basePath}/list`);
      }, 1200);
    } catch (err: any) {
      saveStatus = 'not-saved';
      toast.fail(err, `Failed to ${isCreate ? 'create' : 'update'} message template`);
    } finally {
      saving = false;
    }
  }

  onMount(() => {
    void loadEmbed();
  });
</script>

<svelte:head>
  <title>{isCreate ? 'Create' : 'Edit'} Message Template - {(data.server as any)?.name || 'Server'}</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Button variant="ghost" size="sm" onclick={() => goto(`${basePath}/list`)}>
      <ArrowLeft class="mr-2 h-4 w-4" />
      Back
    </Button>
    <div class="flex items-center gap-2 text-sm text-muted-foreground">
      {#if saveStatus === 'saving'}
        <Loader2 class="h-4 w-4 animate-spin" />
      {:else if saveStatus === 'saved'}
        <CheckCircle2 class="h-4 w-4 text-success" />
      {:else}
        <AlertCircle class="h-4 w-4 text-warning" />
      {/if}
      <span>{saveStatusText}</span>
    </div>
    {#snippet actions()}
      <Button size="sm" onclick={saveEmbed} disabled={saving || loading}>
        {#if saving}
          <Loader2 class="mr-2 h-4 w-4 animate-spin" />
        {:else}
          <Save class="mr-2 h-4 w-4" />
        {/if}
        {isCreate ? 'Create template' : 'Save changes'}
      </Button>
    {/snippet}
  </PageToolbar>

  <PageBody width="wide">
    {#if loading}
      <PageState variant="loading" skeleton="form" />
    {:else if error}
      <PageState variant="error" title="Could not load template" message={error} onRetry={loadEmbed} />
    {:else}
      <MessageEditor bind:message={messageTemplate} serverId={serverId} />
    {/if}
  </PageBody>
</Page>
