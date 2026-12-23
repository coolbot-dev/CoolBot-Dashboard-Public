<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { matchesRealtimeRefresh, onRealtimeRefresh } from '$lib/client/realtimeRefresh';
  import type { PageData } from './$types';
  import { Page, PageToolbar, PageBody, PageState } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Input } from '$lib/components/ui/input';
  import { Copy, Check, ExternalLink, Plus, Edit, Trash2, ChevronDown, Layers } from 'lucide-svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import * as Table from '$lib/components/ui/table';
  import { Avatar, AvatarImage, AvatarFallback } from '$lib/components/ui/avatar';
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
  } from '$lib/components/ui/dropdown-menu';
  import * as Popover from '$lib/components/ui/popover';
  import EmbedPreview from '$lib/components/previews/EmbedPreview.svelte';
  import ComponentsV2Preview from '$lib/components/previews/ComponentsV2Preview.svelte';

  let { data }: { data: PageData } = $props();

  interface Embed {
    snowflakeID: string;
    content?: string;
    embed?: any;
    linkButtons?: Array<{ label?: string; url?: string; emoji?: string }>;
    title?: string;
    description?: string;
    draft: boolean;
    messageID?: string;
    channelID?: string;
    createdAt?: number;
    messageContent?: string;
    owner?: {
      object_id?: string;
      name?: string;
      avatar_url?: string;
      user_name?: string;
      global_name?: string;
    };
  }

  interface ComponentsV2 {
    snowflakeID: string;
    title?: string;
    draft: boolean;
    messageID?: string;
    channelID?: string;
    createdAt?: number;
    container?: any;
    owner?: {
      object_id?: string;
      name?: string;
      avatar_url?: string;
      user_name?: string;
      global_name?: string;
    };
  }

  type ComponentItem = (Embed & { type: 'embed' }) | (ComponentsV2 & { type: 'componentsv2' });

  let components = $state<ComponentItem[]>([]);
  let loading = $state(false);
  let error = $state<string | null>(null);
  let searchTerm = $state('');
  let statusFilter = $state<'all' | 'linked' | 'draft'>('all');
  let typeFilter = $state<'all' | 'embed' | 'componentsv2'>('all');
  let copiedId = $state<string | null>(null);
  let copiedLinkCommand = $state<string | null>(null);
  let deleteDialogOpen = $state(false);
  let componentToDelete = $state<ComponentItem | null>(null);
  let isDeleting = $state(false);
  
  // Preview popover state
  let hoveredComponentId = $state<string | null>(null);
  let previewData = $state<any>(null);
  let loadingPreview = $state(false);
  let previewImageErrors = $state<Map<string, Set<string>>>(new Map());
  let mousePosition = $state<{ x: number; y: number } | null>(null);

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const basePath = $derived(`/u/${serverId}/components`);

  // Load both embeds and ComponentsV2 messages
  async function loadComponents() {
    loading = true;
    error = null;
    let embeds: Embed[] = [];
    let componentsV2: ComponentsV2[] = [];
    
    try {
      // Fetch embeds (don't fail if this errors)
      try {
        const embedsResponse = await fetch(`/api/embeds?path=/embeds/byguild/${serverId}`);
        if (embedsResponse.ok) {
          const embedsResult = await embedsResponse.json();
          // ApiResponseHandler.handleResponse unwraps the response, so result is the envelope object { items: [], page: 1, ... }
          embeds = (embedsResult?.items || []).map((e: Embed) => ({ ...e, type: 'embed' as const }));
        } else {
          console.error('[Components List] Failed to load embeds:', await embedsResponse.text());
        }
      } catch (err: any) {
        console.error('[Components List] Error loading embeds:', err);
        // Continue even if embeds fail
      }

      // Fetch ComponentsV2 messages (don't fail if this errors)
      try {
        const componentsV2Response = await fetch(`/api/componentsv2?path=/componentsv2/byguild/${serverId}`);
        if (componentsV2Response.ok) {
          const componentsV2Result = await componentsV2Response.json();
          // ApiResponseHandler.handleResponse unwraps the response, so result is the envelope object { items: [], page: 1, ... }
          componentsV2 = (componentsV2Result?.items || []).map((c: ComponentsV2) => ({ ...c, type: 'componentsv2' as const }));
        } else {
          console.error('[Components List] Failed to load ComponentsV2:', await componentsV2Response.text());
        }
      } catch (err: any) {
        console.error('[Components List] Error loading ComponentsV2:', err);
        // Continue even if ComponentsV2 fail
      }

      // Merge and sort by creation date (newest first)
      components = ([...embeds, ...componentsV2] as ComponentItem[]).sort((a, b) => {
        const aTime = a.createdAt || 0;
        const bTime = b.createdAt || 0;
        return bTime - aTime;
      });
    } catch (err: any) {
      error = err.message || 'Failed to load components';
      console.error('Error loading components:', err);
    } finally {
      loading = false;
    }
  }

  function copyComponentId(id: string) {
    navigator.clipboard.writeText(id);
    copiedId = id;
    setTimeout(() => {
      copiedId = null;
    }, 2000);
  }

  function copyLinkCommand(id: string, type: 'embed' | 'componentsv2') {
    const command = type === 'embed' 
      ? `/embed link embedid:${id}`
      : `/componentsv2 link componentsv2id:${id}`;
    navigator.clipboard.writeText(command);
    copiedLinkCommand = id;
    setTimeout(() => {
      copiedLinkCommand = null;
    }, 2000);
  }

  async function cloneComponent(component: ComponentItem) {
    try {
      // Load the full component data
      const apiPath = component.type === 'embed' ? '/api/embeds' : '/api/componentsv2';
      const path = component.type === 'embed'
        ? `/embeds/${component.snowflakeID}`
        : `/componentsv2/${component.snowflakeID}`;
      
      const response = await fetch(`${apiPath}?path=${path}`);
      if (!response.ok) {
        throw new Error('Failed to load component for cloning');
      }
      
      const originalData = await response.json();
      
      // Create a clone - copy all data but reset IDs and set as draft
      const cloneData: any = {
        guildID: serverId,
        draft: true
      };
      
      if (component.type === 'embed') {
        cloneData.content = originalData.content ?? originalData.messageContent ?? null;
        cloneData.embed = originalData.embed ?? {
          title: originalData.title || null,
          description: originalData.description || null,
          url: originalData.url || null,
          color: originalData.color || null,
          timestamp: originalData.timestamp || false,
          author: {
            name: originalData.authorName || null,
            url: originalData.authorUrl || null,
            iconUrl: originalData.authorIconUrl || null
          },
          footer: {
            text: originalData.footerText || null,
            iconUrl: originalData.footerIconUrl || null
          },
          thumbnailUrl: originalData.thumbnailUrl || null,
          imageUrl: originalData.imageUrl || null,
          fields: originalData.fields || []
        };
        cloneData.linkButtons = originalData.linkButtons || [];
      } else {
        cloneData.title = originalData.title || null;
        cloneData.container = originalData.container || { type: 'container', children: [] };
      }
      
      // Create the clone
      const createResponse = await fetch(apiPath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: component.type === 'embed' ? '/embeds' : '/componentsv2',
          ...cloneData
        })
      });
      
      if (!createResponse.ok) {
        const errorData = await createResponse.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || 'Failed to create clone');
      }
      
      const result = await createResponse.json();
      // API response might be wrapped in a data property
      const newComponent = result?.data || result;
      
      if (!newComponent?.snowflakeID) {
        throw new Error('Failed to get new component ID from response');
      }
      
      // Navigate to edit page for the new component
      if (component.type === 'embed') {
        goto(`${basePath}/edit/embed?id=${newComponent.snowflakeID}`);
      } else {
        goto(`${basePath}/edit/componentsv2?id=${newComponent.snowflakeID}`);
      }
    } catch (err: any) {
      toast.fail(err, 'Failed to clone component');
      console.error('Error cloning component:', err);
    }
  }

  function getMessageLink(component: ComponentItem): string | null {
    if (component.draft || !component.messageID || !component.channelID) {
      return null;
    }
    return `https://discord.com/channels/${serverId}/${component.channelID}/${component.messageID}`;
  }

  function formatDate(timestamp?: number): string {
    if (!timestamp) return '—';
    return new Date(timestamp).toLocaleDateString();
  }

  function getTitle(component: ComponentItem): string {
    if (component.type === 'embed') {
      return component.title || component.embed?.title || component.content || component.messageContent || 'Untitled Message';
    } else {
      // For ComponentsV2, use title or check if container has content
      if (component.title) {
        return component.title;
      }
      const hasContainer = component.container && component.container.children && component.container.children.length > 0;
      if (hasContainer) {
        return 'ComponentsV2 Message';
      } else {
        return 'Untitled ComponentsV2';
      }
    }
  }

  function getDescription(component: ComponentItem): string | null {
    if (component.type === 'embed') {
      return component.description || component.embed?.description || component.content || component.messageContent || null;
    } else {
      return null;
    }
  }

  let filteredComponents = $derived.by(() => {
    let list = [...components];

    if (searchTerm.trim()) {
      const search = searchTerm.trim().toLowerCase();
      list = list.filter((component) =>
        getTitle(component).toLowerCase().includes(search) ||
        (getDescription(component) ?? '').toLowerCase().includes(search) ||
        component.snowflakeID.toLowerCase().includes(search) ||
        (component.owner?.name || component.owner?.user_name || component.owner?.global_name || '')
          .toLowerCase()
          .includes(search)
      );
    }

    if (statusFilter !== 'all') {
      list = list.filter((component) => (statusFilter === 'draft' ? component.draft : !component.draft));
    }

    if (typeFilter !== 'all') {
      list = list.filter((component) => component.type === typeFilter);
    }

    return list;
  });

  onMount(() => {
    void loadComponents();

    return onRealtimeRefresh((detail) => {
      if (matchesRealtimeRefresh(detail, 'componentsv2', serverId)) {
        void loadComponents();
      }
    });
  });

  async function deleteComponent() {
    if (!componentToDelete) return;
    
    isDeleting = true;
    try {
      const path = componentToDelete.type === 'embed'
        ? `/embeds/${componentToDelete.snowflakeID}`
        : `/componentsv2/${componentToDelete.snowflakeID}`;
      
      const apiPath = componentToDelete.type === 'embed'
        ? '/api/embeds'
        : '/api/componentsv2';
      
      const response = await fetch(`${apiPath}?path=${path}`, {
        method: 'DELETE'
      });
      
      if (!response.ok) {
        throw new Error('Failed to delete component');
      }
      
      // Reload the list
      await loadComponents();
      deleteDialogOpen = false;
      componentToDelete = null;
    } catch (err: any) {
      toast.fail(err, 'Failed to delete component');
      console.error('Error deleting component:', err);
    } finally {
      isDeleting = false;
    }
  }

  function openDeleteDialog(component: ComponentItem) {
    componentToDelete = component;
    deleteDialogOpen = true;
  }

  let hoverTimeout: ReturnType<typeof setTimeout> | null = $state(null);

  // Load full component data for preview
  async function loadPreviewData(component: ComponentItem) {
    // If already loading or loaded for this component, skip
    if (hoveredComponentId === component.snowflakeID && (loadingPreview || previewData)) {
      return;
    }
    
    // Clear any pending timeout
    if (hoverTimeout) {
      clearTimeout(hoverTimeout);
      hoverTimeout = null;
    }
    
    hoveredComponentId = component.snowflakeID;
    loadingPreview = true;
    previewData = null;
    
    try {
      const apiPath = component.type === 'embed' ? '/api/embeds' : '/api/componentsv2';
      const path = component.type === 'embed'
        ? `/embeds/${component.snowflakeID}`
        : `/componentsv2/${component.snowflakeID}`;
      
      const response = await fetch(`${apiPath}?path=${path}`);
      if (response.ok) {
        const result = await response.json();
        // Only update if still hovering the same component
        if (hoveredComponentId === component.snowflakeID) {
          // Helper to sanitize text - remove Svelte/JavaScript code
          function sanitizeText(text: string | undefined): string {
            if (!text) return '';
            // Filter out Svelte-specific patterns ($$props, $.strict_equals, etc.)
            if (
              text.includes('$$props') || 
              text.includes('$.strict_equals') || 
              text.includes('$$.') || 
              text.includes('$:') || 
              text.includes('$state') || 
              text.includes('$derived') ||
              text.includes('toLocaleString') ||
              (text.includes('() =>') && text.includes('return')) ||
              (text.includes('function') && text.includes('$$props'))
            ) {
              // This looks like Svelte/JavaScript code, return empty string
              console.warn('[Preview] Filtered out code from text:', text.substring(0, 100));
              return '';
            }
            return text;
          }

          // Handle container if it's a string (shouldn't happen, but just in case)
          if (component.type === 'componentsv2' && result.container) {
            if (typeof result.container === 'string') {
              try {
                result.container = JSON.parse(result.container);
              } catch (e) {
                console.error('[Preview] Failed to parse container:', e);
                result.container = { type: 'container', children: [] };
              }
            }
            // Ensure container has the right structure
            if (!result.container.type) {
              result.container = { type: 'container', children: result.container.children || [] };
            }
            // Sanitize text in container children and normalize media_gallery items
            if (result.container.children && Array.isArray(result.container.children)) {
              result.container.children = result.container.children.map((child: any) => {
                if (child.type === 'text_display' && child.text) {
                  return { ...child, text: sanitizeText(child.text) };
                } else if (child.type === 'section' && child.text) {
                  return { ...child, text: sanitizeText(child.text) };
                } else if (child.type === 'media_gallery') {
                  // Normalize mediaItems to items (API might return either)
                  const items = child.items || child.mediaItems || [];
                  return {
                    ...child,
                    items: items.map((item: any) => ({
                      url: item.url || '',
                      alt: item.alt || undefined
                    }))
                  };
                }
                return child;
              });
            }
          }
          previewData = result;
          // Initialize image errors for this component
          if (component.type === 'componentsv2' && !previewImageErrors.has(component.snowflakeID)) {
            previewImageErrors.set(component.snowflakeID, new Set());
          }
        }
      } else {
        const errorText = await response.text();
        console.error('[Preview] Failed to load:', response.status, errorText);
      }
    } catch (err) {
      console.error('Error loading preview:', err);
    } finally {
      if (hoveredComponentId === component.snowflakeID) {
        loadingPreview = false;
      }
    }
  }

  function clearPreview() {
    if (hoverTimeout) {
      clearTimeout(hoverTimeout);
      hoverTimeout = null;
    }
    hoveredComponentId = null;
    previewData = null;
  }

  function scheduleClearPreview() {
    if (hoverTimeout) {
      clearTimeout(hoverTimeout);
    }
    hoverTimeout = setTimeout(() => {
      clearPreview();
    }, 300);
  }

  function cancelClearPreview() {
    if (hoverTimeout) {
      clearTimeout(hoverTimeout);
      hoverTimeout = null;
    }
  }

