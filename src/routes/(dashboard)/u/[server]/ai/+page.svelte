<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount, onDestroy } from 'svelte';
  import { Page, PageToolbar, PageBody, PageSection, PageState, Panel, Callout } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import { Switch } from '$lib/components/ui/switch';
  import { Separator } from '$lib/components/ui/separator';
  import DiscordMentionText from '$lib/components/DiscordMentionText.svelte';
  import AiDisabledOverlay from '$lib/components/ai/AiDisabledOverlay.svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { toast } from '$lib/toast/toast.svelte';
  import { Bot, Plus, Edit, Trash2, Star, Search, Send, ChevronDown, ChevronRight } from 'lucide-svelte';
  import type { PageData } from './$types';

  type PromptMap = Record<string, string>;

  let { data }: { data: PageData } = $props();

  // Use page.data so UI updates when load re-runs after invalidateAll (data prop can lag)
  const pageData = $derived((page as any).data ?? {});
  const guildId = $derived((pageData as any).guildId ?? (data as any).guildId ?? (data as any).serverId ?? '');

  async function api(path: string, options: RequestInit = {}) {
    const sep = path.includes('?') ? '&' : '?';
    const url = `${path}${sep}guild=${encodeURIComponent(guildId)}`;
    const res = await fetch(url, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers as object) }
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || res.statusText || 'Request failed');
    return json;
  }

  async function refetchState() {
    const res = await fetch(`/api/guilds/ai/state?guild=${encodeURIComponent(guildId)}`);
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.aiConfig !== undefined) {
      displayState.aiConfig = json.aiConfig ?? null;
      displayState.models = Array.isArray(json.models) ? json.models : [];
      displayState.imageModels = Array.isArray(json.imageModels) ? json.imageModels : [];
      displayState.prompts = json.prompts && typeof json.prompts === 'object' ? json.prompts : {};
      displayState.aiScenarios = Array.isArray(json.aiScenarios) ? json.aiScenarios : [];
    }
  }

  function closeDialogs() {
    showAddModelDialog = false;
    showEditModelDialog = false;
    showAddPromptDialog = false;
    showEditPromptDialog = false;
    editingModel = null;
    editingPrompt = null;
    resetAddModelForm();
  }

  async function refreshAndClose() {
    await refetchState();
    closeDialogs();
  }
  
  // Display state: init from pageData, update from refetchState() after each successful mutation
  let displayState = $state({
    aiConfig: null as any,
    models: [] as any[],
    imageModels: [] as any[],
    prompts: {} as Record<string, string>,
    aiScenarios: [] as Array<{ id: string; label: string }>
  });
  // Sync from server load (pageData) when it arrives
  $effect(() => {
    const pd = pageData as any;
    if (pd.aiConfig !== undefined || pd.models || pd.prompts) {
      displayState.aiConfig = pd.aiConfig ?? null;
      displayState.models = Array.isArray(pd.models) ? pd.models : [];
      displayState.imageModels = Array.isArray(pd.imageModels) ? pd.imageModels : [];
      displayState.prompts = pd.prompts && typeof pd.prompts === 'object' ? pd.prompts : {};
      displayState.aiScenarios = Array.isArray(pd.aiScenarios) ? pd.aiScenarios : [];
    }
  });
  
  let aiConfig = $derived(displayState.aiConfig ?? (pageData as any).aiConfig ?? null);
  let openRouterModels = $derived((pageData as any).openRouterModels ?? []);
  let models = $derived(displayState.models.length ? displayState.models : ((pageData as any).models ?? []));
  let imageModels = $derived(displayState.imageModels.length ? displayState.imageModels : ((pageData as any).imageModels ?? []));
  let prompts = $derived((Object.keys(displayState.prompts).length ? displayState.prompts : ((pageData as any).prompts ?? {})) as PromptMap);
  let aiScenarios = $derived(displayState.aiScenarios.length ? displayState.aiScenarios : ((pageData as any).aiScenarios ?? []));
  let scenarioDefaultModel = $derived(aiConfig?.scenarioDefaultModel && typeof aiConfig.scenarioDefaultModel === 'object' ? aiConfig.scenarioDefaultModel : {} as Record<string, string>);
  let embeddingsEnabled = $derived.by(() => (aiConfig ?? (pageData as any).aiConfig)?.embeddingsEnabled === true);
  let byokEnabled = $derived(aiConfig?.byokEnabled === true);
  let aiGloballyDisabled = $derived(!byokEnabled && (aiConfig?.globalAiDisabled === true || (pageData as any).globalAiDisabled === true));
  let openRouterKey = $state('');
  let savingOpenRouterKey = $state(false);
  let openRouterKeyError = $state('');

  async function updateOpenRouterKey(remove = false) {
    if (savingOpenRouterKey) return;
    savingOpenRouterKey = true;
    openRouterKeyError = '';
    try {
      const status = await api('/api/guilds/ai/openrouter-key', {
        method: remove ? 'DELETE' : 'PUT',
        body: remove ? undefined : JSON.stringify({ apiKey: openRouterKey.trim() })
      });
      openRouterKey = '';
      if (displayState.aiConfig) {
        displayState.aiConfig = { ...displayState.aiConfig, byokEnabled: status.byokEnabled };
      }
      await invalidateAll();
      toast.success(remove ? 'OpenRouter key removed' : 'OpenRouter key saved');
    } catch (error) {
      openRouterKeyError = error instanceof Error ? error.message : 'Could not update the OpenRouter key.';
    } finally {
      savingOpenRouterKey = false;
    }
  }
  let aiDisabledReason = $derived(aiConfig?.disabledReason || (pageData as any).disabledReason || 'Cool Bot is no longer being actively developed or maintained. AI features have been disabled globally to reduce ongoing costs.');

  let backfillLoading = $state(false);
  // RAG test chat (full chat window for debugging)
  let ragChatMessages = $state<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
  let ragChatInput = $state('');
  let ragChatLoading = $state(false);
  let ragChatError = $state('');
  let lastRagContext = $state<string[]>([]);
  let ragDebugOpen = $state(false);
  
  // Dialog states
  let showAddModelDialog = $state(false);
  let showEditModelDialog = $state(false);
  let showAddPromptDialog = $state(false);
  let showEditPromptDialog = $state(false);
  let editingModel = $state<any>(null);
  let editingPrompt = $state<{ key: string; value: string } | null>(null);

  // Add model form state
  let selectedOpenRouterModel = $state<string>('');
  let customModelId = $state('');
  let customDisplayName = $state('');
  let customOpenRouterId = $state('');
  let customMaxTokens = $state('4096');
  let customEnabled = $state(true);

  // Edit model form state (bound so we can clamp to contextLength)
  let editMaxTokens = $state('4096');
  let editDisplayName = $state('');
  let editEnabled = $state(true);
  // Edit prompt form state
  let editPromptValue = $state('');
  // Add prompt form state
  let newPromptKey = $state('');
  let newPromptValue = $state('');
  // Loading states for API calls
  let submittingModel = $state(false);
  let submittingPrompt = $state(false);
  let submittingBackfill = $state(false);

  // Searchable model selector state
  let modelSearchQuery = $state<string>('');
  let showModelDropdown = $state<boolean>(false);

  // Max context length for the selected model in Add dialog (cap input to model's actual limit)
  let addModelMaxContext = $derived.by(() => {
    if (!selectedOpenRouterModel) return 128000;
    const m = openRouterModels.find((x: any) => x.id === selectedOpenRouterModel);
    return m?.contextLength > 0 ? m.contextLength : 128000;
  });

  // Filtered models for searchable dropdown (use $derived.by so the value is the array, not the function)
  let filteredOpenRouterModels = $derived.by(() => {
    const searchTerm = modelSearchQuery.toLowerCase();
    if (!searchTerm) return openRouterModels.slice(0, 50); // Show first 50 by default
    return openRouterModels.filter((model: any) =>
      model.name?.toLowerCase().includes(searchTerm) ||
      model.id?.toLowerCase().includes(searchTerm)
    ).slice(0, 50);
  });

  // Auto-show dropdown when there are models and user focuses input
  let inputFocused = $state(false);

  async function sendRagMessage() {
    const guild = guildId;
    const text = ragChatInput?.trim();
    if (!guild || !text || ragChatLoading || aiGloballyDisabled) return;
    ragChatError = '';
    const userMsg = { role: 'user' as const, content: text };
    ragChatMessages = [...ragChatMessages, userMsg];
    ragChatInput = '';
    ragChatLoading = true;
    try {
      const res = await fetch('/api/ai-embeddings/rag-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guildId: guild,
          messages: [...ragChatMessages]
        })
      });
      const json = await res.json();
      if (!res.ok) {
        ragChatError = json.error || json.message || 'Request failed';
        ragChatMessages = ragChatMessages.slice(0, -1);
        return;
      }
      const reply = json.message ?? '';
      lastRagContext = Array.isArray(json.ragContext) ? json.ragContext : [];
      ragChatMessages = [...ragChatMessages, { role: 'assistant', content: reply }];
    } catch (e) {
      ragChatError = e instanceof Error ? e.message : 'Request failed';
      ragChatMessages = ragChatMessages.slice(0, -1);
    } finally {
      ragChatLoading = false;
    }
  }

  onMount(() => {
    if (typeof document !== 'undefined') {
      document.body.classList.add('ai-compact');
    }
  });
  
  onDestroy(() => {
    if (typeof document !== 'undefined') {
      document.body.classList.remove('ai-compact');
    }
  });


  function openEditModel(model: any) {
    editingModel = model;
    editDisplayName = model?.displayName ?? '';
    editEnabled = model?.enabled !== false;
    const cap = model?.contextLength > 0 ? model.contextLength : 128000;
    const current = model?.maxTokens || 4096;
    editMaxTokens = Math.min(current, cap).toString();
    showEditModelDialog = true;
  }

  function openEditPrompt(key: string, value: string) {
    editingPrompt = { key, value };
    editPromptValue = value ?? '';
    showEditPromptDialog = true;
  }

  async function setDefaultModel(modelId: string) {
    try {
      await api(`/api/guilds/ai/models/set-default?modelId=${encodeURIComponent(modelId)}`, { method: 'PUT' });
      await refreshAndClose();
    } catch (e) {
      toast.fail(e, 'Failed to set default model');
    }
  }

  let updatingScenario = $state<string | null>(null);
  async function setScenarioDefaultModel(scenarioId: string, modelId: string | null) {
    updatingScenario = scenarioId;
    try {
      const putRes = await fetch(`/api/guilds/ai/scenario-default-model?guild=${encodeURIComponent(guildId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenario: scenarioId, modelId: modelId && modelId.trim() ? modelId : null })
      });
      const putJson = await putRes.json().catch(() => ({}));
      if (!putRes.ok) {
        toast.error(putJson?.error || 'Failed to set scenario model');
        return;
      }
      await refetchState();
    } catch (e) {
      toast.fail(e, 'Failed to set scenario model');
    } finally {
      updatingScenario = null;
    }
  }

  async function deleteModel(modelId: string) {
    try {
      await api(`/api/guilds/ai/models/${encodeURIComponent(modelId)}`, { method: 'DELETE' });
      await refreshAndClose();
    } catch (e) {
      toast.fail(e, 'Failed to delete model');
    }
  }

  async function setDefaultPrompt(promptKey: string) {
    try {
      await api(`/api/guilds/ai/prompts/set-default?promptKey=${encodeURIComponent(promptKey)}`, { method: 'PUT' });
      await refreshAndClose();
    } catch (e) {
      toast.fail(e, 'Failed to set default prompt');
    }
  }

  async function deletePrompt(promptKey: string) {
    try {
      await api(`/api/guilds/ai/prompts/${encodeURIComponent(promptKey)}`, { method: 'DELETE' });
      await refreshAndClose();
    } catch (e) {
      toast.fail(e, 'Failed to delete prompt');
    }
  }

  async function submitAddModel() {
    if (!selectedOpenRouterModel || submittingModel) return;
    submittingModel = true;
    try {
      await api('/api/guilds/ai/models', {
        method: 'POST',
        body: JSON.stringify({
          openRouterId: selectedOpenRouterModel,
          maxTokens: parseInt(customMaxTokens, 10) || 4096,
          enabled: customEnabled
        })
      });
      await refreshAndClose();
    } catch (e) {
      toast.fail(e, 'Failed to add model');
    } finally {
      submittingModel = false;
    }
  }

  async function submitUpdateModel() {
    if (!editingModel || submittingModel) return;
    submittingModel = true;
    try {
      await api(`/api/guilds/ai/models/${encodeURIComponent(editingModel.id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          displayName: editDisplayName,
          openRouterId: editingModel.openRouterId,
          enabled: editEnabled,
          maxTokens: parseInt(editMaxTokens, 10) || 4096
        })
      });
      await refreshAndClose();
    } catch (e) {
      toast.fail(e, 'Failed to update model');
    } finally {
      submittingModel = false;
    }
  }

  async function submitAddPrompt() {
    if (!newPromptKey.trim() || submittingPrompt) return;
    submittingPrompt = true;
    try {
      await api('/api/guilds/ai/prompts', {
        method: 'POST',
        body: JSON.stringify({ promptKey: newPromptKey.trim(), promptValue: newPromptValue })
      });
      await refreshAndClose();
      newPromptKey = '';
      newPromptValue = '';
    } catch (e) {
      toast.fail(e, 'Failed to add system message');
    } finally {
      submittingPrompt = false;
    }
  }

  async function submitUpdatePrompt() {
    if (!editingPrompt || submittingPrompt) return;
    submittingPrompt = true;
    try {
      await api(`/api/guilds/ai/prompts/${encodeURIComponent(editingPrompt.key)}`, {
        method: 'PUT',
        body: JSON.stringify({ promptValue: editPromptValue })
      });
      await refreshAndClose();
    } catch (e) {
      toast.fail(e, 'Failed to update system message');
    } finally {
      submittingPrompt = false;
    }
  }

  async function runBackfill() {
    if (submittingBackfill || aiGloballyDisabled) return;
    submittingBackfill = true;
    backfillLoading = true;
    try {
      const result = await api('/api/guilds/ai/embeddings/backfill', { method: 'POST' });
      if (result.started) {
        toast.success(result.message ?? 'Backfill started. Processing in the background—you can leave this page.');
      } else {
        await invalidateAll();
        const msg = result.indexed != null ? `Indexed ${result.indexed} messages (${result.processed ?? 0} processed).` : 'Backfill complete.';
        toast.success(msg);
      }
    } catch (e) {
      toast.fail(e, 'Backfill failed');
    } finally {
      submittingBackfill = false;
      backfillLoading = false;
    }
  }

  function handleModelSelection(modelId: string) {
    const selectedModel = openRouterModels.find((m: any) => m.id === modelId);
    if (selectedModel) {
      customModelId = modelId.replace('/', '-').replace(/[^a-zA-Z0-9-_]/g, ''); // Sanitize for model ID
      customDisplayName = selectedModel.name || modelId;
      customOpenRouterId = selectedModel.id;
      const cap = selectedModel.contextLength > 0 ? selectedModel.contextLength : 4096;
      const current = parseInt(customMaxTokens, 10) || 4096;
      customMaxTokens = Math.min(current, cap).toString();
      customEnabled = true;
    } else {
      // Custom model - clear fields
      customModelId = '';
      customDisplayName = '';
      customOpenRouterId = '';
      customMaxTokens = '4096';
      customEnabled = true;
    }
  }

  function resetAddModelForm() {
    selectedOpenRouterModel = '';
    customModelId = '';
    customDisplayName = '';
    customOpenRouterId = '';
    customMaxTokens = '4096';
    customEnabled = true;
    modelSearchQuery = '';
    showModelDropdown = false;
  }

