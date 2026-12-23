<script lang="ts">
  import type { PageData } from './$types';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Page, PageBody } from '$lib/components/page';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import { Button } from '$lib/components/ui/button';
  import { Plus, Trash2, MoveUp, MoveDown } from 'lucide-svelte';
  import DiscordMentionText from '$lib/components/DiscordMentionText.svelte';
  import MentionResolutionHint from '$lib/components/MentionResolutionHint.svelte';

  let { data }: { data: PageData } = $props();

  // Component types
  type ComponentType = 'button' | 'select' | 'text_input' | 'section' | 'text_display' | 'thumbnail' | 'media_gallery' | 'file' | 'separator' | 'container';
  type ButtonStyle = 'primary' | 'secondary' | 'success' | 'danger' | 'link';
  type SelectMenuType = 'string' | 'user' | 'role' | 'mentionable' | 'channel';
  type TextInputStyle = 'short' | 'paragraph';
  type SeparatorSpacing = 'small' | 'medium' | 'large';

  interface ButtonComponent {
    type: 'button';
    style: ButtonStyle;
    label: string;
    emoji?: string;
    url?: string;
    disabled: boolean;
    custom_id?: string;
  }

  interface SelectOption {
    label: string;
    value: string;
    description?: string;
    emoji?: string;
    default: boolean;
  }

  interface SelectComponent {
    type: 'select';
    selectType: SelectMenuType;
    placeholder: string;
    minValues?: number;
    maxValues?: number;
    disabled: boolean;
    custom_id?: string;
    options?: SelectOption[]; // Only for string select
  }

  interface TextInputComponent {
    type: 'text_input';
    style: TextInputStyle;
    label: string;
    placeholder?: string;
    minLength?: number;
    maxLength?: number;
    required: boolean;
    value?: string;
    custom_id?: string;
  }

  interface SectionComponent {
    type: 'section';
    text?: string; // TextDisplay content (markdown)
    accessory?: 'thumbnail' | 'button' | 'select';
    thumbnailUrl?: string;
    accessoryButton?: ButtonComponent;
    accessorySelect?: SelectComponent;
  }

  interface TextDisplayComponent {
    type: 'text_display';
    text: string; // Markdown content
  }

  interface ThumbnailComponent {
    type: 'thumbnail';
    url: string;
  }

  interface MediaGalleryItem {
    url: string;
    alt?: string;
  }

  interface MediaGalleryComponent {
    type: 'media_gallery';
    items: MediaGalleryItem[];
  }

  interface FileComponent {
    type: 'file';
    url: string;
    filename?: string;
  }

  interface SeparatorComponent {
    type: 'separator';
    spacing: SeparatorSpacing;
    visible: boolean;
  }

  interface ContainerComponent {
    type: 'container';
    children: LayoutComponent[];
  }

  type ActionRowComponent = ButtonComponent | SelectComponent; // TextInput is modal-only
  type LayoutComponent = SectionComponent | TextDisplayComponent | ThumbnailComponent | MediaGalleryComponent | FileComponent | SeparatorComponent | ContainerComponent;
  type Component = ActionRowComponent | LayoutComponent;

  interface ActionRow {
    components: ActionRowComponent[];
  }

  let content = $state('');
  let actionRows = $state<ActionRow[]>([{ components: [] }]);
  let containers = $state<ContainerComponent[]>([{ type: 'container', children: [] }]);

  function addActionRow() {
    if (actionRows.length < 5) {
      actionRows = [...actionRows, { components: [] }];
    }
  }

  function removeActionRow(index: number) {
    actionRows = actionRows.filter((_, i) => i !== index);
    if (actionRows.length === 0) {
      actionRows = [{ components: [] }];
    }
  }

  function addComponent(rowIndex: number, componentType: 'button' | 'select') {
    const row = actionRows[rowIndex];
    
    // Enforce limits: max 5 buttons OR 1 select per row
    if (row.components.some(c => c.type === 'select')) {
      return; // Can't add anything if row already has a select
    }
    if (componentType === 'select' && row.components.length > 0) {
      return; // Can't add select if row already has components
    }
    if (componentType === 'button' && row.components.length >= 5) {
      return; // Max 5 buttons per row
    }

    let newComponent: ActionRowComponent;

    switch (componentType) {
      case 'button':
        newComponent = {
          type: 'button',
          style: 'primary',
          label: '',
          disabled: false,
        };
        break;
      case 'select':
        newComponent = {
          type: 'select',
          selectType: 'string',
          placeholder: 'Choose an option...',
          disabled: false,
          options: [],
        };
        break;
    }

    actionRows = actionRows.map((r, i) =>
      i === rowIndex ? { ...r, components: [...r.components, newComponent] } : r
    );
  }
  
  function canAddComponent(rowIndex: number, componentType: 'button' | 'select'): boolean {
    const row = actionRows[rowIndex];
    
    // Can't add anything if row already has a select
    if (row.components.some(c => c.type === 'select')) {
      return false;
    }
    
    // Can't add select if row already has components
    if (componentType === 'select' && row.components.length > 0) {
      return false;
    }
    
    // Max 5 buttons per row
    if (componentType === 'button' && row.components.length >= 5) {
      return false;
    }
    
    return true;
  }
  
  // Container management functions
  function addContainer() {
    if (containers.length < 10) { // Reasonable limit
      containers = [...containers, { type: 'container', children: [] }];
    }
  }
  
  function removeContainer(index: number) {
    containers = containers.filter((_, i) => i !== index);
    if (containers.length === 0) {
      containers = [{ type: 'container', children: [] }];
    }
  }
  
  function addLayoutComponent(containerIndex: number, componentType: 'section' | 'text_display' | 'thumbnail' | 'media_gallery' | 'file' | 'separator' | 'container') {
    const container = containers[containerIndex];
    
    let newComponent: LayoutComponent;
    
    switch (componentType) {
      case 'section':
        newComponent = {
          type: 'section',
          text: '',
        };
        break;
      case 'text_display':
        newComponent = {
          type: 'text_display',
          text: '',
        };
        break;
      case 'thumbnail':
        newComponent = {
          type: 'thumbnail',
          url: '',
        };
        break;
      case 'media_gallery':
        newComponent = {
          type: 'media_gallery',
          items: [],
        };
        break;
      case 'file':
        newComponent = {
          type: 'file',
          url: '',
        };
        break;
      case 'separator':
        newComponent = {
          type: 'separator',
          spacing: 'medium',
          visible: true,
        };
        break;
      case 'container':
        newComponent = {
          type: 'container',
          children: [],
        };
        break;
    }
    
    containers = containers.map((c, i) =>
      i === containerIndex ? { ...c, children: [...c.children, newComponent] } : c
    );
  }
  
  function removeLayoutComponent(containerIndex: number, componentIndex: number) {
    containers = containers.map((c, i) =>
      i === containerIndex
        ? { ...c, children: c.children.filter((_, ci) => ci !== componentIndex) }
        : c
    );
  }
  
  function updateLayoutComponent(containerIndex: number, componentIndex: number, updates: Partial<LayoutComponent>) {
    containers = containers.map((c, i) =>
      i === containerIndex
        ? {
            ...c,
            children: c.children.map((child, ci) => (ci === componentIndex ? { ...child, ...updates } : child)),
          }
        : c
    );
  }
  
  function addMediaGalleryItem(containerIndex: number, componentIndex: number) {
    const component = containers[containerIndex].children[componentIndex] as MediaGalleryComponent;
    if (component.type !== 'media_gallery') return;
    if (component.items.length >= 16) return; // Max 16 items in media gallery
    
    containers = containers.map((c, i) =>
      i === containerIndex
        ? {
            ...c,
            children: c.children.map((child, ci) =>
              ci === componentIndex && child.type === 'media_gallery'
                ? { ...child, items: [...child.items, { url: '' }] }
                : child
            ),
          }
        : c
    );
  }
  
  function removeMediaGalleryItem(containerIndex: number, componentIndex: number, itemIndex: number) {
    const component = containers[containerIndex].children[componentIndex] as MediaGalleryComponent;
    if (component.type !== 'media_gallery') return;
    
    containers = containers.map((c, i) =>
      i === containerIndex
        ? {
            ...c,
            children: c.children.map((child, ci) =>
              ci === componentIndex && child.type === 'media_gallery'
                ? { ...child, items: child.items.filter((_, ii) => ii !== itemIndex) }
                : child
            ),
          }
        : c
    );
  }
  
  function updateMediaGalleryItem(containerIndex: number, componentIndex: number, itemIndex: number, updates: Partial<MediaGalleryItem>) {
    const component = containers[containerIndex].children[componentIndex] as MediaGalleryComponent;
    if (component.type !== 'media_gallery') return;
    
    containers = containers.map((c, i) =>
      i === containerIndex
        ? {
            ...c,
            children: c.children.map((child, ci) =>
              ci === componentIndex && child.type === 'media_gallery'
                ? {
                    ...child,
                    items: child.items.map((item, ii) => (ii === itemIndex ? { ...item, ...updates } : item)),
                  }
                : child
            ),
          }
        : c
    );
  }

  function removeComponent(rowIndex: number, componentIndex: number) {
    actionRows = actionRows.map((r, i) =>
      i === rowIndex
        ? { ...r, components: r.components.filter((_, ci) => ci !== componentIndex) }
        : r
    );
  }

  function updateComponent(rowIndex: number, componentIndex: number, updates: Partial<ActionRowComponent>) {
    actionRows = actionRows.map((r, i) =>
      i === rowIndex
        ? {
            ...r,
            components: r.components.map((c, ci) => (ci === componentIndex ? { ...c, ...updates } : c)),
          }
        : r
    );
  }

  function addSelectOption(rowIndex: number, componentIndex: number) {
    const component = actionRows[rowIndex].components[componentIndex] as SelectComponent;
    if (!component.options) return;
    if (component.options.length >= 25) return; // Max 25 options

    const newOption: SelectOption = {
      label: '',
      value: '',
      default: false,
    };

    updateComponent(rowIndex, componentIndex, {
      options: [...component.options, newOption],
    });
  }

  function removeSelectOption(rowIndex: number, componentIndex: number, optionIndex: number) {
    const component = actionRows[rowIndex].components[componentIndex] as SelectComponent;
    if (!component.options) return;

    updateComponent(rowIndex, componentIndex, {
      options: component.options.filter((_, i) => i !== optionIndex),
    });
  }

  function updateSelectOption(
    rowIndex: number,
    componentIndex: number,
    optionIndex: number,
    updates: Partial<SelectOption>
  ) {
    const component = actionRows[rowIndex].components[componentIndex] as SelectComponent;
    if (!component.options) return;

    updateComponent(rowIndex, componentIndex, {
      options: component.options.map((opt, i) => (i === optionIndex ? { ...opt, ...updates } : opt)),
    });
  }

  function moveRow(index: number, direction: 'up' | 'down') {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === actionRows.length - 1) return;

    const newRows = [...actionRows];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    [newRows[index], newRows[targetIndex]] = [newRows[targetIndex], newRows[index]];
    actionRows = newRows;
  }

  function getButtonStyleClass(style: ButtonStyle): string {
    switch (style) {
      case 'primary':
        return 'bg-[#5865F2] hover:bg-[#4752C4] text-white';
      case 'secondary':
        return 'bg-[#4f545c] hover:bg-[#5d6269] text-white';
      case 'success':
        return 'bg-[#57F287] hover:bg-[#43d87a] text-white';
      case 'danger':
        return 'bg-[#ED4245] hover:bg-[#c03537] text-white';
      case 'link':
        return 'bg-transparent text-[#00aff4] hover:underline';
      default:
        return 'bg-[#5865F2] hover:bg-[#4752C4] text-white';
    }
  }
