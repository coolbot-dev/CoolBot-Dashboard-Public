<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Callout, Page, PageBody, PageFooter, PageSection, PageState, PageToolbar } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import DiscordEntityPicker, { type DiscordEntityOption } from '$lib/components/ui/DiscordEntityPicker.svelte';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Switch } from '$lib/components/ui/switch';
  import MessageEditor from '$lib/workflow/components/MessageEditor.svelte';
  import { ticketCategoriesStore } from '$lib/stores/ticketCategoriesStore';
  import {
    createEmptyMessageTemplate,
    normalizeMessageTemplate,
    serializeMessageTemplate,
    type MessageTemplate
  } from '$lib/message-template';
  import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Save, Send, Trash2 } from 'lucide-svelte';

  type FieldErrors = {
    name?: string;
    discordCategoryId?: string;
  };

  let { data = {} }: { data?: { server?: any; serverId?: string } } = $props();

  const serverId = $derived($page.params.server ?? data?.serverId ?? '');
  const categoryId = $derived($page.params.id ?? '');
  const isNew = $derived(categoryId === 'new');
  const returnToHref = $derived.by(() => {
    const r = ($page.url.searchParams.get('returnTo') ?? '').trim();
    if (!r.startsWith('/u/') || r.includes('//') || /https?:/i.test(r)) return '';
    return r;
  });
  /** From lifecycle application tracks: panel button off → hide panel message + publishing (not applicable). */
  const lifecyclePanelDisabled = $derived($page.url.searchParams.get('lifecyclePanel') === '0');

  let loading = $state(true);
  let saving = $state(false);
  let sendingPanel = $state(false);
  let deleting = $state(false);
  let error = $state<string | null>(null);
  let fieldErrors = $state<FieldErrors>({});
  let saveStatus = $state<'saving' | 'saved' | 'no-changes' | 'not-saved' | null>(null);
  let formSnapshot = $state<string | null>(null);

  let name = $state('');
  let slug = $state('');
  let discordCategoryId = $state('');
  let managerRoleId = $state('');
  let transcriptChannelId = $state('');
  let openMessageTemplate = $state<MessageTemplate>(createEmptyMessageTemplate());
  let firstResponseTemplate = $state<MessageTemplate>(createEmptyMessageTemplate());
  let panelMessageTemplate = $state<MessageTemplate>(createEmptyMessageTemplate());
  let buttonLabel = $state('Create ticket');
  let buttonEmoji = $state('');
  let appendHandlerToName = $state(true);
  let postButtonChannelId = $state('');
  let panelChannelId = $state('');
  let panelMessageId = $state('');
  let libraryItems = $state<any[]>([]);

  let channels = $state<Array<{ id: string; name: string; type?: number }>>([]);
  let categories = $state<Array<{ id: string; name: string }>>([]);
  let roles = $state<Array<{ id: string; name: string; color?: string | number | null }>>([]);

  const textChannelsForPost = $derived(channels.filter((channel) => channel.type !== 4));
  const categoryOptions = $derived<DiscordEntityOption[]>(
    categories.map((category) => ({
      id: category.id,
      label: category.name,
      kind: 'category'
    }))
  );
  const managerRoleOptions = $derived<DiscordEntityOption[]>(
    roles.map((role) => ({
      id: role.id,
      label: role.name,
      color: role.color ?? null,
      kind: 'role'
    }))
  );
  const textChannelOptions = $derived<DiscordEntityOption[]>(
    textChannelsForPost.map((channel) => ({
      id: channel.id,
      label: channel.name,
      subtitle: `#${channel.name}`,
      kind: 'channel'
    }))
  );
  const panelChannelName = $derived(panelChannelId ? channelName(panelChannelId) : null);
  const panelActionLabel = $derived.by(() => {
    if (!panelMessageId) return 'Create panel';
    if (postButtonChannelId && postButtonChannelId !== panelChannelId) return 'Move panel';
    return 'Update panel';
  });
  const panelStatusCopy = $derived.by(() => {
    if (!panelMessageId) return 'No panel has been posted yet.';
    const channel = panelChannelName ? `#${panelChannelName}` : 'the tracked channel';
    return `Panel is currently live in ${channel}.`;
  });

  function buildFormSnapshot(): string {
    return JSON.stringify({
      name: name.trim(),
      slug: (slug || '').trim(),
      discordCategoryId,
      managerRoleId,
      transcriptChannelId,
      openMessageTemplate: serializeMessageTemplate(openMessageTemplate),
      firstResponseTemplate: serializeMessageTemplate(firstResponseTemplate),
      panelMessageTemplate: serializeMessageTemplate(panelMessageTemplate),
      buttonLabel,
      buttonEmoji,
      appendHandlerToName
    });
  }

  const hasChanges = $derived(
    formSnapshot !== null && buildFormSnapshot() !== formSnapshot
  );

  $effect(() => {
    if (saving || saveStatus === 'saving') return;
    if (formSnapshot === null) return;
    if (hasChanges && saveStatus !== 'not-saved') {
      saveStatus = 'not-saved';
    }
  });

  function applyGuildData(serverOrData: any) {
    if (!serverOrData) return;
    const rawChannels: any[] =
      Array.isArray(serverOrData.channels) ? serverOrData.channels
      : Array.isArray(serverOrData.textChannels) ? serverOrData.textChannels
      : [];
    const rawCategories: any[] =
      Array.isArray(serverOrData.categoryChannels) ? serverOrData.categoryChannels
      : rawChannels.filter((channel: any) => (channel.type ?? channel.channel_type) === 4);
    const rawRoles: any[] = Array.isArray(serverOrData.roles) ? serverOrData.roles : [];

    const mapChannel = (channel: any) => ({
      id: String(channel.id ?? channel.object_id ?? ''),
      name: String(channel.name ?? channel.object_name ?? ''),
      type: channel.type ?? channel.channel_type
    });

    channels = rawChannels.map(mapChannel).filter((channel) => channel.id && channel.name);
    categories = rawCategories
      .map((channel: any) => ({
        id: String(channel.id ?? channel.object_id ?? ''),
        name: String(channel.name ?? channel.object_name ?? '')
      }))
      .filter((channel) => channel.id && channel.name);
    roles = rawRoles
      .map((role: any) => ({
        id: String(role.id ?? role.object_id ?? ''),
        name: String(role.name ?? role.object_name ?? ''),
        color: role.color ?? role.object_color ?? role.colorRaw ?? null
      }))
      .filter((role) => role.id && role.name);
  }

  function applyCategory(category: any) {
    name = category?.name ?? '';
    slug = category?.slug ?? '';
    discordCategoryId = category?.discordCategoryId ?? '';
    managerRoleId = category?.managerRoleId ?? '';
    transcriptChannelId = category?.transcriptChannelId ?? '';
    openMessageTemplate = normalizeMessageTemplate(category?.openMessageTemplate ?? category?.openMessage ?? '');
    firstResponseTemplate = normalizeMessageTemplate(category?.firstResponseTemplate ?? category?.firstResponseMessage ?? '');
    panelMessageTemplate = normalizeMessageTemplate(category?.panelMessageTemplate ?? category?.creationMessage ?? '');
    buttonLabel = category?.buttonLabel ?? 'Create ticket';
    buttonEmoji = category?.buttonEmoji ?? '';
    appendHandlerToName = category?.appendHandlerToName !== false;
    panelChannelId = category?.creationMessageChannelId ?? '';
    panelMessageId = category?.creationMessageId ?? '';
    postButtonChannelId = category?.creationMessageChannelId ?? postButtonChannelId ?? '';
  }

  function normalizeSlug(source: string): string {
    return source
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9_-]/g, '') || 'ticket';
  }

  function channelName(channelId: string): string {
    return channels.find((channel) => channel.id === channelId)?.name ?? channelId;
  }

  function roleName(roleId: string): string {
    return roles.find((role) => role.id === roleId)?.name ?? roleId;
  }

  function validate(): boolean {
    const nextErrors: FieldErrors = {};

    if (!name.trim()) {
      nextErrors.name = 'Name is required.';
    }
    if (!discordCategoryId) {
      nextErrors.discordCategoryId = 'Select the Discord category where ticket channels should be created.';
    }

    fieldErrors = nextErrors;
    return Object.keys(nextErrors).length === 0;
  }

  async function loadGuildDataIfNeeded() {
    if (channels.length > 0 || roles.length > 0) {
      return;
    }

    const response = await fetch('/api/guild-full', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serverId })
    });
    if (!response.ok) {
      throw new Error('Failed to load server channels and roles.');
    }

    const payload = await response.json();
    applyGuildData(payload.data ?? payload);
  }

  async function loadLibraryItems() {
    if (!serverId) return;
    try {
      const response = await fetch(`/api/embeds?path=/embeds/byguild/${serverId}`);
      if (!response.ok) {
        return;
      }
      const result = await response.json();
      libraryItems = (result?.items || []).map((item: any) => ({
        ...item,
        content: item.content ?? item.messageContent ?? ''
      }));
    } catch {
      libraryItems = [];
    }
  }

  onMount(async () => {
    try {
      if (data?.server) {
        applyGuildData(data.server);
      }
      if (serverId) {
        await loadGuildDataIfNeeded();
      }

      if (isNew) {
        openMessageTemplate = normalizeMessageTemplate({
          content: 'Thank you for your ticket, please describe your request below.'
        });
        firstResponseTemplate = normalizeMessageTemplate({
          content: 'Thank you for your ticket, {{staff.mention}} will be with you soon.'
        });
        panelMessageTemplate = normalizeMessageTemplate({
          content: 'Click the button below to create a ticket.'
        });
        await loadLibraryItems();
        formSnapshot = buildFormSnapshot();
        saveStatus = 'no-changes';
        loading = false;
        return;
      }

      if (!serverId || !categoryId) {
        throw new Error('Missing server or category.');
      }

      const category = await ticketCategoriesStore.getCategory(serverId, categoryId);
      applyCategory(category?.data ?? category);
      await loadLibraryItems();
      formSnapshot = buildFormSnapshot();
      saveStatus = 'no-changes';
      loading = false;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to load ticket category.';
      loading = false;
    }
  });

  async function save() {
    if (!serverId) return;

    error = null;

    if (!validate()) {
      toast.error('Please complete the required ticket category fields before saving.');
      return;
    }

    saving = true;
    saveStatus = 'saving';
    try {
      const body: Record<string, unknown> = {
        name: name.trim(),
        slug: normalizeSlug(slug || name),
        discordCategoryId,
        managerRoleId: managerRoleId || undefined,
        transcriptChannelId: transcriptChannelId || undefined,
        openMessageTemplate: serializeMessageTemplate(openMessageTemplate),
        firstResponseTemplate: serializeMessageTemplate(firstResponseTemplate),
        panelMessageTemplate: serializeMessageTemplate(panelMessageTemplate),
        buttonLabel: buttonLabel || undefined,
        buttonEmoji: buttonEmoji || undefined,
        appendHandlerToName
      };

      if (isNew) {
        const created = await ticketCategoriesStore.createCategory(serverId, body);
        const nextCategory = created?.data ?? created;
        const nextId = String(nextCategory?.snowflakeID ?? nextCategory?.id ?? '');
        if (!nextId) {
          throw new Error('Category was created but no category id was returned.');
        }
        const rt = $page.url.searchParams.get('returnTo');
        goto(
          `/u/${serverId}/tickets/categories/${nextId}/edit${rt ? `?returnTo=${encodeURIComponent(rt)}` : ''}`
        );
        return;
      }

      const updated = await ticketCategoriesStore.updateCategory(serverId, categoryId, body);
      applyCategory(updated?.data ?? updated);
      formSnapshot = buildFormSnapshot();
      saveStatus = 'saved';
    } catch (err) {
      toast.fail(err, 'Failed to save ticket category.');
      saveStatus = 'not-saved';
    } finally {
      saving = false;
    }
  }

  async function syncPanel() {
    if (!serverId || isNew) return;

    error = null;

    if (!postButtonChannelId) {
      toast.error('Select the text channel where the panel should be posted.');
      return;
    }

    sendingPanel = true;
    try {
      const response = await ticketCategoriesStore.sendPanel(serverId, categoryId, postButtonChannelId);
      const payload = response?.data ?? response;
      panelChannelId = String(payload?.channelId ?? postButtonChannelId);
      panelMessageId = String(payload?.messageId ?? panelMessageId ?? '');
      const channel = `#${channelName(panelChannelId)}`;
      switch (payload?.mode) {
        case 'updated':
          saveStatus = 'saved';
          break;
        case 'replaced':
          saveStatus = 'saved';
          break;
        default:
          saveStatus = 'saved';
          break;
      }
    } catch (err) {
      toast.fail(err, 'Failed to sync the panel.');
    } finally {
      sendingPanel = false;
    }
  }

  async function deleteCategory() {
    if (!serverId || isNew || !categoryId) return;

    error = null;

    // TODO(ConfirmDialog)
    const confirmed = window.confirm(
      'Delete this ticket category? Tickets that still reference it will block deletion.'
    );
    if (!confirmed) {
      return;
    }

    deleting = true;
    try {
      await ticketCategoriesStore.deleteCategory(serverId, categoryId);
      goto(`/u/${serverId}/tickets/categories`);
    } catch (err) {
      toast.fail(err, 'Failed to delete ticket category.');
    } finally {
      deleting = false;
    }
  }