</script>

<svelte:head>
  <title>AI Management - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
</svelte:head>


{#snippet keySettings()}
  <form class="space-y-3" onsubmit={(event) => { event.preventDefault(); void updateOpenRouterKey(); }}>
    <Label for="guild-openrouter-key">{byokEnabled ? 'Replace OpenRouter API key' : 'OpenRouter API key'}</Label>
    <Input
      id="guild-openrouter-key"
      type="password"
      placeholder="sk-or-..."
      autocomplete="new-password"
      bind:value={openRouterKey}
      maxlength={256}
      required
    />
    {#if openRouterKeyError}
      <p role="alert" class="text-sm text-danger">{openRouterKeyError}</p>
    {/if}
    <div class="flex flex-wrap gap-2">
      <Button type="submit" disabled={savingOpenRouterKey || !openRouterKey.trim()}>
        {savingOpenRouterKey ? 'Saving…' : byokEnabled ? 'Replace key' : 'Save key and enable AI'}
      </Button>
      {#if byokEnabled}
        <Button type="button" variant="outline" disabled={savingOpenRouterKey} onclick={() => updateOpenRouterKey(true)}>
          Remove key
        </Button>
      {/if}
    </div>
  </form>
{/snippet}

<Page>
  {#if data.error}
    <PageState variant="error" title="Error loading AI configuration" message={data.error} />
  {:else if !aiConfig}
    <PageState variant="empty" title="AI not configured" message="Not configured for this server." />
  {:else}
    <PageToolbar>
      <span class="text-xs text-muted-foreground tabular-nums">
        {models.length} models · {Object.keys(prompts).length} system messages
      </span>
      {#snippet actions()}
        <Button variant="outline" size="sm" disabled={aiGloballyDisabled} onclick={() => showAddModelDialog = true}>
          <Plus class="mr-2 h-4 w-4" />
          Add Text Model
        </Button>
        <Button variant="outline" size="sm" disabled={aiGloballyDisabled} onclick={() => showAddPromptDialog = true}>
          <Plus class="mr-2 h-4 w-4" />
          Add System Message
        </Button>
      {/snippet}
    </PageToolbar>

    <PageBody width="wide">
      {#if aiGloballyDisabled}
        <Callout variant="warning">
          <p class="font-medium">AI features have been disabled globally.</p>
          <p class="text-xs opacity-90">{aiDisabledReason}</p>
        </Callout>
      {/if}

      <div>
        {#if !aiGloballyDisabled}
          <PageSection
            title="OpenRouter API key"
            description={byokEnabled ? 'This server uses its own OpenRouter key. OpenRouter bills usage to that key.' : 'Use your own OpenRouter key to pay for this server’s AI usage through OpenRouter.'}
          >
            {@render keySettings()}
          </PageSection>
        {/if}

        <div class="relative">
          {#if aiGloballyDisabled}
            <AiDisabledOverlay reason={aiDisabledReason}>
              <div class="mt-4 text-left">
                <p class="mb-3 text-sm text-muted-foreground">Add an OpenRouter key to restore AI for this server.</p>
                {@render keySettings()}
              </div>
            </AiDisabledOverlay>
          {/if}

          <div inert={aiGloballyDisabled} class={aiGloballyDisabled ? 'opacity-45' : ''}>
            <!-- Models -->
            {#if models && models.length > 0}
              <PageSection title="Available models">
                <div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {#each models as model}
                    <Panel bodyClass="space-y-2 p-4">
                      <div class="flex items-center justify-between gap-2">
                        <div class="min-w-0">
                          <p class="truncate text-sm font-medium">{model.displayName}</p>
                          <p class="truncate font-mono text-[0.8125rem] text-muted-foreground">{model.id}</p>
                        </div>
                        <div class="flex gap-1">
                          {#if aiConfig?.defaultModel === model.id}
                            <Badge variant="info">Default</Badge>
                          {:else if model.enabled}
                            <Badge variant="success">Enabled</Badge>
                          {:else}
                            <Badge variant="muted">Disabled</Badge>
                          {/if}
                        </div>
                      </div>
                      <div class="flex justify-between text-sm">
                        <span class="text-muted-foreground">Context Length:</span>
                        <span class="font-medium tabular-nums">{model.maxTokens?.toLocaleString() || 'Unknown'}</span>
                      </div>
                      {#if model.multiplier}
                        <div class="flex justify-between text-sm">
                          <span class="text-muted-foreground">Cost Multiplier:</span>
                          <span class="font-medium tabular-nums">{model.multiplier}x</span>
                        </div>
                      {/if}
                      <Separator />
                      <div class="flex gap-2">
                        <Button variant="outline" size="sm" onclick={() => openEditModel(model)} class="flex-1">
                          <Edit class="mr-2 h-3 w-3" />
                          Edit
                        </Button>
                        {#if aiConfig?.defaultModel !== model.id}
                          <Button variant="outline" size="sm" class="w-full flex-1" onclick={() => setDefaultModel(model.id)}>
                            <Star class="mr-2 h-3 w-3" />
                            Set Default
                          </Button>
                        {/if}
                        <Button variant="destructive" size="sm" class="w-full flex-1" onclick={() => deleteModel(model.id)}>
                          <Trash2 class="mr-2 h-3 w-3" />
                          Delete
                        </Button>
                      </div>
                    </Panel>
                  {/each}
                </div>
              </PageSection>
            {/if}

            <!-- Default model by scenario (dynamic list from backend) -->
            {#if aiScenarios.length > 0 && models.length > 0}
              <PageSection
                title="Default model by scenario"
                description="Override the global default for specific features. Unset uses the global default."
              >
                <div class="space-y-3">
                  {#each aiScenarios as scenario}
                    {@const scenarioId = scenario.id}
                    {@const currentModelId = scenarioDefaultModel[scenarioId] ?? ''}
                    <div class="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-3">
                      <div>
                        <p class="text-sm font-medium">{scenario.label}</p>
                        <p class="font-mono text-[0.8125rem] text-muted-foreground">{scenarioId}</p>
                      </div>
                      <div class="flex min-w-[200px] items-center gap-2">
                        <select
                          class="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                          value={currentModelId}
                          onchange={(e) => {
                            const v = (e.currentTarget as HTMLSelectElement).value;
                            setScenarioDefaultModel(scenarioId, v || null);
                          }}
                          disabled={updatingScenario === scenarioId}
                        >
                          <option value="">Unset (use global default)</option>
                          {#each models.filter((m: any) => m.enabled !== false) as model}
                            <option value={model.id}>{model.displayName}</option>
                          {/each}
                        </select>
                        {#if updatingScenario === scenarioId}
                          <span class="text-xs text-muted-foreground">Saving…</span>
                        {/if}
                      </div>
                    </div>
                  {/each}
                </div>
              </PageSection>
            {/if}

            <!-- System Messages -->
            <PageSection title="System messages">
              {#if prompts && Object.keys(prompts).length > 0}
                <div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {#each Object.entries(prompts) as [key, value] (key)}
                    <Panel bodyClass="space-y-2 p-4">
                      <div class="flex items-center justify-between gap-2">
                        <p class="truncate text-sm font-medium">{key}</p>
                        {#if aiConfig?.defaultSystemPrompt === key}
                          <Badge variant="info">Default</Badge>
                        {:else}
                          <Badge variant="success">Active</Badge>
                        {/if}
                      </div>
                      <p class="line-clamp-3 text-sm italic text-muted-foreground">
                        {value.length > 100 ? value.substring(0, 100) + '...' : value}
                      </p>
                      <Separator />
                      <div class="flex gap-2">
                        <Button variant="outline" size="sm" onclick={() => openEditPrompt(key, value)} class="flex-1">
                          <Edit class="mr-2 h-3 w-3" />
                          Edit
                        </Button>
                        {#if aiConfig?.defaultSystemPrompt !== key}
                          <Button variant="outline" size="sm" class="w-full flex-1" onclick={() => setDefaultPrompt(key)}>
                            <Star class="mr-2 h-3 w-3" />
                            Set Default
                          </Button>
                        {/if}
                        <Button variant="destructive" size="sm" class="w-full flex-1" onclick={() => deletePrompt(key)}>
                          <Trash2 class="mr-2 h-3 w-3" />
                          Delete
                        </Button>
                      </div>
                    </Panel>
                  {/each}
                </div>
              {:else}
                <p class="py-8 text-center text-sm text-muted-foreground">No system messages configured</p>
              {/if}
            </PageSection>

            <!-- RAG / Embeddings -->
            <PageSection
              title="Message context"
              description="Configure in Server Settings → Edit → AI (embedding channels and where context is allowed)."
            >
              <div class="flex items-center justify-between rounded-lg border p-4">
                <div>
                  <Label>Message context</Label>
                  <p class="text-xs text-muted-foreground">{embeddingsEnabled ? 'Indexed messages used as AI context.' : 'Turn on in Server Settings → Edit → AI.'}</p>
                </div>
                <Badge variant={embeddingsEnabled ? 'success' : 'muted'}>{embeddingsEnabled ? 'On' : 'Off'}</Badge>
              </div>

              <Separator />

              <div class="space-y-2">
                <Label>Backfill</Label>
                <p class="text-xs text-muted-foreground">Index existing messages. Enable context and set embedding channels in Server Settings first.</p>
                <Button type="button" variant="secondary" disabled={backfillLoading || aiGloballyDisabled} onclick={runBackfill}>
                  {backfillLoading ? 'Backfilling…' : 'Backfill embeddings'}
                </Button>
              </div>

              <Separator />

              <div class="space-y-2">
                <Label class="flex items-center gap-2">
                  <Search class="h-4 w-4" />
                  Test chat
                </Label>
                <p class="text-xs text-muted-foreground">Try the AI with indexed messages. Expand below for retrieved snippets.</p>
                <div class="flex max-h-[420px] min-h-[280px] flex-col rounded-lg border bg-muted/20">
                  <div class="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
                    {#if ragChatMessages.length === 0}
                      <p class="py-4 text-sm text-muted-foreground">Send a message to test.</p>
                    {:else}
                      {#each ragChatMessages as msg}
                        <div class="flex gap-2 {msg.role === 'user' ? 'justify-end' : ''}">
                          <div class="max-w-[85%] rounded-lg px-3 py-2 text-sm {msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted'}">
                            <DiscordMentionText content={msg.content} serverId={data.serverId} tag="span" />
                          </div>
                        </div>
                      {/each}
                    {/if}
                    {#if ragChatLoading}
                      <div class="flex gap-2">
                        <div class="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">Thinking…</div>
                      </div>
                    {/if}
                  </div>
                  <div class="flex gap-2 border-t p-2">
                    <Input
                      bind:value={ragChatInput}
                      placeholder="Ask about your server's messages…"
                      class="flex-1 text-sm"
                      onkeydown={(e) => e.key === 'Enter' && !e.shiftKey && sendRagMessage()}
                      disabled={ragChatLoading || aiGloballyDisabled}
                    />
                    <Button type="button" onclick={sendRagMessage} disabled={ragChatLoading || aiGloballyDisabled || !ragChatInput.trim()}>
                      {#if ragChatLoading}
                        <span class="animate-pulse">…</span>
                      {:else}
                        <Send class="h-4 w-4" />
                      {/if}
                    </Button>
                  </div>
                </div>
                {#if ragChatError}
                  <p class="text-sm text-danger">{ragChatError}</p>
                {/if}
                <details class="rounded-lg border bg-muted/10" bind:open={ragDebugOpen}>
                  <summary class="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground">
                    {#if ragDebugOpen}
                      <ChevronDown class="h-4 w-4" />
                    {:else}
                      <ChevronRight class="h-4 w-4" />
                    {/if}
                    Retrieved context ({lastRagContext.length})
                  </summary>
                  <div class="px-3 pb-3 pt-1">
                    {#if lastRagContext.length === 0}
                      <p class="text-xs text-muted-foreground">Shown after you send a message.</p>
                    {:else}
                      <ul class="max-h-48 space-y-2 overflow-y-auto font-mono text-[0.8125rem]">
                        {#each lastRagContext as snippet, i}
                          <li class="line-clamp-3 border-l-2 border-primary/50 py-1 pl-2">{snippet}</li>
                        {/each}
                      </ul>
                    {/if}
                  </div>
                </details>
              </div>
            </PageSection>
          </div>
        </div>
      </div>
    </PageBody>
  {/if}
</Page>

<!-- Add Model Dialog -->
<Dialog.Root bind:open={showAddModelDialog} onOpenChange={(open) => {
  if (!open) resetAddModelForm();
}}>
  <Dialog.Content class="!max-w-4xl">
    <Dialog.Header>
      <Dialog.Title>Add Text Model</Dialog.Title>
      <Dialog.Description>Choose an OpenRouter model for this server.</Dialog.Description>
    </Dialog.Header>
    <div class="space-y-4 py-4">
        <div class="space-y-2">
          <Label for="modelSelect">Search for OpenRouter Model</Label>
          <div class="relative">
            <!-- Selected model display / input field -->
            <div class="flex">
              <input
                type="text"
                placeholder="Type to search models..."
                bind:value={modelSearchQuery}
                onfocus={() => {
                  inputFocused = true;
                  showModelDropdown = true;
                }}
                onblur={() => {
                  inputFocused = false;
                  // Keep dropdown open briefly to allow clicks
                  setTimeout(() => {
                    if (!inputFocused) showModelDropdown = false;
                  }, 150);
                }}
                oninput={() => showModelDropdown = true}
                class="flex h-10 w-full rounded-l-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                required
              />
              <button
                type="button"
                onclick={() => showModelDropdown = !showModelDropdown}
                class="inline-flex items-center justify-center rounded-r-md border border-l-0 border-input bg-background px-3 text-sm font-medium ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
                aria-label="Toggle dropdown"
              >
                <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M7 9l5 5 5-5"/>
                </svg>
              </button>
            </div>

            <!-- Dropdown menu -->
            {#if showModelDropdown || inputFocused}
              <div class="absolute z-50 w-full mt-1 bg-popover border border-border rounded-md shadow-md max-h-60 overflow-auto">
                {#if filteredOpenRouterModels.length === 0}
                  <div class="px-3 py-2 text-sm text-muted-foreground">
                    No models found
                  </div>
                {:else}
                  {#each filteredOpenRouterModels as model}
                    <button
                      type="button"
                      onclick={() => {
                        selectedOpenRouterModel = model.id;
                        modelSearchQuery = model.name || model.id;
                        showModelDropdown = false;
                        handleModelSelection(model.id);
                      }}
                      class="w-full text-left px-3 py-2 text-sm hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus:outline-none"
                    >
                      <div class="font-medium">{model.name || model.id}</div>
                      <div class="text-xs text-muted-foreground">
                        {model.id} • {model.multiplier || 1}x multiplier • {model.contextLength || 'N/A'} tokens
                      </div>
                    </button>
                  {/each}
                {/if}
              </div>
            {/if}
          </div>

        </div>

        {#if selectedOpenRouterModel}
          <div class="p-4 bg-muted rounded-lg">
            <h4 class="font-medium mb-2">Model Details</h4>
            <div class="text-sm text-muted-foreground space-y-1">
              <div><strong>Name:</strong> {customDisplayName}</div>
              <div><strong>ID:</strong> {selectedOpenRouterModel}</div>
              {#if customModelId}
                <div><strong>Internal ID:</strong> {customModelId}</div>
              {/if}
            </div>
          </div>
          <div class="space-y-2">
            <Label for="maxTokens">Max Context Length</Label>
            <Input
              type="number"
              id="maxTokens"
              name="maxTokens"
              bind:value={customMaxTokens}
              min="1"
              max={addModelMaxContext}
              placeholder="4096"
              onblur={() => {
                const n = parseInt(customMaxTokens, 10);
                if (!Number.isNaN(n) && n > addModelMaxContext) customMaxTokens = addModelMaxContext.toString();
              }}
            />
            <p class="text-xs text-muted-foreground">Cannot exceed this model's limit ({addModelMaxContext.toLocaleString()} tokens).</p>
          </div>
          <div class="flex items-center space-x-2">
            <Switch id="enabled" bind:checked={customEnabled} />
            <Label for="enabled">Enable this model</Label>
          </div>
        {:else}
          <div class="text-center py-8 text-muted-foreground">
            <Bot class="mx-auto h-8 w-8 mb-2" />
            <p>Select a model from the dropdown above to configure it for your server.</p>
          </div>
        {/if}
      </div>
      <Dialog.Footer>
        <Button type="button" variant="outline" onclick={() => showAddModelDialog = false}>Cancel</Button>
        <Button type="button" disabled={!selectedOpenRouterModel || submittingModel} onclick={submitAddModel}>
          {submittingModel ? 'Adding…' : 'Add Model'}
        </Button>
      </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<!-- Edit Model Dialog -->
<Dialog.Root bind:open={showEditModelDialog}>
  <Dialog.Content class="!max-w-lg">
    <Dialog.Header>
      <Dialog.Title>Edit Text Model</Dialog.Title>
    </Dialog.Header>
    {#if editingModel}
      <div class="space-y-4 py-4">
        <div class="space-y-2">
          <Label for="editDisplayName">Display Name</Label>
          <Input id="editDisplayName" bind:value={editDisplayName} />
        </div>
        <div class="space-y-2">
          <Label for="editOpenRouterId">OpenRouter ID (Read-only)</Label>
          <Input id="editOpenRouterId" value={editingModel.openRouterId || ''} readonly class="bg-muted" />
          <p class="text-xs text-muted-foreground">This references the global OpenRouter model catalog</p>
        </div>
        <div class="space-y-2">
          <Label for="editMaxTokens">Max Context Length</Label>
          <Input
            type="number"
            id="editMaxTokens"
            bind:value={editMaxTokens}
            min="1"
            max={editingModel.contextLength > 0 ? editingModel.contextLength : 128000}
            onblur={() => {
              const cap = editingModel.contextLength > 0 ? editingModel.contextLength : 128000;
              const n = parseInt(editMaxTokens, 10);
              if (!Number.isNaN(n) && n > cap) editMaxTokens = cap.toString();
            }}
          />
          <p class="text-xs text-muted-foreground">Cannot exceed this model's limit ({(editingModel.contextLength || 128000).toLocaleString()} tokens).</p>
        </div>
        <div class="flex items-center space-x-2">
          <Switch id="editEnabled" bind:checked={editEnabled} />
          <Label for="editEnabled">Enable this model</Label>
        </div>
      </div>
      <Dialog.Footer>
        <Button type="button" variant="outline" onclick={() => showEditModelDialog = false}>Cancel</Button>
        <Button type="button" disabled={submittingModel} onclick={submitUpdateModel}>
          {submittingModel ? 'Updating…' : 'Update Model'}
        </Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>

<!-- Add Prompt Dialog -->
<Dialog.Root bind:open={showAddPromptDialog}>
  <Dialog.Content class="!max-w-lg">
    <Dialog.Header>
      <Dialog.Title>Add System Message</Dialog.Title>
    </Dialog.Header>
    <div class="space-y-4 py-4">
      <div class="space-y-2">
        <Label for="newPromptKey">Message Key</Label>
        <Input id="newPromptKey" bind:value={newPromptKey} placeholder="e.g., assistant, helper, coder" />
      </div>
      <div class="space-y-2">
        <Label for="newPromptValue">System Message</Label>
        <Textarea id="newPromptValue" bind:value={newPromptValue} rows={6} placeholder="Enter system message..." />
      </div>
    </div>
    <Dialog.Footer>
      <Button type="button" variant="outline" onclick={() => showAddPromptDialog = false}>Cancel</Button>
      <Button type="button" disabled={!newPromptKey.trim() || submittingPrompt} onclick={submitAddPrompt}>
        {submittingPrompt ? 'Adding…' : 'Add System Message'}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<!-- Edit Prompt Dialog -->
<Dialog.Root bind:open={showEditPromptDialog}>
  <Dialog.Content class="!max-w-lg">
    <Dialog.Header>
      <Dialog.Title>Edit System Message</Dialog.Title>
    </Dialog.Header>
    {#if editingPrompt}
      <div class="space-y-4 py-4">
        <div class="space-y-2">
          <Label for="promptValue">System Message</Label>
          <Textarea id="promptValue" bind:value={editPromptValue} rows={6} />
        </div>
      </div>
      <Dialog.Footer>
        <Button type="button" variant="outline" onclick={() => showEditPromptDialog = false}>Cancel</Button>
        <Button type="button" disabled={submittingPrompt} onclick={submitUpdatePrompt}>
          {submittingPrompt ? 'Updating…' : 'Update System Message'}
        </Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>