</script>

<Page>
  <PageToolbar>
    <Input
      type="text"
      placeholder="Search by title, description, ID, or owner..."
      bind:value={searchTerm}
      class="h-8 w-full max-w-sm"
      disabled={loading}
    />
    <div class="flex flex-wrap items-center gap-2">
      <Button size="sm" variant={statusFilter === 'all' ? 'secondary' : 'outline'} onclick={() => (statusFilter = 'all')}>All</Button>
      <Button size="sm" variant={statusFilter === 'linked' ? 'secondary' : 'outline'} onclick={() => (statusFilter = 'linked')}>Linked</Button>
      <Button size="sm" variant={statusFilter === 'draft' ? 'secondary' : 'outline'} onclick={() => (statusFilter = 'draft')}>Drafts</Button>
      <span class="text-muted-foreground">|</span>
      <Button size="sm" variant={typeFilter === 'all' ? 'secondary' : 'outline'} onclick={() => (typeFilter = 'all')}>All Types</Button>
      <Button size="sm" variant={typeFilter === 'embed' ? 'secondary' : 'outline'} onclick={() => (typeFilter = 'embed')}>Messages</Button>
      <Button size="sm" variant={typeFilter === 'componentsv2' ? 'secondary' : 'outline'} onclick={() => (typeFilter = 'componentsv2')}>ComponentsV2</Button>
    </div>
    {#snippet actions()}
      <DropdownMenu>
        <DropdownMenuTrigger>
          <Button size="sm">
            <Plus class="h-4 w-4 mr-2" />
            Create
            <ChevronDown class="h-4 w-4 ml-2" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onclick={() => goto(`${basePath}/edit/embed?create=true`)}>
            Create Message Template
          </DropdownMenuItem>
          <DropdownMenuItem onclick={() => goto(`${basePath}/edit/componentsv2?create=true`)}>
            Create ComponentsV2
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
  {#if loading}
    <PageState variant="loading" skeleton="table" />
  {:else if error}
    <PageState variant="error" title="Could not load components" message={error} onRetry={loadComponents} />
  {:else if filteredComponents.length === 0}
    <PageState variant="empty" title="No components found" message="Adjust filters or create one to get started." />
  {:else}
        <Table.Root>
          <Table.Header class="sticky top-0 z-10 bg-background">
            <Table.Row>
              <Table.Head>Type</Table.Head>
              <Table.Head>Title/Content</Table.Head>
              <Table.Head class="w-[100px]">Status</Table.Head>
              <Table.Head class="w-[150px]">ID</Table.Head>
              <Table.Head class="w-[120px]">Owner</Table.Head>
              <Table.Head class="w-[120px]">Created</Table.Head>
              <Table.Head class="w-[120px]">Message</Table.Head>
              <Table.Head class="w-[250px]">Actions</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each filteredComponents as component (component.snowflakeID)}
              <Table.Row>
                <Table.Cell>
                  <Badge variant={component.type === 'embed' ? 'default' : 'secondary'}>
                    {component.type === 'embed' ? 'Message Template' : 'ComponentsV2'}
                  </Badge>
                </Table.Cell>
                <Table.Cell>
                  <Popover.Root 
                    open={hoveredComponentId === component.snowflakeID}
                  >
                    <Popover.Trigger
                      class="flex flex-col gap-1 cursor-pointer text-left w-full"
                      onmouseenter={(e) => {
                        cancelClearPreview();
                        mousePosition = { x: e.clientX, y: e.clientY };
                        loadPreviewData(component);
                      }}
                      onmousemove={(e) => {
                        mousePosition = { x: e.clientX, y: e.clientY };
                      }}
                      onmouseleave={() => {
                        scheduleClearPreview();
                        mousePosition = null;
                      }}
                    >
                      <span class="font-semibold">{getTitle(component)}</span>
                      {#if getDescription(component)}
                        <span class="text-sm text-muted-foreground line-clamp-1">{getDescription(component)}</span>
                      {/if}
                    </Popover.Trigger>
                    <Popover.Content 
                      class="!max-w-md w-auto p-0 bg-[#2f3136] border-[#202225] shadow-xl z-50"
                      side="bottom"
                      align="start"
                      sideOffset={4}
                      collisionPadding={16}
                      onmouseenter={() => {
                        cancelClearPreview();
                        // Ensure we're tracking this component
                        if (hoveredComponentId !== component.snowflakeID) {
                          hoveredComponentId = component.snowflakeID;
                          loadPreviewData(component);
                        }
                      }}
                      onmouseleave={() => {
                        scheduleClearPreview();
                      }}
                    >
                      {#if loadingPreview}
                        <div class="p-4 text-[#72767d] text-sm">Loading preview...</div>
                      {:else if previewData}
                        {#if component.type === 'embed'}
                          <EmbedPreview
                            serverId={data.serverId}
                            messageContent={previewData.content ?? previewData.messageContent}
                            title={previewData.embed?.title ?? previewData.title}
                            description={previewData.embed?.description ?? previewData.description}
                            url={previewData.embed?.url ?? previewData.url}
                            color={previewData.embed?.color ?? previewData.color}
                            authorName={previewData.embed?.author?.name ?? previewData.authorName}
                            authorUrl={previewData.embed?.author?.url ?? previewData.authorUrl}
                            authorIconUrl={previewData.embed?.author?.iconUrl ?? previewData.authorIconUrl}
                            thumbnailUrl={previewData.embed?.thumbnailUrl ?? previewData.thumbnailUrl}
                            imageUrl={previewData.embed?.imageUrl ?? previewData.imageUrl}
                            footerText={previewData.embed?.footer?.text ?? previewData.footerText}
                            footerIconUrl={previewData.embed?.footer?.iconUrl ?? previewData.footerIconUrl}
                            timestamp={previewData.embed?.timestamp ?? previewData.timestamp}
                            fields={previewData.embed?.fields || previewData.fields || []}
                            linkButtons={previewData.linkButtons || []}
                          />
                        {:else if component.type === 'componentsv2'}
                          {@const imageErrors = previewImageErrors.get(component.snowflakeID) || new Set<string>()}
                          <ComponentsV2Preview
                            serverId={data.serverId}
                            container={previewData.container}
                            {imageErrors}
                            onImageError={(key) => {
                              const errors = previewImageErrors.get(component.snowflakeID) || new Set();
                              errors.add(key);
                              previewImageErrors.set(component.snowflakeID, errors);
                              previewImageErrors = new Map(previewImageErrors);
                            }}
                            onImageLoad={(key) => {
                              const errors = previewImageErrors.get(component.snowflakeID) || new Set();
                              errors.delete(key);
                              previewImageErrors.set(component.snowflakeID, errors);
                              previewImageErrors = new Map(previewImageErrors);
                            }}
                          />
                        {/if}
                      {/if}
                    </Popover.Content>
                  </Popover.Root>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant={component.draft ? 'muted' : 'success'}>
                    {component.draft ? 'Draft' : 'Linked'}
                  </Badge>
                </Table.Cell>
                <Table.Cell>
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-[0.8125rem]">{component.snowflakeID}</span>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      class="h-6 w-6 p-0"
                      onclick={() => copyComponentId(component.snowflakeID)}
                      title="Copy ID"
                    >
                      {#if copiedId === component.snowflakeID}
                        <Check class="h-3 w-3 text-success" />
                      {:else}
                        <Copy class="h-3 w-3" />
                      {/if}
                    </Button>
                  </div>
                </Table.Cell>
                <Table.Cell>
                  {#if component.owner}
                    <div class="flex items-center gap-2">
                      <Avatar class="h-6 w-6">
                        <AvatarImage src={component.owner.avatar_url} alt={component.owner.name || component.owner.user_name || 'User'} />
                        <AvatarFallback class="text-xs">
                          {(component.owner.name || component.owner.user_name || 'U').charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span class="text-sm truncate max-w-[100px]">
                        {component.owner.name || component.owner.user_name || component.owner.global_name || 'Unknown'}
                      </span>
                    </div>
                  {:else}
                    <span class="text-muted-foreground italic text-sm">—</span>
                  {/if}
                </Table.Cell>
                <Table.Cell>{formatDate(component.createdAt)}</Table.Cell>
                <Table.Cell>
                  {#if !component.draft && getMessageLink(component)}
                    <a 
                      href={getMessageLink(component)!} 
                      target="_blank" 
                      class="text-info hover:underline flex items-center gap-1" 
                    >
                      View <ExternalLink class="h-3 w-3" />
                    </a>
                  {:else}
                    <span class="text-muted-foreground italic">—</span>
                  {/if}
                </Table.Cell>
                <Table.Cell>
                  <div class="flex gap-2">
                    <Button 
                      variant="outline" 
                      size="sm"
                      onclick={() => copyLinkCommand(component.snowflakeID, component.type)}
                      title="Copy Link Command"
                      disabled={!component.draft}
                    >
                      {#if copiedLinkCommand === component.snowflakeID}
                        <Check class="h-4 w-4 mr-2 text-success" />
                        Copied!
                      {:else}
                        <Copy class="h-4 w-4 mr-2" />
                        Copy Link Command
                      {/if}
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm"
                      onclick={() => cloneComponent(component)}
                      title="Clone Component"
                    >
                      <Layers class="h-4 w-4 mr-2" />
                      Clone
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm"
                  onclick={() => {
                    if (component.type === 'embed') {
                      goto(`${basePath}/edit/embed?id=${component.snowflakeID}`);
                    } else {
                      goto(`${basePath}/edit/componentsv2?id=${component.snowflakeID}`);
                    }
                  }}
                    >
                      <Edit class="h-4 w-4 mr-2" />
                      Edit
                    </Button>
                    <Button 
                      variant="destructive" 
                      size="sm"
                      onclick={() => openDeleteDialog(component)}
                    >
                      <Trash2 class="h-4 w-4" />
                    </Button>
                  </div>
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
  {/if}
  </PageBody>
</Page>

<Dialog.Root bind:open={deleteDialogOpen}>
  <Dialog.Content class="!max-w-md w-auto">
    <Dialog.Header>
      <Dialog.Title>Delete Component</Dialog.Title>
      <Dialog.Description>
        Are you sure you want to delete this {componentToDelete?.type === 'embed' ? 'embed' : 'ComponentsV2 message'}? This action cannot be undone.
      </Dialog.Description>
    </Dialog.Header>
    <div class="flex justify-end gap-2 mt-4">
      <Button variant="outline" onclick={() => { deleteDialogOpen = false; componentToDelete = null; }} disabled={isDeleting}>
        Cancel
      </Button>
      <Button variant="destructive" onclick={deleteComponent} disabled={isDeleting}>
        {isDeleting ? 'Deleting...' : 'Delete'}
      </Button>
    </div>
  </Dialog.Content>
</Dialog.Root>