</script>

<svelte:head>
  <title>{isNew ? 'New' : 'Edit'} Ticket Category</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Button
      variant="ghost"
      size="sm"
      onclick={() => goto(`/u/${serverId}/tickets/categories`)}
    >
      <ArrowLeft class="mr-2 h-4 w-4" />
      Categories
    </Button>
    <span class="text-sm font-medium">{isNew ? 'New ticket category' : name || 'Edit ticket category'}</span>
    {#if returnToHref}
      <a href={returnToHref} class="text-sm font-medium text-primary hover:underline">Return to lifecycle</a>
    {/if}
  </PageToolbar>

  {#if loading}
    <PageBody width="full" flush>
      <PageState variant="loading" skeleton="form" />
    </PageBody>
  {:else if error}
    <PageBody width="full" flush>
      <PageState variant="error" title="Failed to load ticket category" message={error} />
    </PageBody>
  {:else}
    <PageBody width="full" class="max-w-5xl">
      <PageSection title="General">
        <div class="max-w-xl space-y-4">
          <div class="space-y-1.5">
            <Label for="name">Name (required)</Label>
            <Input id="name" bind:value={name} placeholder="Support" />
            {#if fieldErrors.name}
              <p class="text-sm text-danger">{fieldErrors.name}</p>
            {/if}
          </div>

          <div class="space-y-1.5">
            <Label for="slug">Slug</Label>
            <Input id="slug" bind:value={slug} placeholder="support" class="font-mono text-[0.8125rem]" />
            <p class="text-xs text-muted-foreground">Used in the ticket channel name, for example support-12.</p>
          </div>

          <div class="space-y-1.5">
            <Label for="discord-category">Discord category (required)</Label>
            <DiscordEntityPicker
              id="discord-category"
              kind="category"
              options={categoryOptions}
              bind:value={discordCategoryId}
              placeholder="Select category"
              emptyLabel="No categories available"
              searchPlaceholder="Search categories..."
            />
            {#if fieldErrors.discordCategoryId}
              <p class="text-sm text-danger">{fieldErrors.discordCategoryId}</p>
            {:else if discordCategoryId}
              <p class="text-xs text-muted-foreground">Tickets will be created under {categories.find((category) => category.id === discordCategoryId)?.name ?? discordCategoryId}.</p>
            {/if}
          </div>

          <div class="flex items-center gap-3 rounded-lg border border-border p-4">
            <Switch id="append-handler" bind:checked={appendHandlerToName} />
            <div>
              <Label for="append-handler">Append handler to channel name</Label>
              <p class="text-xs text-muted-foreground">Adds the assigned handler name to the ticket channel after staff take it.</p>
            </div>
          </div>
        </div>
      </PageSection>

      <PageSection title="Staff and transcripts">
        <div class="max-w-xl space-y-4">
          <div class="space-y-1.5">
            <Label for="manager-role">Manager role override (optional)</Label>
            <DiscordEntityPicker
              id="manager-role"
              kind="role"
              options={managerRoleOptions}
              bind:value={managerRoleId}
              placeholder="Select role"
              emptyLabel="No roles available"
              searchPlaceholder="Search roles..."
            />
            {#if managerRoleId}
              <p class="text-xs text-muted-foreground">{roleName(managerRoleId)} will manage tickets for this category instead of the global tickets manager role.</p>
            {:else}
              <p class="text-xs text-muted-foreground">Leave this blank to use the global tickets feature manager role.</p>
            {/if}
          </div>

          <div class="space-y-1.5">
            <Label for="transcript-channel">Transcript channel override (optional)</Label>
            <DiscordEntityPicker
              id="transcript-channel"
              kind="channel"
              options={textChannelOptions}
              bind:value={transcriptChannelId}
              placeholder="Select channel"
              emptyLabel="No channels available"
              searchPlaceholder="Search channels..."
            />
            {#if transcriptChannelId}
              <p class="text-xs text-muted-foreground">Transcripts for this category will upload to #{channelName(transcriptChannelId)} instead of the global tickets transcript channel.</p>
            {:else}
              <p class="text-xs text-muted-foreground">Leave this blank to use the global tickets feature transcript channel.</p>
            {/if}
          </div>
        </div>
      </PageSection>

      <PageSection title="Messages">
        <div class="space-y-2">
          <Label>Open message</Label>
          <p class="text-xs text-muted-foreground">Available requester placeholders: <code class="font-mono text-[0.8125rem]">{'{{requester.name}}'}</code>, <code class="font-mono text-[0.8125rem]">{'{{requester.mention}}'}</code>, <code class="font-mono text-[0.8125rem]">{'{{requester.id}}'}</code></p>
          <MessageEditor
            bind:message={openMessageTemplate}
            serverId={serverId}
            showLibraryInsert={true}
            {libraryItems}
            onInsertLibrary={(item) => (openMessageTemplate = normalizeMessageTemplate(item))}
          />
        </div>

        <div class="space-y-2">
          <Label>First response message</Label>
          <p class="text-xs text-muted-foreground">Use <code class="font-mono text-[0.8125rem]">{'{{staff.mention}}'}</code> to ping the configured manager role.</p>
          <MessageEditor
            bind:message={firstResponseTemplate}
            serverId={serverId}
            showLibraryInsert={true}
            {libraryItems}
            onInsertLibrary={(item) => (firstResponseTemplate = normalizeMessageTemplate(item))}
          />
        </div>

        {#if lifecyclePanelDisabled}
          <Callout variant="info">
            <span class="font-medium">Panel disabled</span> for this track in Lifecycle → Config (panel button off).
            Panel message, button label, and publishing are hidden here. Enable <span class="font-medium">Panel button</span> on the track, save, then open this editor again (or remove
            <code class="rounded bg-muted px-1 font-mono text-[0.8125rem]">lifecyclePanel=0</code> from the URL) to configure the panel.
          </Callout>
        {:else}
          <div class="space-y-2">
            <Label>Panel message</Label>
            <p class="text-xs text-muted-foreground">This shared message renders first, then the system create-ticket button is appended below it.</p>
            <MessageEditor
              bind:message={panelMessageTemplate}
              serverId={serverId}
              showLibraryInsert={true}
              {libraryItems}
              onInsertLibrary={(item) => (panelMessageTemplate = normalizeMessageTemplate(item))}
            />
          </div>

          <div class="grid gap-4 md:grid-cols-2">
            <div class="space-y-1.5">
              <Label for="button-label">Button label</Label>
              <Input id="button-label" bind:value={buttonLabel} placeholder="Create ticket" />
            </div>
            <div class="space-y-1.5">
              <Label for="button-emoji">Button emoji</Label>
              <Input id="button-emoji" bind:value={buttonEmoji} placeholder="Optional unicode emoji" />
            </div>
          </div>
        {/if}
      </PageSection>

      {#if !lifecyclePanelDisabled}
        <PageSection title="Panel publishing">
          {#if isNew}
            <p class="text-sm text-muted-foreground">
              Save this category first, then come back here to sync the panel message.
            </p>
          {:else}
            <div class="rounded-lg border border-border p-4">
              <div class="flex flex-wrap items-center gap-2">
                <Badge variant={panelMessageId ? 'success' : 'muted'}>
                  {panelMessageId ? 'Panel live' : 'Not posted'}
                </Badge>
                {#if panelChannelName}
                  <Badge variant="outline">#{panelChannelName}</Badge>
                {/if}
              </div>
              <p class="mt-3 text-sm">{panelStatusCopy}</p>
              {#if panelMessageId}
                <p class="mt-1 font-mono text-[0.8125rem] text-muted-foreground">Tracked message id: {panelMessageId}</p>
              {/if}
            </div>

            <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
              <div class="space-y-1.5">
                <Label for="panel-channel">Post panel to channel</Label>
                <DiscordEntityPicker
                  id="panel-channel"
                  kind="channel"
                  options={textChannelOptions}
                  bind:value={postButtonChannelId}
                  placeholder="Select channel"
                  emptyLabel="No channels available"
                  searchPlaceholder="Search channels..."
                />
                <p class="text-xs text-muted-foreground">Syncing will update the existing tracked panel or move it to the selected channel.</p>
              </div>

              <Button variant="outline" onclick={syncPanel} disabled={sendingPanel || !postButtonChannelId}>
                <Send class="mr-2 h-4 w-4" />
                {panelActionLabel}
              </Button>
            </div>
          {/if}
        </PageSection>
      {/if}

      {#if !isNew}
        <PageSection title="Danger zone">
          <p class="text-sm text-muted-foreground">
            Deleting a category removes its configuration. Any tickets that still reference this category will block deletion.
          </p>
          <Button variant="destructive" onclick={deleteCategory} disabled={deleting}>
            <Trash2 class="mr-2 h-4 w-4" />
            Delete category
          </Button>
        </PageSection>
      {/if}
    </PageBody>

    <PageFooter>
      {#if saveStatus !== null}
        <div class="mr-auto flex items-center gap-2 text-sm text-muted-foreground">
          {#if saveStatus === 'saving'}
            <Loader2 class="h-4 w-4 animate-spin" />
            <span>Saving...</span>
          {:else if saveStatus === 'saved'}
            <CheckCircle2 class="h-4 w-4 text-success" />
            <span>Saved</span>
          {:else if saveStatus === 'no-changes'}
            <CheckCircle2 class="h-4 w-4 text-success" />
            <span>No changes made</span>
          {:else if saveStatus === 'not-saved'}
            <AlertCircle class="h-4 w-4 text-warning" />
            <span>Unsaved changes</span>
          {/if}
        </div>
      {/if}
      <Button onclick={save} disabled={saving} class="min-w-[120px]">
        <Save class="mr-2 h-4 w-4" />
        {isNew ? 'Create category' : 'Save'}
      </Button>
    </PageFooter>
  {/if}
</Page>