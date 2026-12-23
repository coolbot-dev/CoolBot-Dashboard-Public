<script lang="ts">
  import GuildRenderedContent from '$lib/components/GuildRenderedContent.svelte';

  interface MediaGalleryItem {
    urls?: string[];
    url?: string;
    alt?: string;
  }

  function getMediaItemUrls(item: MediaGalleryItem): string[] {
    const u = item.urls?.length ? item.urls : (item.url ? [item.url] : []);
    return u.slice(0, 4);
  }

  interface TextDisplayComponent {
    type: 'text_display';
    text: string;
  }

  interface SectionComponent {
    type: 'section';
    text: string;
    thumbnailUrl?: string;
  }

  interface ThumbnailComponent {
    type: 'thumbnail';
    url: string;
  }

  interface MediaGalleryComponent {
    type: 'media_gallery';
    items?: MediaGalleryItem[];
  }

  interface SeparatorComponent {
    type: 'separator';
    spacing: 'small' | 'large';
    visible: boolean;
  }

  type LayoutComponent = TextDisplayComponent | SectionComponent | ThumbnailComponent | MediaGalleryComponent | SeparatorComponent;

  interface ContainerComponent {
    type: 'container';
    children: LayoutComponent[];
  }

  interface ActionButtonComponent {
    type: 'button';
    style: 'primary' | 'secondary' | 'success' | 'danger' | 'link';
    label: string;
    emoji?: string;
    disabled: boolean;
    action?: string;
  }

  interface EntitySelectComponent {
    type: 'entity_select';
    entityType: 'user' | 'role' | 'channel';
    placeholder: string;
    disabled: boolean;
  }

  type ActionRowComponent = ActionButtonComponent | EntitySelectComponent;

  interface ActionRow {
    components: ActionRowComponent[];
  }

  interface ComponentOrderItem {
    type: 'layout' | 'actionRow';
    id: string;
  }

  interface Props {
    messageContent?: string;
    serverId?: string;
    container?: ContainerComponent;
    actionRows?: ActionRow[];
    componentOrder?: ComponentOrderItem[];
    imageErrors?: Set<string>;
    onImageError?: (key: string) => void;
    onImageLoad?: (key: string) => void;
  }

  let {
    messageContent,
    serverId = '',
    container,
    actionRows = [],
    componentOrder,
    imageErrors = new Set(),
    onImageError,
    onImageLoad
  }: Props = $props();

  // Build unified items list based on componentOrder or default order
  type UnifiedPreviewItem = 
    | { type: 'layout'; component: LayoutComponent; index: number }
    | { type: 'actionRow'; row: ActionRow; rowIndex: number };

  const unifiedItems = $derived.by(() => {
    const items: UnifiedPreviewItem[] = [];
    
    // Build default order if componentOrder not provided
    let order: ComponentOrderItem[] = [];
    if (componentOrder && componentOrder.length > 0) {
      order = componentOrder;
    } else {
      // Default: all layouts first, then all action rows
      if (container?.children) {
        container.children.forEach((_, idx) => {
          order.push({ type: 'layout', id: `layout-${idx}` });
        });
      }
      if (actionRows) {
        actionRows.forEach((_, idx) => {
          order.push({ type: 'actionRow', id: `actionRow-${idx}` });
        });
      }
    }
    
    // Build items based on order
    order.forEach((orderItem) => {
      if (orderItem.type === 'layout') {
        const match = orderItem.id.match(/layout-(\d+)/);
        if (match && container?.children) {
          const idx = parseInt(match[1]);
          if (idx < container.children.length) {
            items.push({ type: 'layout', component: container.children[idx], index: idx });
          }
        }
      } else if (orderItem.type === 'actionRow') {
        const match = orderItem.id.match(/actionRow-(\d+)/);
        if (match && actionRows) {
          const idx = parseInt(match[1]);
          if (idx < actionRows.length) {
            items.push({ type: 'actionRow', row: actionRows[idx], rowIndex: idx });
          }
        }
      }
    });
    
    return items;
  });

  // Helper to sanitize text - remove Svelte/JavaScript code that might have been accidentally saved
  function sanitizeText(text: string | undefined): string {
    if (!text) return '';
    const textLower = text.toLowerCase();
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
      console.warn('[ComponentsV2Preview] Filtered out code from text:', text.substring(0, 100));
      return '';
    }
    return text;
  }

  // Handle image errors
  function handleImageError(layoutIndex: number, itemIndex: number, url: string) {
    const imageKey = `${layoutIndex}-${itemIndex}-${url}`;
    if (onImageError) {
      onImageError(imageKey);
    }
  }

  function handleImageLoad(layoutIndex: number, itemIndex: number, url: string) {
    const imageKey = `${layoutIndex}-${itemIndex}-${url}`;
    if (onImageLoad) {
      onImageLoad(imageKey);
    }
  }