</script>

<svelte:head>
  <title>Component Builder - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
</svelte:head>

<Page>
  <PageBody width="wide">
  <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
    <!-- Editor Panel -->
    <div class="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Message Content</CardTitle>
        </CardHeader>
        <CardContent>
          <div>
            <Label for="content">Content</Label>
            <Textarea
              id="content"
              bind:value={content}
              mentionAutocomplete={{ serverId: data.serverId }}
              placeholder="Enter message content here..."
              maxlength={2000}
              rows={4}
            />
            <p class="text-xs text-muted-foreground mt-1">{content.length}/2000</p>
            <MentionResolutionHint content={content} serverId={data.serverId} />
          </div>
        </CardContent>
      </Card>

      {#each actionRows as row, rowIndex}
        <Card>
          <CardHeader>
            <div class="flex items-center justify-between">
              <CardTitle>Action Row {rowIndex + 1}</CardTitle>
              <div class="flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onclick={() => moveRow(rowIndex, 'up')}
                  disabled={rowIndex === 0}
                >
                  <MoveUp class="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onclick={() => moveRow(rowIndex, 'down')}
                  disabled={rowIndex === actionRows.length - 1}
                >
                  <MoveDown class="h-4 w-4" />
                </Button>
                {#if actionRows.length > 1}
                  <Button variant="ghost" size="sm" onclick={() => removeActionRow(rowIndex)}>
                    <Trash2 class="h-4 w-4" />
                  </Button>
                {/if}
              </div>
            </div>
            <CardDescription>
              {#if row.components.some(c => c.type === 'select')}
                Select menu (max 1 select per row, no buttons allowed)
              {:else}
                {row.components.length}/5 buttons (max 5 buttons per row, or 1 select)
              {/if}
            </CardDescription>
          </CardHeader>
          <CardContent class="space-y-4">
            {#each row.components as component, componentIndex}
              <div class="border rounded-lg p-4 space-y-3">
                <div class="flex items-center justify-between">
                  <span class="text-sm font-medium capitalize">
                    {component.type === 'select' ? `${component.selectType} select` : component.type}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onclick={() => removeComponent(rowIndex, componentIndex)}
                  >
                    <Trash2 class="h-4 w-4" />
                  </Button>
                </div>

                <!-- Button Component Editor -->
                {#if component.type === 'button'}
                  <div class="space-y-3">
                    <div>
                      <Label>Style</Label>
                      <select
                        value={component.style}
                        onchange={(e) =>
                          updateComponent(rowIndex, componentIndex, {
                            style: e.currentTarget.value as ButtonStyle,
                          })
                        }
                        class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      >
                        <option value="primary">Primary (Blurple)</option>
                        <option value="secondary">Secondary (Gray)</option>
                        <option value="success">Success (Green)</option>
                        <option value="danger">Danger (Red)</option>
                        <option value="link">Link</option>
                      </select>
                    </div>
                    <div>
                      <Label>Label</Label>
                      <Input
                        value={component.label}
                        oninput={(e) =>
                          updateComponent(rowIndex, componentIndex, { label: e.currentTarget.value })
                        }
                        placeholder="Button label"
                        maxlength={80}
                      />
                    </div>
                    {#if component.style === 'link'}
                      <div>
                        <Label>URL</Label>
                        <Input
                          value={component.url || ''}
                          oninput={(e) =>
                            updateComponent(rowIndex, componentIndex, { url: e.currentTarget.value })
                          }
                          type="url"
                          placeholder="https://..."
                        />
                        <MentionResolutionHint content={layoutComponent.text || ''} serverId={data.serverId} />
                      </div>
                    {:else}
                      <div>
                        <Label>Custom ID (optional)</Label>
                        <Input
                          value={component.custom_id || ''}
                          oninput={(e) =>
                            updateComponent(rowIndex, componentIndex, {
                              custom_id: e.currentTarget.value || undefined,
                            })
                          }
                          placeholder="custom_id"
                          maxlength={100}
                        />
                      </div>
                    {/if}
                    <div>
                      <Label>Emoji (optional)</Label>
                      <Input
                        value={component.emoji || ''}
                        oninput={(e) =>
                          updateComponent(rowIndex, componentIndex, { emoji: e.currentTarget.value || undefined })
                        }
                        placeholder="😀 or :smile:"
                        maxlength={100}
                      />
                    </div>
                    <div>
                      <label class="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={component.disabled}
                          onchange={(e) =>
                            updateComponent(rowIndex, componentIndex, { disabled: e.currentTarget.checked })
                          }
                          class="rounded"
                        />
                        <span>Disabled</span>
                      </label>
                    </div>
                  </div>
                {/if}

                <!-- Select Component Editor -->
                {#if component.type === 'select'}
                  <div class="space-y-3">
                    <div>
                      <Label>Select Type</Label>
                      <select
                        value={component.selectType}
                        onchange={(e) =>
                          updateComponent(rowIndex, componentIndex, {
                            selectType: e.currentTarget.value as SelectMenuType,
                          })
                        }
                        class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      >
                        <option value="string">String (Dropdown)</option>
                        <option value="user">User</option>
                        <option value="role">Role</option>
                        <option value="mentionable">Mentionable</option>
                        <option value="channel">Channel</option>
                      </select>
                    </div>
                    <div>
                      <Label>Placeholder</Label>
                      <Input
                        value={component.placeholder}
                        oninput={(e) =>
                          updateComponent(rowIndex, componentIndex, { placeholder: e.currentTarget.value })
                        }
                        placeholder="Choose an option..."
                        maxlength={150}
                      />
                    </div>
                    {#if component.selectType === 'string'}
                      <div>
                        <Label>Min Values</Label>
                        <Input
                          type="number"
                          value={component.minValues?.toString() || ''}
                          oninput={(e) =>
                            updateComponent(rowIndex, componentIndex, {
                              minValues: e.currentTarget.value ? parseInt(e.currentTarget.value) : undefined,
                            })
                          }
                          min="0"
                          max="25"
                          placeholder="0"
                        />
                      </div>
                      <div>
                        <Label>Max Values</Label>
                        <Input
                          type="number"
                          value={component.maxValues?.toString() || ''}
                          oninput={(e) =>
                            updateComponent(rowIndex, componentIndex, {
                              maxValues: e.currentTarget.value ? parseInt(e.currentTarget.value) : undefined,
                            })
                          }
                          min="1"
                          max="25"
                          placeholder="1"
                        />
                      </div>
                      <div>
                        <Label>Options</Label>
                        {#if component.options && component.options.length > 0}
                          <div class="space-y-2">
                            {#each component.options as option, optionIndex}
                              <div class="border rounded p-2 space-y-2">
                                <div class="flex items-center justify-between">
                                  <span class="text-xs font-medium">Option {optionIndex + 1}</span>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onclick={() => removeSelectOption(rowIndex, componentIndex, optionIndex)}
                                  >
                                    <Trash2 class="h-3 w-3" />
                                  </Button>
                                </div>
                                <Input
                                  value={option.label}
                                  oninput={(e) =>
                                    updateSelectOption(rowIndex, componentIndex, optionIndex, {
                                      label: e.currentTarget.value,
                                    })
                                  }
                                  placeholder="Label"
                                  maxlength={100}
                                />
                                <Input
                                  value={option.value}
                                  oninput={(e) =>
                                    updateSelectOption(rowIndex, componentIndex, optionIndex, {
                                      value: e.currentTarget.value,
                                    })
                                  }
                                  placeholder="Value"
                                  maxlength={100}
                                />
                                <Input
                                  value={option.description || ''}
                                  oninput={(e) =>
                                    updateSelectOption(rowIndex, componentIndex, optionIndex, {
                                      description: e.currentTarget.value || undefined,
                                    })
                                  }
                                  placeholder="Description (optional)"
                                  maxlength={100}
                                />
                                <label class="flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={option.default}
                                    onchange={(e) =>
                                      updateSelectOption(rowIndex, componentIndex, optionIndex, {
                                        default: e.currentTarget.checked,
                                      })
                                    }
                                    class="rounded"
                                  />
                                  <span class="text-xs">Default</span>
                                </label>
                              </div>
                            {/each}
                          </div>
                        {/if}
                        {#if !component.options || component.options.length < 25}
                          <Button
                            variant="outline"
                            size="sm"
                            onclick={() => addSelectOption(rowIndex, componentIndex)}
                            class="w-full mt-2"
                          >
                            <Plus class="h-4 w-4 mr-2" />
                            Add Option
                          </Button>
                        {/if}
                      </div>
                    {/if}
                    <div>
                      <Label>Custom ID</Label>
                      <Input
                        value={component.custom_id || ''}
                        oninput={(e) =>
                          updateComponent(rowIndex, componentIndex, {
                            custom_id: e.currentTarget.value || undefined,
                          })
                        }
                        placeholder="custom_id"
                        maxlength={100}
                      />
                    </div>
                    <div>
                      <label class="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={component.disabled}
                          onchange={(e) =>
                            updateComponent(rowIndex, componentIndex, { disabled: e.currentTarget.checked })
                          }
                          class="rounded"
                        />
                        <span>Disabled</span>
                      </label>
                    </div>
                  </div>
                {/if}

              </div>
            {/each}

            {#if canAddComponent(rowIndex, 'button') || canAddComponent(rowIndex, 'select')}
              <div class="flex gap-2">
                <Button
                  variant="outline"
                  onclick={() => addComponent(rowIndex, 'button')}
                  disabled={!canAddComponent(rowIndex, 'button')}
                  class="flex-1"
                >
                  <Plus class="h-4 w-4 mr-2" />
                  Button
                </Button>
                <Button
                  variant="outline"
                  onclick={() => addComponent(rowIndex, 'select')}
                  disabled={!canAddComponent(rowIndex, 'select')}
                  class="flex-1"
                >
                  <Plus class="h-4 w-4 mr-2" />
                  Select
                </Button>
              </div>
            {/if}
          </CardContent>
        </Card>
      {/each}

      {#if actionRows.length < 5}
        <Button variant="outline" onclick={addActionRow} class="w-full">
          <Plus class="h-4 w-4 mr-2" />
          Add Action Row
        </Button>
      {/if}

      <!-- Container Section -->
      <div class="mt-8">
        <div class="mb-4">
          <h2 class="font-serif text-base font-semibold text-foreground">Containers (Layout Components)</h2>
        </div>

        {#each containers as container, containerIndex}
          <Card class="mb-4">
            <CardHeader>
              <div class="flex items-center justify-between">
                <CardTitle>Container {containerIndex + 1}</CardTitle>
                {#if containers.length > 1}
                  <Button variant="ghost" size="sm" onclick={() => removeContainer(containerIndex)}>
                    <Trash2 class="h-4 w-4" />
                  </Button>
                {/if}
              </div>
            </CardHeader>
            <CardContent class="space-y-4">
              {#each container.children as layoutComponent, layoutIndex}
                <div class="border rounded-lg p-4 space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-sm font-medium capitalize">
                      {layoutComponent.type === 'text_display' ? 'Text Display' : layoutComponent.type === 'media_gallery' ? 'Media Gallery' : layoutComponent.type}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onclick={() => removeLayoutComponent(containerIndex, layoutIndex)}
                    >
                      <Trash2 class="h-4 w-4" />
                    </Button>
                  </div>

                  <!-- Section Component Editor -->
                  {#if layoutComponent.type === 'section'}
                    <div class="space-y-3">
                      <div>
                        <Label>Text (Markdown)</Label>
                        <Textarea
                          value={layoutComponent.text || ''}
                          mentionAutocomplete={{ serverId: data.serverId }}
                          oninput={(e) =>
                            updateLayoutComponent(containerIndex, layoutIndex, { text: e.currentTarget.value })
                          }
                          placeholder="Section text (markdown supported)"
                          rows={3}
                        />
                      </div>
                      <div>
                        <Label>Accessory Type</Label>
                        <select
                          value={layoutComponent.accessory || ''}
                          onchange={(e) =>
                            updateLayoutComponent(containerIndex, layoutIndex, {
                              accessory: e.currentTarget.value || undefined,
                            })
                          }
                          class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        >
                          <option value="">None</option>
                          <option value="thumbnail">Thumbnail</option>
                          <option value="button">Button</option>
                          <option value="select">Select</option>
                        </select>
                      </div>
                      {#if layoutComponent.accessory === 'thumbnail'}
                        <div>
                          <Label>Thumbnail URL</Label>
                          <Input
                            value={layoutComponent.thumbnailUrl || ''}
                            oninput={(e) =>
                              updateLayoutComponent(containerIndex, layoutIndex, {
                                thumbnailUrl: e.currentTarget.value || undefined,
                              })
                            }
                            type="url"
                            placeholder="https://..."
                          />
                        </div>
                      {/if}
                    </div>
                  {/if}

                  <!-- Text Display Component Editor -->
                  {#if layoutComponent.type === 'text_display'}
                    <div>
                      <Label>Text (Markdown)</Label>
                      <Textarea
                        value={layoutComponent.text}
                        mentionAutocomplete={{ serverId: data.serverId }}
                        oninput={(e) =>
                          updateLayoutComponent(containerIndex, layoutIndex, { text: e.currentTarget.value })
                        }
                        placeholder="Markdown text content"
                        rows={4}
                      />
                      <p class="text-xs text-muted-foreground mt-1">Supports Discord markdown formatting</p>
                      <MentionResolutionHint content={layoutComponent.text || ''} serverId={data.serverId} />
                    </div>
                  {/if}

                  <!-- Thumbnail Component Editor -->
                  {#if layoutComponent.type === 'thumbnail'}
                    <div>
                      <Label>Image URL</Label>
                      <Input
                        value={layoutComponent.url}
                        oninput={(e) =>
                          updateLayoutComponent(containerIndex, layoutIndex, { url: e.currentTarget.value })
                        }
                        type="url"
                        placeholder="https://..."
                      />
                    </div>
                  {/if}

                  <!-- Media Gallery Component Editor -->
                  {#if layoutComponent.type === 'media_gallery'}
                    <div class="space-y-3">
                      <div>
                        <Label>Gallery Items (max 16)</Label>
                        {#if layoutComponent.items.length > 0}
                          <div class="space-y-2">
                            {#each layoutComponent.items as item, itemIndex}
                              <div class="border rounded p-2 space-y-2">
                                <div class="flex items-center justify-between">
                                  <span class="text-xs font-medium">Item {itemIndex + 1}</span>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onclick={() => removeMediaGalleryItem(containerIndex, layoutIndex, itemIndex)}
                                  >
                                    <Trash2 class="h-3 w-3" />
                                  </Button>
                                </div>
                                <Input
                                  value={item.url}
                                  oninput={(e) =>
                                    updateMediaGalleryItem(containerIndex, layoutIndex, itemIndex, {
                                      url: e.currentTarget.value,
                                    })
                                  }
                                  type="url"
                                  placeholder="Image URL"
                                />
                                <Input
                                  value={item.alt || ''}
                                  oninput={(e) =>
                                    updateMediaGalleryItem(containerIndex, layoutIndex, itemIndex, {
                                      alt: e.currentTarget.value || undefined,
                                    })
                                  }
                                  placeholder="Alt text (optional)"
                                />
                              </div>
                            {/each}
                          </div>
                        {/if}
                        {#if layoutComponent.items.length < 16}
                          <Button
                            variant="outline"
                            size="sm"
                            onclick={() => addMediaGalleryItem(containerIndex, layoutIndex)}
                            class="w-full mt-2"
                          >
                            <Plus class="h-4 w-4 mr-2" />
                            Add Item
                          </Button>
                        {/if}
                      </div>
                    </div>
                  {/if}

                  <!-- File Component Editor -->
                  {#if layoutComponent.type === 'file'}
                    <div class="space-y-3">
                      <div>
                        <Label>File URL</Label>
                        <Input
                          value={layoutComponent.url}
                          oninput={(e) =>
                            updateLayoutComponent(containerIndex, layoutIndex, { url: e.currentTarget.value })
                          }
                          type="url"
                          placeholder="https://..."
                        />
                      </div>
                      <div>
                        <Label>Filename (optional)</Label>
                        <Input
                          value={layoutComponent.filename || ''}
                          oninput={(e) =>
                            updateLayoutComponent(containerIndex, layoutIndex, {
                              filename: e.currentTarget.value || undefined,
                            })
                          }
                          placeholder="example.pdf"
                        />
                      </div>
                    </div>
                  {/if}

                  <!-- Separator Component Editor -->
                  {#if layoutComponent.type === 'separator'}
                    <div class="space-y-3">
                      <div>
                        <Label>Spacing</Label>
                        <select
                          value={layoutComponent.spacing}
                          onchange={(e) =>
                            updateLayoutComponent(containerIndex, layoutIndex, {
                              spacing: e.currentTarget.value as SeparatorSpacing,
                            })
                          }
                          class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        >
                          <option value="small">Small</option>
                          <option value="medium">Medium</option>
                          <option value="large">Large</option>
                        </select>
                      </div>
                      <div>
                        <label class="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={layoutComponent.visible}
                            onchange={(e) =>
                              updateLayoutComponent(containerIndex, layoutIndex, {
                                visible: e.currentTarget.checked,
                              })
                            }
                            class="rounded"
                          />
                          <span>Visible (divider line)</span>
                        </label>
                      </div>
                    </div>
                  {/if}

                  <!-- Nested Container Editor -->
                  {#if layoutComponent.type === 'container'}
                    <div class="text-sm text-muted-foreground">
                      Nested containers are supported. Edit nested containers by adding layout components here.
                    </div>
                  {/if}
                </div>
              {/each}

              <div class="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onclick={() => addLayoutComponent(containerIndex, 'text_display')}
                >
                  <Plus class="h-4 w-4 mr-2" />
                  Text Display
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onclick={() => addLayoutComponent(containerIndex, 'section')}
                >
                  <Plus class="h-4 w-4 mr-2" />
                  Section
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onclick={() => addLayoutComponent(containerIndex, 'thumbnail')}
                >
                  <Plus class="h-4 w-4 mr-2" />
                  Thumbnail
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onclick={() => addLayoutComponent(containerIndex, 'media_gallery')}
                >
                  <Plus class="h-4 w-4 mr-2" />
                  Media Gallery
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onclick={() => addLayoutComponent(containerIndex, 'file')}
                >
                  <Plus class="h-4 w-4 mr-2" />
                  File
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onclick={() => addLayoutComponent(containerIndex, 'separator')}
                >
                  <Plus class="h-4 w-4 mr-2" />
                  Separator
                </Button>
              </div>
            </CardContent>
          </Card>
        {/each}

        <Button variant="outline" onclick={addContainer} class="w-full">
          <Plus class="h-4 w-4 mr-2" />
          Add Container
        </Button>
      </div>
    </div>

    <!-- Preview Panel -->
    <div class="lg:sticky lg:top-6 h-fit">
      <Card>
        <CardHeader>
          <CardTitle>Preview</CardTitle>
          <CardDescription>Real-time Discord message preview</CardDescription>
        </CardHeader>
        <CardContent>
          <div class="bg-[#2f3136] rounded p-4 font-sans text-[0.9375rem] leading-[1.375rem]">
            <!-- Discord Message Container -->
            <div class="text-[#dcddde]">
              <!-- Message Content -->
              {#if content}
                <DiscordMentionText content={content} class="mb-2 whitespace-pre-wrap break-words" />
              {/if}

              <!-- Containers (Layout Components) -->
              {#each containers as container}
                {#if container.children.length > 0}
                  <div class="space-y-2 mb-4">
                    {#each container.children as layoutComponent}
                      <!-- Text Display Preview -->
                      {#if layoutComponent.type === 'text_display'}
                        <DiscordMentionText content={layoutComponent.text} class="text-[#dcddde] whitespace-pre-wrap break-words" />
                      {/if}

                      <!-- Section Preview -->
                      {#if layoutComponent.type === 'section'}
                        <div class="flex items-start gap-3">
                          {#if layoutComponent.text}
                            <DiscordMentionText content={layoutComponent.text} class="flex-1 text-[#dcddde] whitespace-pre-wrap break-words" />
                          {/if}
                          {#if layoutComponent.accessory === 'thumbnail' && layoutComponent.thumbnailUrl}
                            <img
                              src={layoutComponent.thumbnailUrl}
                              alt=""
                              class="w-16 h-16 rounded object-cover"
                              onerror={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          {/if}
                        </div>
                      {/if}

                      <!-- Thumbnail Preview -->
                      {#if layoutComponent.type === 'thumbnail'}
                        <div>
                          <img
                            src={layoutComponent.url}
                            alt=""
                            class="w-16 h-16 rounded object-cover"
                            onerror={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        </div>
                      {/if}

                      <!-- Media Gallery Preview -->
                      {#if layoutComponent.type === 'media_gallery'}
                        <div class="grid grid-cols-2 gap-2">
                          {#each layoutComponent.items as item}
                            <img
                              src={item.url}
                              alt={item.alt || ''}
                              class="rounded object-cover w-full aspect-square"
                              onerror={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          {/each}
                        </div>
                      {/if}

                      <!-- File Preview -->
                      {#if layoutComponent.type === 'file'}
                        <div class="flex items-center gap-2 p-2 bg-[#1e2124] rounded border border-[#1e2124]">
                          <svg class="w-5 h-5 text-[#72767d]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              stroke-width="2"
                              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                            />
                          </svg>
                          <div class="flex-1 min-w-0">
                            <div class="text-[#dcddde] text-sm truncate">
                              {layoutComponent.filename || 'File'}
                            </div>
                          </div>
                        </div>
                      {/if}

                      <!-- Separator Preview -->
                      {#if layoutComponent.type === 'separator'}
                        <div
                          class={layoutComponent.visible ? 'border-t border-[#40444b]' : ''}
                          style="padding-top: {layoutComponent.spacing === 'small' ? '0.5rem' : layoutComponent.spacing === 'large' ? '1.5rem' : '1rem'}; padding-bottom: {layoutComponent.spacing === 'small' ? '0.5rem' : layoutComponent.spacing === 'large' ? '1.5rem' : '1rem'}"
                        ></div>
                      {/if}
                    {/each}
                  </div>
                {/if}
              {/each}

              <!-- Action Rows (Interactive Components) -->
              {#if actionRows.some((row) => row.components.length > 0)}
                <div class="space-y-2">
                  {#each actionRows as row}
                    {#if row.components.length > 0}
                      <div class="flex flex-wrap gap-2">
                        {#each row.components as component}
                          <!-- Button Preview -->
                          {#if component.type === 'button'}
                            <button
                              class="px-4 py-2 rounded text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed {getButtonStyleClass(component.style)}"
                              disabled={component.disabled}
                              onclick={() => {
                                if (component.style === 'link' && component.url) {
                                  window.open(component.url, '_blank');
                                }
                              }}
                            >
                              {#if component.emoji}
                                <span class="mr-1">{component.emoji}</span>
                              {/if}
                              {component.label || 'Button'}
                            </button>
                          {/if}

                          <!-- Select Menu Preview -->
                          {#if component.type === 'select'}
                            <select
                              class="px-3 py-2 rounded bg-[#1e2124] border border-[#1e2124] text-[#dcddde] text-sm min-w-[150px] disabled:opacity-50 disabled:cursor-not-allowed"
                              disabled={component.disabled}
                            >
                              <option value="" disabled selected>{component.placeholder || 'Choose an option...'}</option>
                              {#if component.selectType === 'string' && component.options}
                                {#each component.options as option}
                                  <option value={option.value}>{option.label}</option>
                                {/each}
                              {:else}
                                <option disabled>
                                  {component.selectType === 'user'
                                    ? 'Select a user'
                                    : component.selectType === 'role'
                                      ? 'Select a role'
                                      : component.selectType === 'mentionable'
                                        ? 'Select a user or role'
                                        : 'Select a channel'}
                                </option>
                              {/if}
                            </select>
                          {/if}

                        {/each}
                      </div>
                    {/if}
                  {/each}
                </div>
              {/if}

              {#if !content && containers.every(c => c.children.length === 0) && actionRows.every(r => r.components.length === 0)}
                <div class="text-[#72767d] italic">Add content or components to see the preview</div>
              {/if}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
  </PageBody>
</Page>
