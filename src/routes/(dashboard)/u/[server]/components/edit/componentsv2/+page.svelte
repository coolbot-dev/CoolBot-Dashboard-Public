<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import type { PageData } from './$types';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Page, PageToolbar, PageBody, PageState, Callout } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import DiscordEntityPicker, { type DiscordEntityOption } from '$lib/components/ui/DiscordEntityPicker.svelte';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Plus, Trash2, ChevronUp, ChevronDown, Save, Check, AlertCircle, ArrowLeft, GripVertical } from 'lucide-svelte';
  import ComponentsV2Preview from '$lib/components/previews/ComponentsV2Preview.svelte';

  let { data }: { data: PageData } = $props();

  // Component types (matching the existing components page structure)
  type ButtonStyle = 'primary' | 'secondary' | 'success' | 'danger' | 'link';
  type SelectMenuType = 'string' | 'user' | 'role' | 'mentionable' | 'channel';
  type SeparatorSpacing = 'small' | 'large';

  interface ButtonComponent {
    type: 'button';
    style: ButtonStyle;
    label: string;
    emoji?: string;
    url?: string;
    disabled: boolean;
    customId?: string;
  }

  interface SelectOption {
    label: string;
    value: string;
    description?: string;
    emoji?: string;
    defaultOption?: boolean;
  }

  interface SelectComponent {
    type: 'select';
    selectType: SelectMenuType;
    placeholder: string;
    minValues?: number;
    maxValues?: number;
    disabled: boolean;
    customId?: string;
    options?: SelectOption[];
  }

  interface TextDisplayComponent {
    type: 'text_display';
    text: string;
  }

  interface MediaGalleryItem {
    url: string;
    alt?: string;
  }

  interface MediaGalleryComponent {
    type: 'media_gallery';
    items: MediaGalleryItem[];
  }

  interface SeparatorComponent {
    type: 'separator';
    spacing: SeparatorSpacing;
    visible: boolean;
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

  type LayoutComponent = TextDisplayComponent | SectionComponent | ThumbnailComponent | MediaGalleryComponent | SeparatorComponent;

  interface ContainerComponent {
    type: 'container';
    children: LayoutComponent[];
  }

  // Action row interfaces
  type ButtonActionType = 'add_role_self' | 'remove_role_self' | 'toggle_role_self' | 
                          'add_role' | 'remove_role' | 'kick_user' | 'timeout_user';

  interface ButtonActionConfig {
    rolesToAdd?: string[];
    rolesToRemove?: string[];
    roleToToggle?: string;
    requiredRole?: string;
    dmMessage?: string;
    messageContent?: string;
    timeoutDuration?: number;
  }

  interface ActionButtonComponent extends ButtonComponent {
    action?: ButtonActionType;
    actionConfig?: ButtonActionConfig;
  }

  interface EntitySelectComponent {
    type: 'entity_select';
    entityType: 'user' | 'role';
    placeholder: string;
    minValues?: number;
    maxValues?: number;
    disabled: boolean;
    customId?: string;
    actionButtons?: ActionButtonComponent[];
    requiredRole?: string;
    allowedRoles?: string[]; // For role selects: list of role IDs that can be selected
  }

  type ActionRowComponent = ActionButtonComponent | EntitySelectComponent;

  interface ActionRow {
    components: ActionRowComponent[];
  }

  // Unified item type for mixed list
  type UnifiedItem = 
    | { type: 'layout'; component: LayoutComponent; index: number }
    | { type: 'actionRow'; row: ActionRow; index: number };

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const componentsV2Id = $derived(data.componentsV2Id);
  const isCreate = $derived(data.isCreate);
  const basePath = $derived(`/u/${serverId}/components`);

  let title = $state('');
  let container = $state<ContainerComponent>({ type: 'container', children: [] });
  let actionRows = $state<ActionRow[]>([]);
  let expandedActionRows = $state<Set<number>>(new Set());
  
  // Track unified order: array of { type: 'layout' | 'actionRow', id: string }
  // This allows action rows to be interleaved with container components
  let unifiedOrder = $state<Array<{ type: 'layout' | 'actionRow'; id: string }>>([]);
  
  // Roles for configuration modals
  let allRoles = $state<any[]>(data.roles || []);
  // Filter out managed roles and @everyone role (cannot be assigned/removed)
  let roles = $derived(allRoles.filter(role => {
    // Exclude @everyone role (role ID matches server ID)
    if (role.object_id === serverId) {
      return false;
    }
    // Exclude managed roles (roles managed by bots/integrations)
    if (role.managed === true) {
      return false;
    }
    return true;
  }));
  let rolePickerOptions = $derived<DiscordEntityOption[]>(
    roles.map((role: any) => ({
      id: String(role.object_id ?? role.id ?? ''),
      label: String(role.object_name ?? role.name ?? ''),
      color: role.object_color ?? role.colorRaw ?? role.color ?? null,
      kind: 'role'
    }))
  );
  
  // Store loaded ComponentsV2 data for comparison
  let loadedComponentsV2: any = $state(null);
  let loadedLastUpdated: number | null = $state(null);
  
  let loading = $state(false);
  let saving = $state(false);
  let error = $state<string | null>(null);
  let imageErrors = $state<Set<string>>(new Set());
  
  // Save status tracking (like compboards)
  let saveStatus: 'saved' | 'not-saved' | 'saving' = $state('saved');
  let lastSaveTime: Date | null = $state(null);
  let isInitialLoad = $state(true);

  // Helper to mark as having unsaved changes
  function markUnsaved() {
    if (!isInitialLoad && saveStatus === 'saved') {
      saveStatus = 'not-saved';
    }
  }

  // Format save status text
  let saveStatusText = $derived(
    saveStatus === 'saving'
      ? 'Saving...'
      : saveStatus === 'saved' && lastSaveTime
      ? `Saved: ${lastSaveTime.toLocaleTimeString()}`
      : saveStatus === 'saved'
      ? 'No changes made'
      : saveStatus === 'not-saved'
      ? 'Pending changes'
      : 'No changes made'
  );

  // Note: Markdown rendering is now handled by ComponentsV2Preview component

  // Load existing ComponentsV2 message
  async function loadComponentsV2() {
    if (isCreate) {
      isInitialLoad = false;
      imageErrors = new Set();
      return;
    }
    
    loading = true;
    error = null;
    imageErrors = new Set(); // Clear any previous image errors
    try {
      const response = await fetch(`/api/componentsv2?path=/componentsv2/${componentsV2Id}`);
      if (!response.ok) {
        throw new Error('Failed to load ComponentsV2 message');
      }
      const result = await response.json();
      const componentsV2 = result;
      
      // Store loaded ComponentsV2 data for comparison
      loadedComponentsV2 = componentsV2;
      loadedLastUpdated = componentsV2.lastUpdated || null;
      
      // Populate form fields
      title = componentsV2.title || '';
      
      // Helper to sanitize text - remove Svelte/JavaScript code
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
          console.warn('[ComponentsV2] Filtered out code from text:', text.substring(0, 100));
          return '';
        }
        return text;
      }

      // Map container - convert backend structure to frontend structure
      const backendContainer = componentsV2.container || { children: [] };
      container = {
        type: 'container',
        children: (backendContainer.children || []).map((child: any) => {
          if (child.type === 'text_display') {
            return { type: 'text_display', text: sanitizeText(child.text) };
          } else if (child.type === 'section') {
            return {
              type: 'section',
              text: sanitizeText(child.text),
              thumbnailUrl: child.thumbnailUrl || undefined
            };
          } else if (child.type === 'thumbnail') {
            return {
              type: 'thumbnail',
              url: child.thumbnailUrl || ''
            };
          } else if (child.type === 'media_gallery') {
            return {
              type: 'media_gallery',
              items: (child.mediaItems || []).map((item: any) => ({
                url: item.url || '',
                alt: item.alt || undefined
              }))
            };
          } else if (child.type === 'separator') {
            return {
              type: 'separator',
              spacing: child.separatorSpacing || 'small',
              visible: true
            };
          }
          return null;
        }).filter((c: any) => c !== null)
      };
      
      if (!container.children) {
        container.children = [];
      }
      
      // Load action rows
      // Backend structure: ActionRowData has separate buttons and entitySelects arrays
      const backendActionRows = componentsV2.actionRows || [];
      actionRows = backendActionRows.map((row: any) => {
        const components: ActionRowComponent[] = [];
        
        // Load buttons
        if (row.buttons && Array.isArray(row.buttons)) {
          for (const btn of row.buttons) {
            components.push({
              type: 'button',
              style: btn.style || 'primary',
              label: btn.label || '',
              emoji: btn.emoji || undefined,
              url: btn.url || undefined,
              disabled: btn.disabled || false,
              customId: btn.customId || undefined,
              action: btn.actionType || undefined,
              actionConfig: btn.config ? {
                rolesToAdd: btn.config.rolesToAdd || undefined,
                rolesToRemove: btn.config.rolesToRemove || undefined,
                roleToToggle: btn.config.roleToToggle || undefined,
                requiredRole: btn.config.requiredRole || undefined,
                dmMessage: btn.config.dmMessage || undefined,
                messageContent: btn.config.messageContent || undefined,
                timeoutDuration: btn.config.timeoutDuration || undefined
              } : undefined
            });
          }
        }
        
        // Load entity selects
        if (row.entitySelects && Array.isArray(row.entitySelects)) {
          for (const es of row.entitySelects) {
            components.push({
              type: 'entity_select',
              entityType: es.entityType || 'user',
              placeholder: es.placeholder || '',
              minValues: es.minValues || undefined,
              maxValues: es.maxValues || undefined,
              disabled: es.disabled || false,
              customId: es.customId || undefined,
              actionButtons: (es.actionButtons || []).map((btn: any) => ({
                type: 'button',
                style: btn.style || 'primary',
                label: btn.label || '',
                emoji: btn.emoji || undefined,
                disabled: btn.disabled || false,
                customId: btn.customId || undefined,
                action: btn.actionType || undefined,
                actionConfig: btn.config ? {
                  rolesToAdd: btn.config.rolesToAdd || undefined,
                  rolesToRemove: btn.config.rolesToRemove || undefined,
                  roleToToggle: btn.config.roleToToggle || undefined,
                  requiredRole: btn.config.requiredRole || undefined,
                  dmMessage: btn.config.dmMessage || undefined,
                  messageContent: btn.config.messageContent || undefined,
                  timeoutDuration: btn.config.timeoutDuration || undefined
                } : undefined
              })),
              requiredRole: es.requiredRole || undefined,
              allowedRoles: es.allowedRoles || undefined
            });
          }
        }
        
        return { components };
      });
      
      // Initialize unifiedOrder based on loaded data
      // Use saved componentOrder if available, otherwise default to all layouts first, then all action rows
      if (componentsV2.componentOrder && Array.isArray(componentsV2.componentOrder) && componentsV2.componentOrder.length > 0) {
        // Use saved order
        unifiedOrder = componentsV2.componentOrder.map((item: any) => ({
          type: item.type === 'layout' ? 'layout' : 'actionRow',
          id: `${item.type === 'layout' ? 'layout' : 'actionRow'}-${item.index}`
        }));
      } else {
        // Default order: all layouts first, then all action rows
        const order: Array<{ type: 'layout' | 'actionRow'; id: string }> = [];
        container.children.forEach((_, idx) => {
          order.push({ type: 'layout', id: `layout-${idx}` });
        });
        actionRows.forEach((_, idx) => {
          order.push({ type: 'actionRow', id: `actionRow-${idx}` });
        });
        unifiedOrder = order;
      }
      
      // Reset save status after loading
      isInitialLoad = false;
      saveStatus = 'saved';
      lastSaveTime = null;
    } catch (err: any) {
      error = err.message || 'Failed to load ComponentsV2 message';
      console.error('Error loading ComponentsV2:', err);
    } finally {
      loading = false;
    }
  }

  async function saveComponentsV2() {
    saving = true;
    saveStatus = 'saving';
    try {
      // Convert unifiedOrder to backend format
      const componentOrder = unifiedOrder.map(item => {
        const match = item.id.match(/(layout|actionRow)-(\d+)/);
        if (match) {
          return {
            type: match[1] === 'layout' ? 'layout' : 'actionRow',
            index: parseInt(match[2])
          };
        }
        return null;
      }).filter(item => item !== null);
      
      const componentsV2Data: any = {
        guildID: serverId,
        title: title || null,
        componentOrder: componentOrder.length > 0 ? componentOrder : null,
        container: {
          type: 'container',
          children: container.children.map(child => {
            if (child.type === 'text_display') {
              return {
                type: 'text_display',
                text: child.text
              };
            } else if (child.type === 'section') {
              return {
                type: 'section',
                text: child.text || null,
                thumbnailUrl: child.thumbnailUrl || null
              };
            } else if (child.type === 'thumbnail') {
              return {
                type: 'thumbnail',
                thumbnailUrl: child.url || null
              };
            } else if (child.type === 'media_gallery') {
              return {
                type: 'media_gallery',
                mediaItems: child.items.map(item => ({
                  url: item.url,
                  alt: item.alt || null
                }))
              };
            } else if (child.type === 'separator') {
              return {
                type: 'separator',
                separatorSpacing: child.spacing
              };
            }
            return null;
          }).filter(c => c !== null)
        },
        actionRows: (() => {
          // Rebuild actionRows based on unifiedOrder to preserve interleaving
          // Note: Backend stores them separately, so order won't persist across saves
          // For now, we'll save them in the order they appear in unifiedOrder
          const orderedActionRows: ActionRow[] = [];
          unifiedOrder.forEach((orderItem) => {
            if (orderItem.type === 'actionRow') {
              const match = orderItem.id.match(/actionRow-(\d+)/);
              if (match) {
                const idx = parseInt(match[1]);
                if (idx < actionRows.length) {
                  orderedActionRows.push(actionRows[idx]);
                }
              }
            }
          });
          // Add any remaining action rows that weren't in unifiedOrder
          actionRows.forEach((row, idx) => {
            if (!unifiedOrder.some(item => item.type === 'actionRow' && item.id === `actionRow-${idx}`)) {
              orderedActionRows.push(row);
            }
          });
          
          // Calculate global indices across all rows first
          let globalButtonIndex = 0;
          let globalSelectIndex = 0;
          
          return orderedActionRows.map((row, rowIndex) => {
            // Separate buttons and entity selects (backend expects separate arrays)
            const buttons: any[] = [];
            const entitySelects: any[] = [];
            
            // Calculate starting indices for this row (sum of all buttons/selects in previous rows)
            let rowButtonIndex = 0;
            let rowSelectIndex = 0;
            for (let ri = 0; ri < rowIndex; ri++) {
              rowButtonIndex += orderedActionRows[ri].components.filter(c => c.type === 'button' || (c as ActionButtonComponent).action !== undefined).length;
              rowSelectIndex += orderedActionRows[ri].components.filter(c => c.type === 'entity_select').length;
            }
            
            row.components.forEach((comp, compIndex) => {
              if (comp.type === 'button' || (comp as ActionButtonComponent).action !== undefined) {
                const btn = comp as ActionButtonComponent;
                
                // Use the global button index (previous rows + buttons before this one in current row)
                const currentButtonIndex = rowButtonIndex + buttons.length;
                
                buttons.push({
                  style: btn.style,
                  label: btn.label,
                  emoji: btn.emoji || null,
                  url: btn.url || null,
                  disabled: btn.disabled,
                  customId: btn.action ? `componentsv2_btn_${componentsV2Id || 'new'}_${currentButtonIndex}_${btn.action}` : null,
                  actionType: btn.action || null,
                  config: btn.actionConfig ? {
                    rolesToAdd: btn.actionConfig.rolesToAdd || null,
                    rolesToRemove: btn.actionConfig.rolesToRemove || null,
                    roleToToggle: btn.actionConfig.roleToToggle || null,
                    requiredRole: btn.actionConfig.requiredRole || null,
                    dmMessage: btn.actionConfig.dmMessage || null,
                    messageContent: btn.actionConfig.messageContent || null,
                    timeoutDuration: btn.actionConfig.timeoutDuration || null
                  } : null
                });
              } else if (comp.type === 'entity_select') {
                const es = comp as EntitySelectComponent;
                
                // Use the global select index (previous rows + selects before this one in current row)
                const currentSelectIndex = rowSelectIndex + entitySelects.length;
                
                entitySelects.push({
                  entityType: es.entityType,
                  placeholder: es.placeholder,
                  minValues: es.minValues || null,
                  maxValues: es.maxValues || null,
                  disabled: es.disabled,
                  customId: `componentsv2_es_${componentsV2Id || 'new'}_${currentSelectIndex}`,
                  actionButtons: (es.actionButtons || []).map((btn, btnIndex) => ({
                    style: btn.style,
                    label: btn.label,
                    emoji: btn.emoji || null,
                    disabled: btn.disabled,
                    customId: btn.action ? `componentsv2_es_btn_${componentsV2Id || 'new'}_${currentSelectIndex}_${btnIndex}_${btn.action}` : null,
                    actionType: btn.action || null,
                    config: btn.actionConfig ? {
                      rolesToAdd: btn.actionConfig.rolesToAdd || null,
                      rolesToRemove: btn.actionConfig.rolesToRemove || null,
                      roleToToggle: btn.actionConfig.roleToToggle || null,
                      requiredRole: btn.actionConfig.requiredRole || null,
                      dmMessage: btn.actionConfig.dmMessage || null,
                      messageContent: btn.actionConfig.messageContent || null,
                      timeoutDuration: btn.actionConfig.timeoutDuration || null
                    } : null
                  })),
                  requiredRole: es.requiredRole || null,
                  allowedRoles: es.allowedRoles && es.allowedRoles.length > 0 ? es.allowedRoles : null
                });
              }
            });
            
            return {
              buttons: buttons.length > 0 ? buttons : null,
              entitySelects: entitySelects.length > 0 ? entitySelects : null
            };
          });
        })()
      };

      let response;
      if (isCreate) {
        componentsV2Data.draft = true;
        const requestBody = {
          path: '/componentsv2',
          ...componentsV2Data
        };
        response = await fetch('/api/componentsv2', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody)
        });
      } else {
        componentsV2Data.snowflakeID = componentsV2Id;
        componentsV2Data.draft = loadedComponentsV2?.draft ?? true; // Preserve existing draft status
        componentsV2Data.lastUpdated = loadedLastUpdated || Date.now(); // Use loaded lastUpdated for conflict detection
        const requestBody = {
          path: `/componentsv2/${componentsV2Id}`,
          ...componentsV2Data
        };
        response = await fetch('/api/componentsv2', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody)
        });
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || 'Failed to save ComponentsV2 message');
      }

      const result = await response.json();
      
      // The API server route unwraps the response, so result should be the CustomComponentsV2 object directly
      // But it might also be wrapped in a data property if the backend returns it that way
      const savedComponentsV2 = result?.data || result;
      
      if (isCreate) {
        if (savedComponentsV2?.snowflakeID) {
          saveStatus = 'saved';
          lastSaveTime = new Date();
          isInitialLoad = false;
          // Update the componentsV2Id if we got a new one
          if (savedComponentsV2.snowflakeID) {
            setTimeout(() => {
              goto(`${basePath}/edit/componentsv2/${savedComponentsV2.snowflakeID}`);
            }, 1500);
          } else {
            setTimeout(() => {
              goto(`${basePath}/list`);
            }, 1500);
          }
        } else {
          console.error('[ComponentsV2 Save] Created but no snowflakeID in response:', savedComponentsV2);
          throw new Error('Created but did not receive snowflakeID from server');
        }
      } else {
        saveStatus = 'saved';
        lastSaveTime = new Date();
        isInitialLoad = false;
        setTimeout(() => {
          goto(`${basePath}/list`);
        }, 1500);
      }
      toast.success('ComponentsV2 message saved');
    } catch (err: any) {
      toast.fail(err, 'Failed to save ComponentsV2 message');
      console.error('Error saving ComponentsV2:', err);
      saveStatus = 'not-saved';
    } finally {
      saving = false;
    }
  }

  // Container management
  function addLayoutComponent(componentType: 'text_display' | 'section' | 'thumbnail' | 'media_gallery' | 'separator') {
    let newComponent: LayoutComponent;
    switch (componentType) {
      case 'text_display':
        newComponent = { type: 'text_display', text: '' };
        break;
      case 'section':
        newComponent = { type: 'section', text: '', thumbnailUrl: undefined };
        break;
      case 'thumbnail':
        newComponent = { type: 'thumbnail', url: '' };
        break;
      case 'media_gallery':
        newComponent = { type: 'media_gallery', items: [] };
        break;
      case 'separator':
        newComponent = { type: 'separator', spacing: 'small', visible: true };
        break;
    }
    
    const newIndex = container.children.length;
    container = { ...container, children: [...container.children, newComponent] };
    unifiedOrder = [...unifiedOrder, { type: 'layout', id: `layout-${newIndex}` }];
    markUnsaved();
  }

  function removeLayoutComponent(componentIndex: number) {
    // Remove from container
    container = { ...container, children: container.children.filter((_, ci) => ci !== componentIndex) };
    // Remove from unifiedOrder and rebuild IDs
    const orderItem = unifiedOrder.find(item => item.type === 'layout' && item.id === `layout-${componentIndex}`);
    if (orderItem) {
      unifiedOrder = unifiedOrder.filter(item => item !== orderItem);
      // Rebuild IDs for remaining layout items
      unifiedOrder = unifiedOrder.map(item => {
        if (item.type === 'layout') {
          const match = item.id.match(/layout-(\d+)/);
          if (match) {
            const idx = parseInt(match[1]);
            if (idx > componentIndex) {
              return { type: 'layout', id: `layout-${idx - 1}` };
            }
          }
        }
        return item;
      });
    }
    markUnsaved();
  }

  function updateLayoutComponent(componentIndex: number, updates: Partial<LayoutComponent>) {
    container = {
      ...container,
      children: container.children.map((child, ci) => (ci === componentIndex ? { ...child, ...updates } : child))
    };
    markUnsaved();
  }

  function addMediaGalleryItem(componentIndex: number) {
    const component = container.children[componentIndex] as MediaGalleryComponent;
    if (component.type !== 'media_gallery') return;
    if (component.items.length >= 16) return;
    
    container = {
      ...container,
      children: container.children.map((child, ci) =>
        ci === componentIndex && child.type === 'media_gallery'
          ? { ...child, items: [...child.items, { url: '' }] }
          : child
      )
    };
    markUnsaved();
  }

  function removeMediaGalleryItem(componentIndex: number, itemIndex: number) {
    const component = container.children[componentIndex] as MediaGalleryComponent;
    if (component.type !== 'media_gallery') return;
    
    container = {
      ...container,
      children: container.children.map((child, ci) =>
        ci === componentIndex && child.type === 'media_gallery'
          ? { ...child, items: child.items.filter((_, ii) => ii !== itemIndex) }
          : child
      )
    };
    markUnsaved();
  }

  function updateMediaGalleryItem(componentIndex: number, itemIndex: number, updates: Partial<MediaGalleryItem>) {
    const component = container.children[componentIndex] as MediaGalleryComponent;
    if (component.type !== 'media_gallery') return;
    
    // Clear image error for this item if URL is being updated
    if (updates.url !== undefined) {
      const oldItem = component.items[itemIndex];
      const oldKey = `${componentIndex}-${itemIndex}-${oldItem.url}`;
      imageErrors = new Set([...imageErrors].filter(k => k !== oldKey));
    }
    
    container = {
      ...container,
      children: container.children.map((child, ci) =>
        ci === componentIndex && child.type === 'media_gallery'
          ? {
              ...child,
              items: child.items.map((item, ii) => (ii === itemIndex ? { ...item, ...updates } : item))
            }
          : child
      )
    };
    markUnsaved();
  }

  // Action rows management
  function addActionRow() {
    if (actionRows.length >= 5) return;
    const newIndex = actionRows.length;
    actionRows = [...actionRows, { components: [] }];
    unifiedOrder = [...unifiedOrder, { type: 'actionRow', id: `actionRow-${newIndex}` }];
    markUnsaved();
  }

  function removeActionRow(rowIndex: number) {
    // Remove from actionRows
    actionRows = actionRows.filter((_, ri) => ri !== rowIndex);
    // Remove from unifiedOrder and rebuild IDs
    const orderItem = unifiedOrder.find(item => item.type === 'actionRow' && item.id === `actionRow-${rowIndex}`);
    if (orderItem) {
      unifiedOrder = unifiedOrder.filter(item => item !== orderItem);
      // Rebuild IDs for remaining actionRow items
      unifiedOrder = unifiedOrder.map(item => {
        if (item.type === 'actionRow') {
          const match = item.id.match(/actionRow-(\d+)/);
          if (match) {
            const idx = parseInt(match[1]);
            if (idx > rowIndex) {
              return { type: 'actionRow', id: `actionRow-${idx - 1}` };
            }
          }
        }
        return item;
      });
    }
    markUnsaved();
  }

  function addButtonToRow(rowIndex: number) {
    const row = actionRows[rowIndex];
    // Check if row already has a select (can only have 1 select OR up to 5 buttons)
    const hasSelect = row.components.some(c => c.type === 'entity_select');
    if (hasSelect) return; // Can't add buttons if select exists
    if (row.components.length >= 5) return; // Max 5 buttons per row
    
    const newButton: ActionButtonComponent = {
      type: 'button',
      style: 'primary',
      label: '',
      disabled: false,
      action: undefined,
      actionConfig: undefined
    };
    actionRows = actionRows.map((row, ri) => 
      ri === rowIndex ? { ...row, components: [...row.components, newButton] } : row
    );
    markUnsaved();
  }

  function addEntitySelectToRow(rowIndex: number) {
    const row = actionRows[rowIndex];
    // Check if row already has components (can only have 1 select OR up to 5 buttons)
    if (row.components.length > 0) return; // Can't add select if any components exist
    // Can only have 1 select per row
    
    const newSelect: EntitySelectComponent = {
      type: 'entity_select',
      entityType: 'user',
      placeholder: '',
      disabled: false,
      actionButtons: []
    };
    actionRows = actionRows.map((row, ri) => 
      ri === rowIndex ? { ...row, components: [...row.components, newSelect] } : row
    );
    markUnsaved();
  }

  function removeComponentFromRow(rowIndex: number, componentIndex: number) {
    actionRows = actionRows.map((row, ri) => 
      ri === rowIndex ? { ...row, components: row.components.filter((_, ci) => ci !== componentIndex) } : row
    );
    markUnsaved();
  }

  function updateActionRowComponent(rowIndex: number, componentIndex: number, updates: Partial<ActionRowComponent>) {
    actionRows = actionRows.map((row, ri) => 
      ri === rowIndex 
        ? { ...row, components: row.components.map((comp, ci) => ci === componentIndex ? { ...comp, ...updates } : comp) }
        : row
    );
    markUnsaved();
  }

  function addActionButtonToEntitySelect(rowIndex: number, componentIndex: number) {
    const component = actionRows[rowIndex].components[componentIndex] as EntitySelectComponent;
    if (component.type !== 'entity_select') return;
    if ((component.actionButtons?.length || 0) >= 5) return;
    
    const newButton: ActionButtonComponent = {
      type: 'button',
      style: 'primary',
      label: '',
      disabled: false,
      action: undefined,
      actionConfig: undefined
    };
    
    actionRows = actionRows.map((row, ri) => 
      ri === rowIndex 
        ? { 
            ...row, 
            components: row.components.map((comp, ci) => 
              ci === componentIndex && comp.type === 'entity_select'
                ? { ...comp, actionButtons: [...(comp.actionButtons || []), newButton] }
                : comp
            )
          }
        : row
    );
    markUnsaved();
  }

  function removeActionButtonFromEntitySelect(rowIndex: number, componentIndex: number, buttonIndex: number) {
    const component = actionRows[rowIndex].components[componentIndex] as EntitySelectComponent;
    if (component.type !== 'entity_select') return;
    
    actionRows = actionRows.map((row, ri) => 
      ri === rowIndex 
        ? { 
            ...row, 
            components: row.components.map((comp, ci) => 
              ci === componentIndex && comp.type === 'entity_select'
                ? { ...comp, actionButtons: comp.actionButtons?.filter((_, bi) => bi !== buttonIndex) || [] }
                : comp
            )
          }
        : row
    );
    markUnsaved();
  }

  function updateActionButtonInEntitySelect(rowIndex: number, componentIndex: number, buttonIndex: number, updates: Partial<ActionButtonComponent>) {
    const component = actionRows[rowIndex].components[componentIndex] as EntitySelectComponent;
    if (component.type !== 'entity_select') return;
    
    actionRows = actionRows.map((row, ri) => 
      ri === rowIndex 
        ? { 
            ...row, 
            components: row.components.map((comp, ci) => 
              ci === componentIndex && comp.type === 'entity_select'
                ? { 
                    ...comp, 
                    actionButtons: comp.actionButtons?.map((btn, bi) => bi === buttonIndex ? { ...btn, ...updates } : btn) || []
                  }
                : comp
            )
          }
        : row
    );
    markUnsaved();
  }

  // Generate customId for buttons
  function generateButtonCustomId(buttonIndex: number, actionType?: string): string {
    if (!componentsV2Id) return '';
    return `componentsv2_btn_${componentsV2Id}_${buttonIndex}${actionType ? `_${actionType}` : ''}`;
  }

  // Generate customId for entity selects
  function generateEntitySelectCustomId(selectIndex: number): string {
    if (!componentsV2Id) return '';
    return `componentsv2_es_${componentsV2Id}_${selectIndex}`;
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

  // Reorder functions for container children
  function moveLayoutComponentUp(componentIndex: number) {
    if (componentIndex === 0) return;
    const newChildren = [...container.children];
    [newChildren[componentIndex - 1], newChildren[componentIndex]] = [newChildren[componentIndex], newChildren[componentIndex - 1]];
    container = { ...container, children: newChildren };
    markUnsaved();
  }

  function moveLayoutComponentDown(componentIndex: number) {
    if (componentIndex >= container.children.length - 1) return;
    const newChildren = [...container.children];
    [newChildren[componentIndex], newChildren[componentIndex + 1]] = [newChildren[componentIndex + 1], newChildren[componentIndex]];
    container = { ...container, children: newChildren };
    markUnsaved();
  }

  // Drag and drop handlers for container children
  let draggedComponentIndex: number | null = null;

  function handleDragStart(event: DragEvent, componentIndex: number) {
    draggedComponentIndex = componentIndex;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
  }

  function handleDragOver(event: DragEvent) {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
  }

  function handleDrop(event: DragEvent, dropIndex: number) {
    event.preventDefault();
    if (draggedComponentIndex === null || draggedComponentIndex === dropIndex) {
      draggedComponentIndex = null;
      return;
    }
    
    const newChildren = [...container.children];
    const dragged = newChildren[draggedComponentIndex];
    newChildren.splice(draggedComponentIndex, 1);
    newChildren.splice(dropIndex, 0, dragged);
    container = { ...container, children: newChildren };
    draggedComponentIndex = null;
    markUnsaved();
  }

  // Reorder functions for action rows
  function moveActionRowUp(rowIndex: number) {
    if (rowIndex === 0) return;
    const newRows = [...actionRows];
    [newRows[rowIndex - 1], newRows[rowIndex]] = [newRows[rowIndex], newRows[rowIndex - 1]];
    actionRows = newRows;
    markUnsaved();
  }

  function moveActionRowDown(rowIndex: number) {
    if (rowIndex >= actionRows.length - 1) return;
    const newRows = [...actionRows];
    [newRows[rowIndex], newRows[rowIndex + 1]] = [newRows[rowIndex + 1], newRows[rowIndex]];
    actionRows = newRows;
    markUnsaved();
  }

  // Expanded state for action rows
  function toggleActionRow(rowIndex: number) {
    const newSet = new Set(expandedActionRows);
    if (newSet.has(rowIndex)) {
      newSet.delete(rowIndex);
    } else {
      newSet.add(rowIndex);
    }
    expandedActionRows = newSet;
  }

  // Get summary for action row
  function getActionRowSummary(row: ActionRow): string {
    const buttons = row.components.filter(c => c.type === 'button').length;
    const selects = row.components.filter(c => c.type === 'entity_select').length;
    const parts: string[] = [];
    if (buttons > 0) parts.push(`${buttons} button${buttons !== 1 ? 's' : ''}`);
    if (selects > 0) parts.push(`${selects} select${selects !== 1 ? 's' : ''}`);
    return parts.join(', ') || 'Empty';
  }

  // Create unified list of components and action rows based on unifiedOrder
  let unifiedItems = $derived.by(() => {
    const items: UnifiedItem[] = [];
    
    // Use unifiedOrder
    const orderToUse = unifiedOrder;
    
    // If order is empty or doesn't match current items, initialize it
    const expectedLength = container.children.length + actionRows.length;
    if (!orderToUse || orderToUse.length !== expectedLength) {
      const order: Array<{ type: 'layout' | 'actionRow'; id: string }> = [];
      container.children.forEach((_, idx) => {
        order.push({ type: 'layout', id: `layout-${idx}` });
      });
      actionRows.forEach((_, idx) => {
        order.push({ type: 'actionRow', id: `actionRow-${idx}` });
      });
      unifiedOrder = order;
      return items; // Return empty for now, will be populated on next render
    }
    
    // Build items based on order
    orderToUse.forEach((orderItem, orderIndex) => {
      if (orderItem.type === 'layout') {
        const match = orderItem.id.match(/layout-(\d+)/);
        if (match) {
          const idx = parseInt(match[1]);
          if (idx < container.children.length) {
            items.push({ type: 'layout', component: container.children[idx], index: orderIndex });
          }
        }
      } else if (orderItem.type === 'actionRow') {
        const match = orderItem.id.match(/actionRow-(\d+)/);
        if (match) {
          const idx = parseInt(match[1]);
          if (idx < actionRows.length) {
            items.push({ type: 'actionRow', row: actionRows[idx], index: orderIndex });
          }
        }
      }
    });
    
    return items;
  });

  // Removed drag and drop - using up/down arrows only

  // Removed all drag and drop handlers - using up/down arrows only

  // Unified move functions
  function moveUnifiedItemUp(itemIndex: number) {
    if (itemIndex === 0) return;
    const newOrder = [...unifiedOrder];
    [newOrder[itemIndex - 1], newOrder[itemIndex]] = [newOrder[itemIndex], newOrder[itemIndex - 1]];
    unifiedOrder = newOrder;
    markUnsaved();
  }

  function moveUnifiedItemDown(itemIndex: number) {
    if (itemIndex >= unifiedOrder.length - 1) return;
    const newOrder = [...unifiedOrder];
    [newOrder[itemIndex], newOrder[itemIndex + 1]] = [newOrder[itemIndex + 1], newOrder[itemIndex]];
    unifiedOrder = newOrder;
    markUnsaved();
  }

  onMount(() => {
    loadComponentsV2();
  });
</script>

<svelte:head>
  <title>{isCreate ? 'Create' : 'Edit'} ComponentsV2 - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Button variant="ghost" size="sm" onclick={() => goto(`${basePath}/list`)}>
      <ArrowLeft class="h-4 w-4 mr-2" />
      Back
    </Button>
    <div class="flex items-center gap-2 text-sm text-muted-foreground">
      {#if saveStatus === 'saving'}
        <div class="h-2 w-2 rounded-full bg-warning animate-pulse"></div>
      {:else if saveStatus === 'saved'}
        <Check class="h-4 w-4 text-success" />
      {:else}
        <AlertCircle class="h-4 w-4 text-warning" />
      {/if}
      <span>{saveStatusText}</span>
    </div>
    {#snippet actions()}
      <Button size="sm" onclick={saveComponentsV2} disabled={saving || loading}>
        <Save class="h-4 w-4 mr-2" />
        {saving ? 'Saving...' : 'Save'}
      </Button>
    {/snippet}
  </PageToolbar>

  <PageBody width="wide">
  {#if error}
    <Callout variant="danger">{error}</Callout>
  {/if}

  {#if loading}
    <PageState variant="loading" skeleton="form" />
  {:else}
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Editor Panel -->
      <div class="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Title</CardTitle>
            <CardDescription>Title for display in the components list</CardDescription>
          </CardHeader>
          <CardContent>
            <Input 
              id="title" 
              bind:value={title} 
              oninput={markUnsaved} 
              placeholder="ComponentsV2 Message Title" 
              maxlength={100} 
            />
            <p class="text-xs text-muted-foreground mt-1">This is only used for display in the list, not sent to Discord</p>
          </CardContent>
        </Card>

        <!-- Components & Action Rows (Unified) -->
        <Card>
          <CardHeader>
            <CardTitle>Components & Action Rows</CardTitle>
            <CardDescription>Add layout components and interactive action rows. Drag to reorder.</CardDescription>
          </CardHeader>
          <CardContent class="space-y-3">
            {#each unifiedItems as item, itemIndex}
              {#if item.type === 'layout'}
                {@const layoutComponent = item.component}
                {@const layoutIndex = container.children.indexOf(layoutComponent)}
                <div 
                  class="border rounded-lg p-4 space-y-3 bg-background hover:border-primary/50 hover:shadow-md transition-all group"
                >
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-2">
                      <GripVertical class="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                      <span class="text-sm font-medium capitalize">
                        {layoutComponent.type === 'text_display' ? 'Text Display' : layoutComponent.type === 'section' ? 'Section' : layoutComponent.type === 'thumbnail' ? 'Thumbnail' : layoutComponent.type === 'media_gallery' ? 'Media Gallery' : layoutComponent.type}
                      </span>
                    </div>
                    <div class="flex items-center gap-1">
                      <Button variant="ghost" size="sm" onclick={() => moveUnifiedItemUp(itemIndex)} disabled={itemIndex === 0} onmousedown={markUnsaved} title="Move up">
                        <ChevronUp class="h-3 w-3" />
                      </Button>
                      <Button variant="ghost" size="sm" onclick={() => moveUnifiedItemDown(itemIndex)} disabled={itemIndex >= unifiedItems.length - 1} onmousedown={markUnsaved} title="Move down">
                        <ChevronDown class="h-3 w-3" />
                      </Button>
                      <Button variant="ghost" size="sm" onclick={() => removeLayoutComponent(layoutIndex)} onmousedown={markUnsaved}>
                        <Trash2 class="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                <!-- Text Display Editor -->
                {#if layoutComponent.type === 'text_display'}
                  <div>
                    <Label>Text (Markdown)</Label>
                    <Textarea
                      value={layoutComponent.text}
                      oninput={(e) => {
                        updateLayoutComponent(layoutIndex, { text: e.currentTarget.value });
                        markUnsaved();
                      }}
                      placeholder="Markdown text content"
                      rows={4}
                    />
                  </div>
                {/if}

                <!-- Section Editor -->
                {#if layoutComponent.type === 'section'}
                  <div class="space-y-3">
                    <div>
                      <Label>Text (Markdown)</Label>
                      <Textarea
                        value={layoutComponent.text}
                        oninput={(e) => {
                          updateLayoutComponent(layoutIndex, { text: e.currentTarget.value });
                          markUnsaved();
                        }}
                        placeholder="Section text content"
                        rows={4}
                      />
                    </div>
                    <div>
                      <Label>Thumbnail URL (optional)</Label>
                      <Input
                        value={layoutComponent.thumbnailUrl || ''}
                        oninput={(e) => {
                          updateLayoutComponent(layoutIndex, { thumbnailUrl: e.currentTarget.value || undefined });
                          markUnsaved();
                        }}
                        type="url"
                        placeholder="https://..."
                      />
                    </div>
                  </div>
                {/if}

                <!-- Thumbnail Editor -->
                {#if layoutComponent.type === 'thumbnail'}
                  <div>
                    <Label>Thumbnail URL</Label>
                    <Input
                      value={layoutComponent.url}
                      oninput={(e) => {
                        updateLayoutComponent(layoutIndex, { url: e.currentTarget.value });
                        markUnsaved();
                      }}
                      type="url"
                      placeholder="https://..."
                    />
                  </div>
                {/if}

                <!-- Media Gallery Editor -->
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
                                <Button variant="ghost" size="sm" onclick={() => removeMediaGalleryItem(layoutIndex, itemIndex)} onmousedown={markUnsaved}>
                                  <Trash2 class="h-3 w-3" />
                                </Button>
                              </div>
                              <Input
                                value={item.url}
                                oninput={(e) => {
                                  updateMediaGalleryItem(layoutIndex, itemIndex, { url: e.currentTarget.value });
                                  markUnsaved();
                                }}
                                type="url"
                                placeholder="Image URL"
                              />
                              <Input
                                value={item.alt || ''}
                                oninput={(e) => {
                                  updateMediaGalleryItem(layoutIndex, itemIndex, { alt: e.currentTarget.value || undefined });
                                  markUnsaved();
                                }}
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
                          onclick={() => addMediaGalleryItem(layoutIndex)}
                          class="w-full mt-2"
                          onmousedown={markUnsaved}
                        >
                          <Plus class="h-4 w-4 mr-2" />
                          Add Item
                        </Button>
                      {/if}
                    </div>
                  </div>
                {/if}

                <!-- Separator Editor -->
                {#if layoutComponent.type === 'separator'}
                  <div class="space-y-3">
                    <div>
                      <Label>Spacing</Label>
                      <select
                        value={layoutComponent.spacing}
                        onchange={(e) => {
                          updateLayoutComponent(layoutIndex, { spacing: e.currentTarget.value as SeparatorSpacing });
                          markUnsaved();
                        }}
                        class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      >
                        <option value="small">Small</option>
                        <option value="large">Large</option>
                      </select>
                    </div>
                  </div>
                {/if}
                </div>
              {:else if item.type === 'actionRow'}
                <!-- Drop zone before action row (already added above, but we need one after last item too) -->
                {@const actionRow = item.row}
                {@const rowIndex = actionRows.indexOf(actionRow)}
                <div 
                  role="button"
                  tabindex="0"
                  class="border rounded-lg p-3 bg-muted/30 hover:border-primary/50 hover:shadow-md hover:bg-muted/50 transition-all group"
                  onclick={() => toggleActionRow(rowIndex)}
                  onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleActionRow(rowIndex); } }}
                >
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-2">
                      <GripVertical class="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                      {#if expandedActionRows.has(rowIndex)}
                        <ChevronUp class="h-3 w-3 text-muted-foreground" />
                      {:else}
                        <ChevronDown class="h-3 w-3 text-muted-foreground" />
                      {/if}
                      <span class="text-sm font-medium">Action Row</span>
                      <Badge variant="outline" class="text-xs">{getActionRowSummary(actionRow)}</Badge>
                    </div>
                    <div class="flex items-center gap-1">
                      <Button variant="ghost" size="sm" onclick={(e) => { e.stopPropagation(); moveUnifiedItemUp(itemIndex); }} disabled={itemIndex === 0} onmousedown={markUnsaved} title="Move up">
                        <ChevronUp class="h-3 w-3" />
                      </Button>
                      <Button variant="ghost" size="sm" onclick={(e) => { e.stopPropagation(); moveUnifiedItemDown(itemIndex); }} disabled={itemIndex >= unifiedItems.length - 1} onmousedown={markUnsaved} title="Move down">
                        <ChevronDown class="h-3 w-3" />
                      </Button>
                      <Button variant="ghost" size="sm" onclick={(e) => { e.stopPropagation(); removeActionRow(rowIndex); }} onmousedown={markUnsaved}>
                        <Trash2 class="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  
                </div>
              {/if}
              
            {/each}

            <div class="flex flex-wrap gap-2 pt-2 border-t">
              <Button variant="outline" size="sm" onclick={() => addLayoutComponent('text_display')} onmousedown={markUnsaved}>
                <Plus class="h-4 w-4 mr-2" />
                Text Display
              </Button>
              <Button variant="outline" size="sm" onclick={() => addLayoutComponent('section')} onmousedown={markUnsaved}>
                <Plus class="h-4 w-4 mr-2" />
                Section
              </Button>
              <Button variant="outline" size="sm" onclick={() => addLayoutComponent('thumbnail')} onmousedown={markUnsaved}>
                <Plus class="h-4 w-4 mr-2" />
                Thumbnail
              </Button>
              <Button variant="outline" size="sm" onclick={() => addLayoutComponent('media_gallery')} onmousedown={markUnsaved}>
                <Plus class="h-4 w-4 mr-2" />
                Media Gallery
              </Button>
              <Button variant="outline" size="sm" onclick={() => addLayoutComponent('separator')} onmousedown={markUnsaved}>
                <Plus class="h-4 w-4 mr-2" />
                Separator
              </Button>
              {#if actionRows.length < 5}
                <Button variant="outline" size="sm" onclick={addActionRow} onmousedown={markUnsaved}>
                  <Plus class="h-4 w-4 mr-2" />
                  Action Row
                </Button>
              {/if}
            </div>
          </CardContent>
        </Card>

        <!-- Action Row Editor (Expanded) -->
        {#each actionRows as actionRow, rowIndex}
          {#if expandedActionRows.has(rowIndex)}
            <Card>
              <CardHeader>
                <CardTitle>Edit Action Row {rowIndex + 1}</CardTitle>
                <CardDescription>Configure buttons and entity selects for this action row</CardDescription>
              </CardHeader>
              <CardContent class="space-y-4">

                <div class="space-y-2">
                  {#each actionRow.components as component, componentIndex}
                    <div class="border rounded p-3 bg-muted/50">
                      <div class="flex items-center justify-between mb-2">
                        <span class="text-xs font-medium">
                          {component.type === 'button' ? 'Button' : 'Entity Select'}
                        </span>
                        <Button variant="ghost" size="sm" onclick={() => removeComponentFromRow(rowIndex, componentIndex)} onmousedown={markUnsaved}>
                          <Trash2 class="h-3 w-3" />
                        </Button>
                      </div>

                      {#if component.type === 'button'}
                        {@const btn = component as ActionButtonComponent}
                        <div class="space-y-2 text-sm">
                          <div>
                            <Label class="text-xs">Label</Label>
                            <Input
                              value={btn.label}
                              oninput={(e) => {
                                updateActionRowComponent(rowIndex, componentIndex, { label: e.currentTarget.value });
                                markUnsaved();
                              }}
                              placeholder="Button label"
                              class="h-8"
                            />
                          </div>
                          <div class="grid grid-cols-2 gap-2">
                            <div>
                              <Label class="text-xs">Style</Label>
                              <select
                                value={btn.style}
                                onchange={(e) => {
                                  updateActionRowComponent(rowIndex, componentIndex, { style: e.currentTarget.value as ButtonStyle });
                                  markUnsaved();
                                }}
                                class="w-full rounded-md border border-input bg-background text-foreground px-2 py-1 text-xs"
                                style="color: hsl(var(--foreground));"
                              >
                                <option value="primary" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Primary</option>
                                <option value="secondary" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Secondary</option>
                                <option value="success" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Success</option>
                                <option value="danger" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Danger</option>
                              </select>
                            </div>
                            <div>
                              <Label class="text-xs">Action Type</Label>
                              <select
                                value={btn.action || ''}
                                onchange={(e) => {
                                  const actionType = e.currentTarget.value as ButtonActionType | '';
                                  updateActionRowComponent(rowIndex, componentIndex, { 
                                    action: actionType || undefined,
                                    actionConfig: actionType ? { requiredRole: btn.actionConfig?.requiredRole } : undefined
                                  });
                                  markUnsaved();
                                }}
                                class="w-full rounded-md border border-input bg-background text-foreground px-2 py-1 text-xs"
                                style="color: hsl(var(--foreground));"
                              >
                                <option value="" style="color: hsl(var(--foreground)); background: hsl(var(--background));">None (Static Button)</option>
                                <option value="add_role_self" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Add Role (Self)</option>
                                <option value="remove_role_self" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Remove Role (Self)</option>
                                <option value="toggle_role_self" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Toggle Role (Self)</option>
                              </select>
                            </div>
                          </div>
                          {#if btn.action}
                            <div class="space-y-2 pt-2 border-t">
                              {#if btn.action === 'add_role_self' || btn.action === 'remove_role_self'}
                                <div>
                                  <Label class="text-xs">
                                    {btn.action === 'add_role_self' ? 'Roles to Add' : 'Roles to Remove'}
                                  </Label>
                                  <select
                                    multiple
                                    value={btn.actionConfig?.rolesToAdd || btn.actionConfig?.rolesToRemove || []}
                                    onchange={(e) => {
                                      const selected = Array.from(e.currentTarget.selectedOptions).map(opt => opt.value);
                                      updateActionRowComponent(rowIndex, componentIndex, {
                                        actionConfig: {
                                          ...btn.actionConfig,
                                          [btn.action === 'add_role_self' ? 'rolesToAdd' : 'rolesToRemove']: selected,
                                          requiredRole: btn.actionConfig?.requiredRole
                                        }
                                      });
                                      markUnsaved();
                                    }}
                                    class="w-full rounded-md border border-input bg-background text-foreground px-2 py-1 text-xs min-h-[80px]"
                                    style="color: hsl(var(--foreground));"
                                  >
                                    {#each roles as role}
                                      <option value={role.object_id} style="color: hsl(var(--foreground)); background: hsl(var(--background));">
                                        {role.object_name || role.name || (role.object_id ? `Role ${role.object_id}` : 'Unknown Role')}
                                      </option>
                                    {/each}
                                  </select>
                                </div>
                              {:else if btn.action === 'toggle_role_self'}
                                <div>
                                  <Label class="text-xs">Role to Toggle</Label>
                                  <DiscordEntityPicker
                                    kind="role"
                                    options={rolePickerOptions}
                                    value={btn.actionConfig?.roleToToggle || ''}
                                    onchange={(value) => {
                                      updateActionRowComponent(rowIndex, componentIndex, {
                                        actionConfig: {
                                          ...btn.actionConfig,
                                          roleToToggle: value,
                                          requiredRole: btn.actionConfig?.requiredRole
                                        }
                                      });
                                      markUnsaved();
                                    }}
                                    placeholder="Select role..."
                                    emptyLabel="No roles available"
                                    searchPlaceholder="Search roles..."
                                    class="text-xs"
                                  />
                                </div>
                              {/if}
                              <div>
                                <Label class="text-xs">Required Role (Optional)</Label>
                                <DiscordEntityPicker
                                  kind="role"
                                  options={rolePickerOptions}
                                  value={btn.actionConfig?.requiredRole || ''}
                                  onchange={(value) => {
                                    updateActionRowComponent(rowIndex, componentIndex, {
                                      actionConfig: {
                                        ...btn.actionConfig,
                                        requiredRole: value || undefined
                                      }
                                    });
                                    markUnsaved();
                                  }}
                                  placeholder="None"
                                  emptyLabel="No roles available"
                                  searchPlaceholder="Search roles..."
                                  class="text-xs"
                                />
                              </div>
                            </div>
                          {/if}
                        </div>
                      {:else if component.type === 'entity_select'}
                        {@const es = component as EntitySelectComponent}
                        <div class="space-y-2 text-sm">
                          <div class="grid grid-cols-2 gap-2">
                            <div>
                              <Label class="text-xs">Entity Type</Label>
                              <select
                                value={es.entityType}
                                onchange={(e) => {
                                  updateActionRowComponent(rowIndex, componentIndex, { entityType: e.currentTarget.value as 'user' | 'role' });
                                  markUnsaved();
                                }}
                                class="w-full rounded-md border border-input bg-background text-foreground px-2 py-1 text-xs"
                                style="color: hsl(var(--foreground));"
                              >
                                <option value="user" style="color: hsl(var(--foreground)); background: hsl(var(--background));">User</option>
                                <option value="role" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Role</option>
                              </select>
                            </div>
                            <div>
                              <Label class="text-xs">Required Role (Optional)</Label>
                              <DiscordEntityPicker
                                kind="role"
                                options={rolePickerOptions}
                                value={es.requiredRole || ''}
                                onchange={(value) => {
                                  updateActionRowComponent(rowIndex, componentIndex, { requiredRole: value || undefined });
                                  markUnsaved();
                                }}
                                placeholder="None"
                                emptyLabel="No roles available"
                                searchPlaceholder="Search roles..."
                                class="text-xs"
                              />
                            </div>
                          </div>
                          <div>
                            <Label class="text-xs">Placeholder</Label>
                            <Input
                              value={es.placeholder}
                              oninput={(e) => {
                                updateActionRowComponent(rowIndex, componentIndex, { placeholder: e.currentTarget.value });
                                markUnsaved();
                              }}
                              placeholder="Select placeholder text"
                              class="h-8"
                            />
                          </div>
                          <div class="grid grid-cols-2 gap-2">
                            <div>
                              <Label class="text-xs">Min Values</Label>
                              <Input
                                type="number"
                                value={es.minValues || 1}
                                oninput={(e) => {
                                  updateActionRowComponent(rowIndex, componentIndex, { minValues: parseInt(e.currentTarget.value) || 1 });
                                  markUnsaved();
                                }}
                                min="1"
                                max="25"
                                class="h-8"
                              />
                            </div>
                            <div>
                              <Label class="text-xs">Max Values</Label>
                              <Input
                                type="number"
                                value={es.maxValues || 1}
                                oninput={(e) => {
                                  updateActionRowComponent(rowIndex, componentIndex, { maxValues: parseInt(e.currentTarget.value) || 1 });
                                  markUnsaved();
                                }}
                                min="1"
                                max="25"
                                class="h-8"
                              />
                            </div>
                          </div>
                          {#if es.entityType === 'role'}
                          <div class="pt-2 border-t">
                            <Label class="text-xs">Allowed Roles (Optional - leave empty to allow all roles, max 25)</Label>
                            <select
                              multiple
                              value={es.allowedRoles || []}
                              onchange={(e) => {
                                const selected = Array.from(e.currentTarget.selectedOptions).map(opt => opt.value);
                                // Limit to 25 roles (Discord's max for string select)
                                const limited = selected.slice(0, 25);
                                updateActionRowComponent(rowIndex, componentIndex, { allowedRoles: limited.length > 0 ? limited : undefined });
                                markUnsaved();
                              }}
                              class="w-full rounded-md border border-input bg-background text-foreground px-2 py-1 text-xs min-h-[100px]"
                              style="color: hsl(var(--foreground));"
                            >
                              {#each roles as role}
                                <option value={role.object_id} style="color: hsl(var(--foreground)); background: hsl(var(--background));" selected={es.allowedRoles?.includes(role.object_id)}>
                                  {role.object_name || role.name || (role.object_id ? `Role ${role.object_id}` : 'Unknown Role')}
                                </option>
                              {/each}
                            </select>
                            <p class="text-xs text-muted-foreground mt-1">Hold Ctrl/Cmd to select multiple roles. Only selected roles will be available in the dropdown.</p>
                            {#if (es.allowedRoles?.length || 0) > 25}
                              <p class="text-xs text-destructive mt-1">Maximum 25 roles allowed. Only the first 25 will be used.</p>
                            {:else if (es.allowedRoles?.length || 0) > 0}
                              <p class="text-xs text-muted-foreground mt-1">Selected: {es.allowedRoles.length}/25 roles</p>
                            {/if}
                          </div>
                          {/if}
                          {#if es.entityType === 'user'}
                          <div class="pt-2 border-t">
                            <Label class="text-xs">Action Buttons (shown after selection)</Label>
                            <div class="space-y-2 mt-2">
                              {#each es.actionButtons || [] as actionBtn, btnIndex}
                                <div class="border rounded p-2 bg-background">
                                  <div class="flex items-center justify-between mb-2">
                                    <span class="text-xs font-medium">Button {btnIndex + 1}</span>
                                    <Button variant="ghost" size="sm" onclick={() => removeActionButtonFromEntitySelect(rowIndex, componentIndex, btnIndex)} onmousedown={markUnsaved}>
                                      <Trash2 class="h-3 w-3" />
                                    </Button>
                                  </div>
                                  <div class="space-y-2">
                                    <div>
                                      <Label class="text-xs">Label</Label>
                                      <Input
                                        value={actionBtn.label}
                                        oninput={(e) => {
                                          updateActionButtonInEntitySelect(rowIndex, componentIndex, btnIndex, { label: e.currentTarget.value });
                                          markUnsaved();
                                        }}
                                        placeholder="Button label"
                                        class="h-7 text-xs"
                                      />
                                    </div>
                                    <div class="grid grid-cols-2 gap-2">
                                      <div>
                                        <Label class="text-xs">Style</Label>
                                        <select
                                          value={actionBtn.style}
                                          onchange={(e) => {
                                            updateActionButtonInEntitySelect(rowIndex, componentIndex, btnIndex, { style: e.currentTarget.value as ButtonStyle });
                                            markUnsaved();
                                          }}
                                          class="w-full rounded-md border border-input bg-background text-foreground px-2 py-1 text-xs"
                                          style="color: hsl(var(--foreground));"
                                        >
                                          <option value="primary" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Primary</option>
                                          <option value="secondary" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Secondary</option>
                                          <option value="success" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Success</option>
                                          <option value="danger" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Danger</option>
                                        </select>
                                      </div>
                                      <div>
                                        <Label class="text-xs">Action</Label>
                                        <select
                                          value={actionBtn.action || ''}
                                          onchange={(e) => {
                                            const actionType = e.currentTarget.value as ButtonActionType | '';
                                            updateActionButtonInEntitySelect(rowIndex, componentIndex, btnIndex, {
                                              action: actionType || undefined,
                                              actionConfig: actionType ? {} : undefined
                                            });
                                            markUnsaved();
                                          }}
                                          class="w-full rounded-md border border-input bg-background text-foreground px-2 py-1 text-xs"
                                          style="color: hsl(var(--foreground));"
                                        >
                                          <option value="" style="color: hsl(var(--foreground)); background: hsl(var(--background));">None</option>
                                          <option value="add_role" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Add Role</option>
                                          <option value="remove_role" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Remove Role</option>
                                          <option value="kick_user" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Kick User</option>
                                          <option value="timeout_user" style="color: hsl(var(--foreground)); background: hsl(var(--background));">Timeout User</option>
                                        </select>
                                      </div>
                                    </div>
                                    {#if actionBtn.action}
                                      <div class="space-y-2 pt-2 border-t">
                                        {#if actionBtn.action === 'add_role' || actionBtn.action === 'remove_role'}
                                          <div>
                                            <Label class="text-xs">
                                              {actionBtn.action === 'add_role' ? 'Roles to Add' : 'Roles to Remove'}
                                            </Label>
                                            <select
                                              multiple
                                              value={actionBtn.actionConfig?.rolesToAdd || actionBtn.actionConfig?.rolesToRemove || []}
                                              onchange={(e) => {
                                                const selected = Array.from(e.currentTarget.selectedOptions).map(opt => opt.value);
                                                updateActionButtonInEntitySelect(rowIndex, componentIndex, btnIndex, {
                                                  actionConfig: {
                                                    ...actionBtn.actionConfig,
                                                    [actionBtn.action === 'add_role' ? 'rolesToAdd' : 'rolesToRemove']: selected
                                                  }
                                                });
                                                markUnsaved();
                                              }}
                                              class="w-full rounded-md border border-input bg-background text-foreground px-2 py-1 text-xs min-h-[60px]"
                                              style="color: hsl(var(--foreground));"
                                            >
                                              {#each roles as role}
                                                <option value={role.object_id} style="color: hsl(var(--foreground)); background: hsl(var(--background));">{role.object_name || role.name || role.object_id || 'Unknown Role'}</option>
                                              {/each}
                                            </select>
                                          </div>
                                        {:else if actionBtn.action === 'timeout_user'}
                                          <div>
                                            <Label class="text-xs">Timeout Duration (seconds)</Label>
                                            <Input
                                              type="number"
                                              value={actionBtn.actionConfig?.timeoutDuration || 60}
                                              oninput={(e) => {
                                                updateActionButtonInEntitySelect(rowIndex, componentIndex, btnIndex, {
                                                  actionConfig: {
                                                    ...actionBtn.actionConfig,
                                                    timeoutDuration: parseInt(e.currentTarget.value) || 60
                                                  }
                                                });
                                                markUnsaved();
                                              }}
                                              min="1"
                                              class="h-7 text-xs"
                                            />
                                          </div>
                                        {/if}
                                      </div>
                                    {/if}
                                  </div>
                                </div>
                              {/each}
                              {#if (es.actionButtons?.length || 0) < 5}
                                <Button variant="outline" size="sm" onclick={() => addActionButtonToEntitySelect(rowIndex, componentIndex)} onmousedown={markUnsaved}>
                                  <Plus class="h-3 w-3 mr-1" />
                                  Add Action Button
                                </Button>
                              {/if}
                            </div>
                          </div>
                          {:else}
                          <div class="pt-2 border-t">
                            <p class="text-xs text-destructive font-medium">Warning: Role selects directly assign/remove roles to the user who selects them. This can be dangerous if users can assign themselves powerful roles. Use the "Allowed Roles" filter above to restrict which roles can be selected.</p>
                          </div>
                          {/if}
                        </div>
                      {/if}
                    </div>
                  {/each}

                  {#if actionRow.components.length === 0}
                    <div class="flex gap-2">
                      <Button variant="outline" size="sm" onclick={() => addButtonToRow(rowIndex)} onmousedown={markUnsaved}>
                        <Plus class="h-3 w-3 mr-1" />
                        Add Button
                      </Button>
                      <Button variant="outline" size="sm" onclick={() => addEntitySelectToRow(rowIndex)} onmousedown={markUnsaved}>
                        <Plus class="h-3 w-3 mr-1" />
                        Add Entity Select
                      </Button>
                    </div>
                  {:else if actionRow.components.some(c => c.type === 'button') && actionRow.components.length < 5}
                    <Button variant="outline" size="sm" onclick={() => addButtonToRow(rowIndex)} onmousedown={markUnsaved}>
                      <Plus class="h-3 w-3 mr-1" />
                      Add Button
                    </Button>
                  {/if}
                </div>
              </CardContent>
            </Card>
          {/if}
        {/each}
      </div>

      <!-- Preview Panel -->
      <div class="lg:sticky lg:top-6 h-fit">
        <Card>
          <CardHeader>
            <CardTitle>Preview</CardTitle>
            <CardDescription>Real-time Discord message preview</CardDescription>
          </CardHeader>
          <CardContent>
            <ComponentsV2Preview
              serverId={data.serverId}
              container={container}
              actionRows={actionRows}
              componentOrder={unifiedOrder}
              {imageErrors}
              onImageError={(key) => {
                imageErrors = new Set([...imageErrors, key]);
              }}
              onImageLoad={(key) => {
                imageErrors = new Set([...imageErrors].filter(k => k !== key));
              }}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  {/if}
  </PageBody>
</Page>

<style>
  /* Ensure all select elements and their options have proper text color */
  select {
    color: hsl(var(--foreground)) !important;
    background-color: hsl(var(--background)) !important;
  }
  
  select option {
    color: hsl(var(--foreground)) !important;
    background-color: hsl(var(--background)) !important;
  }
  
  /* For multiple select dropdowns */
  select[multiple] {
    color: hsl(var(--foreground)) !important;
    background-color: hsl(var(--background)) !important;
  }
  
  select[multiple] option {
    color: hsl(var(--foreground)) !important;
    background-color: hsl(var(--background)) !important;
  }
  
  /* Selected option styling */
  select option:checked {
    color: hsl(var(--foreground)) !important;
    background-color: hsl(var(--accent)) !important;
  }
</style>
