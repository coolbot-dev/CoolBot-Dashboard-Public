<script lang="ts">
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Plus, Trash2 } from 'lucide-svelte';
  import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';

  type SelectMenuType = 'string' | 'user' | 'role' | 'mentionable' | 'channel';

  export interface SelectOption {
    label: string;
    value: string;
    description?: string;
    emoji?: string;
    default?: boolean;
  }

  export interface SelectMenuDefinition {
    placeholder: string;
    selectType: SelectMenuType;
    workflow_id?: string; // ID of child workflow
    disabled?: boolean;
    minValues?: number;
    maxValues?: number;
    options?: SelectOption[]; // Only for string select
  }

  let { 
    selectMenu = $bindable(null as SelectMenuDefinition | null),
    availableWorkflows = $bindable([] as Array<{ id: string; name: string; type?: string }>),
    onCreateWorkflow
  }: { 
    selectMenu: SelectMenuDefinition | null;
    availableWorkflows?: Array<{ id: string; name: string; type?: string }>;
    onCreateWorkflow?: () => void;
  } = $props();
  
  // Filter workflows to only show SELECT_HANDLER type
  const filteredWorkflows = $derived(
    availableWorkflows.filter(w => !w.type || w.type === 'SELECT_HANDLER')
  );

  function addOption() {
    if (!selectMenu) return;
    if (selectMenu.selectType !== 'string') return;
    if (!selectMenu.options) {
      selectMenu = { ...selectMenu, options: [] };
    }
    if (selectMenu.options.length >= 25) return;
    selectMenu = { ...selectMenu, options: [...(selectMenu.options || []), { label: '', value: '', default: false }] };
  }

  function removeOption(index: number) {
    if (!selectMenu || !selectMenu.options) return;
    selectMenu = { ...selectMenu, options: selectMenu.options.filter((_, i) => i !== index) };
  }

  function updateOption(index: number, updates: Partial<SelectOption>) {
    if (!selectMenu || !selectMenu.options) return;
    selectMenu = { 
      ...selectMenu, 
      options: selectMenu.options.map((opt, i) => i === index ? { ...opt, ...updates } : opt)
    };
  }

  function updateSelectMenu(updates: Partial<SelectMenuDefinition>) {
    if (!selectMenu) {
      selectMenu = {
        placeholder: '',
        selectType: 'string',
        disabled: false,
        ...updates
      };
    } else {
      selectMenu = { ...selectMenu, ...updates };
    }
  }
</script>

<Card>
  <CardHeader>
    <CardTitle>Select Menu</CardTitle>
  </CardHeader>
  <CardContent class="space-y-3">
    {#if selectMenu}
      <div>
        <Label class="text-xs">Select Type</Label>
        <select
          value={selectMenu.selectType}
          onchange={(e) => {
            const newType = e.currentTarget.value as SelectMenuType;
            updateSelectMenu({ 
              selectType: newType,
              options: newType === 'string' ? (selectMenu.options || []) : undefined
            });
          }}
          class="w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
        >
          <option value="string">String (Dropdown)</option>
          <option value="user">User</option>
          <option value="role">Role</option>
          <option value="mentionable">Mentionable</option>
          <option value="channel">Channel</option>
        </select>
      </div>

      <div>
        <Label class="text-xs">Placeholder</Label>
        <Input
          value={selectMenu.placeholder}
          oninput={(e) => updateSelectMenu({ placeholder: e.currentTarget.value })}
          placeholder="Select an option..."
          class="h-8"
        />
      </div>

      {#if selectMenu.selectType === 'string'}
        <div class="space-y-2">
          <Label class="text-xs">Options</Label>
          {#each (selectMenu.options || []) as option, index}
            <div class="border rounded p-2 space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium">Option {index + 1}</span>
                <Button variant="ghost" size="sm" onclick={() => removeOption(index)}>
                  <Trash2 class="h-3 w-3" />
                </Button>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <Input
                  value={option.label}
                  oninput={(e) => updateOption(index, { label: e.currentTarget.value })}
                  placeholder="Label"
                  class="h-7 text-xs"
                />
                <Input
                  value={option.value}
                  oninput={(e) => updateOption(index, { value: e.currentTarget.value })}
                  placeholder="Value"
                  class="h-7 text-xs"
                />
              </div>
              <Input
                value={option.description || ''}
                oninput={(e) => updateOption(index, { description: e.currentTarget.value || undefined })}
                placeholder="Description (optional)"
                class="h-7 text-xs"
              />
              <div class="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={option.default || false}
                  onchange={(e) => updateOption(index, { default: e.currentTarget.checked })}
                  class="rounded"
                />
                <span class="text-xs">Default</span>
              </div>
            </div>
          {/each}
          {#if (selectMenu.options?.length || 0) < 25}
            <Button variant="outline" size="sm" onclick={addOption} class="w-full">
              <Plus class="h-3 w-3 mr-1" />
              Add Option
            </Button>
          {/if}
        </div>
      {/if}

      <div class="grid grid-cols-2 gap-2">
        <div>
          <Label class="text-xs">Min Values</Label>
          <Input
            type="number"
            value={selectMenu.minValues || ''}
            oninput={(e) => updateSelectMenu({ minValues: e.currentTarget.value ? parseInt(e.currentTarget.value) : undefined })}
            placeholder="0"
            class="h-8"
            min="0"
          />
        </div>
        <div>
          <Label class="text-xs">Max Values</Label>
          <Input
            type="number"
            value={selectMenu.maxValues || ''}
            oninput={(e) => updateSelectMenu({ maxValues: e.currentTarget.value ? parseInt(e.currentTarget.value) : undefined })}
            placeholder="1"
            class="h-8"
            min="1"
          />
        </div>
      </div>

      <div>
        <Label class="text-xs">Workflow</Label>
        <div class="flex gap-2">
          <select
            value={selectMenu.workflow_id || ''}
            onchange={(e) => updateSelectMenu({ workflow_id: e.currentTarget.value || undefined })}
            class="flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs"
          >
            <option value="">Select workflow...</option>
            {#each filteredWorkflows as workflow}
              <option value={workflow.id}>{workflow.name}</option>
            {/each}
          </select>
          {#if onCreateWorkflow}
            <Button 
              variant="outline" 
              size="sm" 
              onclick={() => onCreateWorkflow()}
              class="text-xs"
            >
              <Plus class="h-3 w-3 mr-1" />
              New
            </Button>
          {/if}
        </div>
      </div>

      <div>
        <label class="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={selectMenu.disabled || false}
            onchange={(e) => updateSelectMenu({ disabled: e.currentTarget.checked })}
            class="rounded"
          />
          <span class="text-xs">Disabled</span>
        </label>
      </div>
    {:else}
      <Button variant="outline" size="sm" onclick={() => updateSelectMenu({})} class="w-full">
        <Plus class="h-4 w-4 mr-2" />
        Add Select Menu
      </Button>
    {/if}
  </CardContent>
</Card>


