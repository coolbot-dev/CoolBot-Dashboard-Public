<script lang="ts">
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Plus, Trash2 } from 'lucide-svelte';
  import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';

  type ButtonStyle = 'primary' | 'secondary' | 'success' | 'danger' | 'link';

  export interface ButtonDefinition {
    label: string;
    style: ButtonStyle;
    emoji?: string;
    workflow_id?: string; // ID of child workflow
    disabled?: boolean;
  }

  let { 
    buttons = $bindable([]),
    availableWorkflows = $bindable([] as Array<{ id: string; name: string; type?: string }>),
    onCreateWorkflow
  }: { 
    buttons: ButtonDefinition[];
    availableWorkflows?: Array<{ id: string; name: string; type?: string }>;
    onCreateWorkflow?: (buttonIndex: number) => void;
  } = $props();
  
  // Filter workflows to only show BUTTON_HANDLER type
  const filteredWorkflows = $derived(
    availableWorkflows.filter(w => !w.type || w.type === 'BUTTON_HANDLER')
  );

  function addButton() {
    if (buttons.length >= 5) return;
    buttons = [...buttons, { label: '', style: 'primary', disabled: false }];
  }

  function removeButton(index: number) {
    buttons = buttons.filter((_, i) => i !== index);
  }

  function updateButton(index: number, updates: Partial<ButtonDefinition>) {
    buttons = buttons.map((btn, i) => i === index ? { ...btn, ...updates } : btn);
  }
</script>

<Card>
  <CardHeader>
    <CardTitle>Buttons</CardTitle>
  </CardHeader>
  <CardContent class="space-y-3">
    {#each buttons as button, index}
      <div class="border rounded-lg p-3 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium">Button {index + 1}</span>
          <Button variant="ghost" size="sm" onclick={() => removeButton(index)}>
            <Trash2 class="h-4 w-4" />
          </Button>
        </div>

        <div>
          <Label class="text-xs">Label</Label>
          <Input
            value={button.label}
            oninput={(e) => updateButton(index, { label: e.currentTarget.value })}
            placeholder="Button label"
            class="h-8"
          />
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div>
            <Label class="text-xs">Style</Label>
            <select
              value={button.style}
              onchange={(e) => updateButton(index, { style: e.currentTarget.value as ButtonStyle })}
              class="w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
            >
              <option value="primary">Primary</option>
              <option value="secondary">Secondary</option>
              <option value="success">Success</option>
              <option value="danger">Danger</option>
              <option value="link">Link</option>
            </select>
          </div>
          <div>
            <Label class="text-xs">Emoji (optional)</Label>
            <Input
              value={button.emoji || ''}
              oninput={(e) => updateButton(index, { emoji: e.currentTarget.value || undefined })}
              placeholder="😀"
              class="h-8"
            />
          </div>
        </div>

        <div>
          <Label class="text-xs">Workflow</Label>
          <div class="flex gap-2">
            <select
              value={button.workflow_id || ''}
              onchange={(e) => updateButton(index, { workflow_id: e.currentTarget.value || undefined })}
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
                onclick={() => onCreateWorkflow(index)}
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
              checked={button.disabled || false}
              onchange={(e) => updateButton(index, { disabled: e.currentTarget.checked })}
              class="rounded"
            />
            <span class="text-xs">Disabled</span>
          </label>
        </div>
      </div>
    {/each}

    {#if buttons.length < 5}
      <Button variant="outline" size="sm" onclick={addButton} class="w-full">
        <Plus class="h-4 w-4 mr-2" />
        Add Button
      </Button>
    {/if}
  </CardContent>
</Card>