</script>

<div class="bg-[#2f3136] rounded p-4 font-sans text-[0.9375rem] leading-[1.375rem]">
  <!-- Discord message header with avatar and name -->
  <div class="flex items-center gap-2 mb-2">
    <img src="/coolbot.png" alt="CoolBot" class="w-10 h-10 rounded-full" />
    <div class="flex items-center gap-2">
      <span class="font-semibold text-[#dcddde]">CoolBot</span>
      <span class="px-1.5 py-0.5 bg-[#5865f2] text-white text-xs font-medium rounded">APP</span>
      <span class="text-xs text-[#72767d]">{new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}</span>
    </div>
  </div>
  <div class="text-[#dcddde]">
    {#if unifiedItems.length > 0}
      {#each unifiedItems as item, itemIndex}
        {#if item.type === 'layout'}
          {@const layoutComponent = item.component}
          {@const layoutIndex = item.index}
          <div>
        {#if layoutComponent.type === 'text_display'}
          {#if sanitizeText(layoutComponent.text)}
            <div class="mb-2 break-words embed-markdown">
              <GuildRenderedContent content={sanitizeText(layoutComponent.text)} {serverId} />
            </div>
          {/if}
        {:else if layoutComponent.type === 'section'}
          <div class="mb-2">
            {#if layoutComponent.thumbnailUrl}
              <img src={layoutComponent.thumbnailUrl} alt="" class="float-right ml-4 mb-2 w-16 h-16 rounded" />
            {/if}
            {#if sanitizeText(layoutComponent.text)}
              <div class="break-words embed-markdown">
                <GuildRenderedContent content={sanitizeText(layoutComponent.text)} {serverId} />
              </div>
            {/if}
            <div class="clear-both"></div>
          </div>
        {:else if layoutComponent.type === 'thumbnail'}
          <div class="mb-2">
            <img src={layoutComponent.url} alt="" class="w-16 h-16 rounded" />
          </div>
        {:else if layoutComponent.type === 'separator'}
          <div
            class="border-t border-[#40444b] my-0"
            style="margin-top: {layoutComponent.spacing === 'small' ? '0.5rem' : '1.5rem'}; margin-bottom: {layoutComponent.spacing === 'small' ? '0.5rem' : '1.5rem'};"
          ></div>
        {:else if layoutComponent.type === 'media_gallery'}
          <div class="mb-2">
            {#if !layoutComponent.items || layoutComponent.items.length === 0}
              <div class="text-[#72767d] italic text-sm">No items in gallery</div>
            {:else}
              {@const items = layoutComponent.items}
              {@const allUrls = items.flatMap((item) => getMediaItemUrls(item))}
              {#if allUrls.length === 0}
                <div class="text-[#72767d] italic text-sm">No images</div>
              {:else if allUrls.length === 1}
                {@const url = allUrls[0]}
                {@const imageKey = `${layoutIndex}-0-${url}`}
              <!-- Single image - full width -->
              <div class="rounded overflow-hidden bg-[#202225]">
                {#if imageErrors.has(imageKey)}
                  <div class="flex items-center justify-center w-full aspect-video text-[#72767d] text-xs">
                    Failed to load
                  </div>
                {:else}
                  <img
                    src={url}
                    alt={items[0]?.alt || ''}
                    class="rounded object-cover w-full"
                    onerror={() => handleImageError(layoutIndex, 0, url)}
                    onload={() => handleImageLoad(layoutIndex, 0, url)}
                  />
                {/if}
              </div>
            {:else if allUrls.length === 2}
              <!-- Two images - side by side -->
              <div class="grid grid-cols-2 gap-2">
                {#each allUrls as url, urlIndex}
                  {@const imageKey = `${layoutIndex}-${urlIndex}-${url}`}
                  <div class="aspect-square rounded overflow-hidden bg-[#202225]">
                    {#if imageErrors.has(imageKey)}
                      <div class="flex items-center justify-center w-full h-full text-[#72767d] text-xs">
                        Failed to load
                      </div>
                    {:else}
                      <img
                        src={url}
                        alt={items[0]?.alt || ''}
                        class="rounded object-cover w-full h-full"
                        onerror={() => handleImageError(layoutIndex, urlIndex, url)}
                        onload={() => handleImageLoad(layoutIndex, urlIndex, url)}
                      />
                    {/if}
                  </div>
                {/each}
              </div>
              {:else}
                {@const url0 = allUrls[0]}
                {@const imageKey0 = `${layoutIndex}-0-${url0}`}
                <!-- 3+ images - Discord layout: 1 large on left, 3+ stacked on right -->
                <div class="grid grid-cols-[2fr_1fr] gap-2">
                  <div class="row-span-3 rounded overflow-hidden bg-[#202225]">
                    {#if imageErrors.has(imageKey0)}
                      <div class="flex items-center justify-center w-full h-full min-h-[200px] text-[#72767d] text-xs">
                        Failed to load
                      </div>
                    {:else}
                      <img
                        src={url0}
                        alt={items[0]?.alt || ''}
                        class="rounded object-cover w-full h-full min-h-[200px]"
                        onerror={() => handleImageError(layoutIndex, 0, url0)}
                        onload={() => handleImageLoad(layoutIndex, 0, url0)}
                      />
                    {/if}
                  </div>
                  <div class="flex flex-col gap-2">
                    {#each allUrls.slice(1, 4) as url, urlIndex}
                      {@const actualIndex = urlIndex + 1}
                      {@const imageKey = `${layoutIndex}-${actualIndex}-${url}`}
                      <div class="aspect-square rounded overflow-hidden bg-[#202225]">
                        {#if imageErrors.has(imageKey)}
                          <div class="flex items-center justify-center w-full h-full text-[#72767d] text-xs">
                            Failed to load
                          </div>
                        {:else}
                          <img
                            src={url}
                            alt={items[0]?.alt || ''}
                            class="rounded object-cover w-full h-full"
                            onerror={() => handleImageError(layoutIndex, actualIndex, url)}
                            onload={() => handleImageLoad(layoutIndex, actualIndex, url)}
                          />
                        {/if}
                      </div>
                    {/each}
                  </div>
                </div>
              {/if}
            {/if}
          </div>
        {/if}
          </div>
        {:else if item.type === 'actionRow'}
          {@const actionRow = item.row}
          <div class="mt-4 space-y-2">
            <div class="flex flex-wrap gap-2">
              {#each actionRow.components as component}
              {#if component.type === 'button'}
                {@const btn = component as ActionButtonComponent}
                <button
                  class="px-4 py-2 rounded text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed
                    {btn.style === 'primary' ? 'bg-[#5865f2] text-white hover:bg-[#4752c4]' : ''}
                    {btn.style === 'secondary' ? 'bg-[#4f545c] text-white hover:bg-[#5d6269]' : ''}
                    {btn.style === 'success' ? 'bg-[#248046] text-white hover:bg-[#1e6b3a]' : ''}
                    {btn.style === 'danger' ? 'bg-[#d83c3e] text-white hover:bg-[#c03537]' : ''}"
                  disabled={btn.disabled}
                >
                  {#if btn.emoji}
                    <span class="mr-1">{btn.emoji}</span>
                  {/if}
                  {btn.label || 'Button'}
                </button>
              {:else if component.type === 'entity_select'}
                {@const es = component as EntitySelectComponent}
                <div class="px-3 py-2 rounded bg-[#4f545c] text-white text-sm min-w-[150px]">
                  <select disabled class="bg-transparent border-none text-white text-sm w-full cursor-not-allowed">
                    <option>{es.placeholder || `Select ${es.entityType}...`}</option>
                  </select>
                  <p class="text-xs text-[#b9bbbe] mt-1">Action buttons appear after selection</p>
                </div>
              {/if}
              {/each}
            </div>
          </div>
        {/if}
      {/each}
    {/if}
  </div>
</div>

<style>
  .clear-both::after {
    content: '';
    display: block;
    clear: both;
  }
  
  /* Markdown styling - Full Discord-like support */
  :global(.embed-markdown p) {
    margin: 0.5rem 0;
    color: #dcddde;
  }
  
  :global(.embed-markdown p:first-child) {
    margin-top: 0;
  }
  
  :global(.embed-markdown p:last-child) {
    margin-bottom: 0;
  }
  
  /* Headers */
  :global(.embed-markdown h1) {
    font-size: 1.5rem;
    font-weight: 700;
    margin: 0.75rem 0 0.5rem 0;
    line-height: 1.375;
    color: #dcddde;
  }
  
  :global(.embed-markdown h2) {
    font-size: 1.25rem;
    font-weight: 700;
    margin: 0.75rem 0 0.5rem 0;
    line-height: 1.375;
    color: #dcddde;
  }
  
  :global(.embed-markdown h3) {
    font-size: 1.125rem;
    font-weight: 600;
    margin: 0.75rem 0 0.5rem 0;
    line-height: 1.375;
    color: #dcddde;
  }
  
  :global(.embed-markdown h4) {
    font-size: 1rem;
    font-weight: 600;
    margin: 0.75rem 0 0.5rem 0;
    line-height: 1.375;
    color: #dcddde;
  }
  
  :global(.embed-markdown h5) {
    font-size: 0.875rem;
    font-weight: 600;
    margin: 0.75rem 0 0.5rem 0;
    line-height: 1.375;
    color: #dcddde;
  }
  
  :global(.embed-markdown h6) {
    font-size: 0.75rem;
    font-weight: 600;
    margin: 0.75rem 0 0.5rem 0;
    line-height: 1.375;
    color: #dcddde;
  }
  
  /* Code blocks */
  :global(.embed-markdown pre) {
    background-color: #202225;
    border: 1px solid #1a1c1f;
    border-radius: 4px;
    padding: 0.5rem;
    margin: 0.5rem 0;
    overflow-x: auto;
  }
  
  :global(.embed-markdown code) {
    background-color: #202225;
    padding: 0.125rem 0.25rem;
    border-radius: 3px;
    font-family: 'Consolas', 'Monaco', monospace;
    font-size: 0.875em;
  }
  
  :global(.embed-markdown pre code) {
    background-color: transparent;
    padding: 0;
  }
  
  /* Lists */
  :global(.embed-markdown ul),
  :global(.embed-markdown ol) {
    margin: 0.5rem 0;
    padding-left: 1.5rem;
  }
  
  :global(.embed-markdown li) {
    margin: 0.25rem 0;
  }
  
  /* Blockquotes */
  :global(.embed-markdown blockquote) {
    border-left: 4px solid #4f545c;
    padding-left: 1rem;
    margin: 0.5rem 0;
    color: #dcddde;
  }
  
  /* Links */
  :global(.embed-markdown a) {
    color: #00aff4;
    text-decoration: none;
  }
  
  :global(.embed-markdown a:hover) {
    text-decoration: underline;
  }
  
  /* Nested elements spacing */
  :global(.embed-markdown p + h1),
  :global(.embed-markdown p + h2),
  :global(.embed-markdown p + h3),
  :global(.embed-markdown p + h4),
  :global(.embed-markdown p + h5),
  :global(.embed-markdown p + h6) {
    margin-top: 1rem;
  }
  
  :global(.embed-markdown h1 + p),
  :global(.embed-markdown h2 + p),
  :global(.embed-markdown h3 + p),
  :global(.embed-markdown h4 + p),
  :global(.embed-markdown h5 + p),
  :global(.embed-markdown h6 + p) {
    margin-top: 0.5rem;
  }
</style>

