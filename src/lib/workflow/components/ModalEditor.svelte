<script lang="ts">
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Switch } from '$lib/components/ui/switch';
  import { Plus, Trash2 } from 'lucide-svelte';
  import TemplateEditor from './TemplateEditor.svelte';

  type TextInputStyle = 'short' | 'paragraph';

  export interface ModalField {
    label: string;
    placeholder?: string;
    required: boolean;
    style?: TextInputStyle;
    default_value?: string;
    max_length?: number;
    min_length?: number;
  }

  export interface ModalDefinition {
    title: string;
    modal_id?: string;
    workflow_id?: string; // ID of child workflow
    fields?: ModalField[];
  }

  let { 
    modal = $bindable(null as ModalDefinition | null),
    availableWorkflows = $bindable([] as Array<{ id: string; name: string; type?: string }>),
    availableOutputs = $bindable([] as Array<{ label: string; value: string }>),
    onCreateWorkflow
  }: { 
    modal: ModalDefinition | null;
    availableWorkflows?: Array<{ id: string; name: string; type?: string }>;
    availableOutputs?: Array<{ label: string; value: string }>;
    onCreateWorkflow?: () => void;
  } = $props();
  
  // Filter workflows to only show MODAL_HANDLER type
  const filteredWorkflows = $derived(
    availableWorkflows.filter(w => !w.type || w.type === 'MODAL_HANDLER')
  );

  // Ensure fields is always an array
  $effect(() => {
    if (modal && !Array.isArray(modal.fields)) {
      modal = { ...modal, fields: [] };
    }
  });

  function addField() {
    if (!modal) return;
    if (!modal.fields) {
      modal = { ...modal, fields: [] };
    }
    if (modal.fields.length >= 5) return; // Discord modal limit
    modal = { ...modal, fields: [...modal.fields, { label: '', required: false, style: 'short' }] };
  }

  function removeField(index: number) {
    if (!modal || !modal.fields) return;
    modal = { ...modal, fields: modal.fields.filter((_, i) => i !== index) };
  }

  function updateField(index: number, updates: Partial<ModalField>) {
    if (!modal || !modal.fields) return;
    modal = { 
      ...modal, 
      fields: modal.fields.map((field, i) => i === index ? { ...field, ...updates } : field)
    };
  }

  function updateModal(updates: Partial<ModalDefinition>) {
    if (!modal) {
      modal = {
        title: '',
        fields: [],
        ...updates
      };
    } else {
      modal = { ...modal, ...updates };
    }
  }
</script>

<div class="space-y-4">
  <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
    <!-- Editor Panel -->
    <div class="space-y-4">
      {#if modal}
        <div class="space-y-2">
          <Label for="modal-title">Title</Label>
          <TemplateEditor
            value={modal.title || ''}
            onchange={(value) => updateModal({ title: value })}
            placeholder="Modal title (max 45 characters)"
            {availableOutputs}
          />
          <p class="text-xs text-muted-foreground">
            {modal.title?.length || 0}/45 characters
          </p>
        </div>

        <!-- Modal ID is auto-generated, not shown in editor -->

        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <Label>Fields (max 5)</Label>
            {#if (!modal.fields || modal.fields.length < 5)}
              <Button variant="outline" size="sm" onclick={addField}>
                <Plus class="h-3 w-3 mr-1" />
                Add Field
              </Button>
            {/if}
          </div>
          {#if modal.fields && modal.fields.length > 0}
            <div class="space-y-3">
              {#each modal.fields as field, index}
                <div class="border rounded-lg p-3 space-y-2">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-medium">Field {index + 1}</span>
                    <Button variant="ghost" size="sm" onclick={() => removeField(index)}>
                      <Trash2 class="h-3 w-3" />
                    </Button>
                  </div>
                  
                  <div class="space-y-2">
                    <Label class="text-xs">Label</Label>
                    <TemplateEditor
                      value={field.label || ''}
                      onchange={(value) => updateField(index, { label: value })}
                      placeholder="Field label (max 45 characters)"
                      {availableOutputs}
                    />
                    <p class="text-xs text-muted-foreground">
                      {field.label?.length || 0}/45 characters
                    </p>
                  </div>

                  <div class="space-y-2">
                    <Label class="text-xs">Placeholder</Label>
                    <TemplateEditor
                      value={field.placeholder || ''}
                      onchange={(value) => updateField(index, { placeholder: value || undefined })}
                      placeholder="Placeholder text (optional, max 100 characters)"
                      {availableOutputs}
                    />
                    <p class="text-xs text-muted-foreground">
                      {field.placeholder?.length || 0}/100 characters
                    </p>
                  </div>

                  <div class="space-y-2">
                    <Label class="text-xs">Default Value</Label>
                    <TemplateEditor
                      value={field.default_value || ''}
                      onchange={(value) => updateField(index, { default_value: value || undefined })}
                      placeholder="Default value (optional)"
                      {availableOutputs}
                    />
                  </div>

                  <div class="grid grid-cols-2 gap-2">
                    <div class="space-y-2">
                      <Label class="text-xs">Style</Label>
                      <select
                        value={field.style || 'short'}
                        onchange={(e) => updateField(index, { style: e.currentTarget.value as TextInputStyle })}
                        class="w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                      >
                        <option value="short">Short</option>
                        <option value="paragraph">Paragraph</option>
                      </select>
                    </div>
                    <div class="flex items-center gap-2 pt-6">
                      <Switch
                        checked={field.required || false}
                        onclick={() => updateField(index, { required: !field.required })}
                      />
                      <Label class="text-xs cursor-pointer">Required</Label>
                    </div>
                  </div>

                  <div class="grid grid-cols-2 gap-2">
                    <div class="space-y-2">
                      <Label class="text-xs">Min Length</Label>
                      <Input
                        type="number"
                        min="0"
                        max="4000"
                        value={field.min_length?.toString() || ''}
                        oninput={(e) => {
                          const val = e.currentTarget.value;
                          updateField(index, { min_length: val ? parseInt(val) || undefined : undefined });
                        }}
                        placeholder="0"
                        class="h-7 text-xs"
                      />
                    </div>
                    <div class="space-y-2">
                      <Label class="text-xs">Max Length</Label>
                      <Input
                        type="number"
                        min="0"
                        max="4000"
                        value={field.max_length?.toString() || ''}
                        oninput={(e) => {
                          const val = e.currentTarget.value;
                          updateField(index, { max_length: val ? parseInt(val) || undefined : undefined });
                        }}
                        placeholder="4000"
                        class="h-7 text-xs"
                      />
                    </div>
                  </div>
                </div>
              {/each}
            </div>
          {:else}
            <p class="text-xs text-muted-foreground">No fields added yet. Add at least one field.</p>
          {/if}
        </div>

        <div class="space-y-2">
          <Label>Child Workflow</Label>
          <div class="flex gap-2">
            <select
              value={modal.workflow_id || ''}
              onchange={(e) => updateModal({ workflow_id: e.currentTarget.value || undefined })}
              class="flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs h-8"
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
              >
                <Plus class="h-3 w-3 mr-1" />
                New
              </Button>
            {/if}
          </div>
          <p class="text-xs text-muted-foreground">
            Workflow to execute when the modal is submitted. The modal response will be available as variables.
          </p>
        </div>
      {:else}
        <Button variant="outline" size="sm" onclick={() => updateModal({})} class="w-full">
          <Plus class="h-4 w-4 mr-2" />
          Add Modal
        </Button>
      {/if}
    </div>

    <!-- Preview Panel -->
    <div class="lg:sticky lg:top-4 h-fit">
      <div class="border rounded-lg p-4 bg-muted/50">
        <h3 class="text-sm font-semibold mb-3">Preview</h3>
        {#if modal}
          <div class="space-y-3">
            <div class="bg-background border rounded-lg p-3">
              <div class="text-sm font-semibold mb-2">{modal.title || 'Untitled Modal'}</div>
              {#if modal.fields && modal.fields.length > 0}
                <div class="space-y-2">
                  {#each modal.fields as field}
                    <div class="space-y-1">
                      <div class="text-xs font-medium text-muted-foreground">
                        {field.label || 'Untitled Field'}
                        {#if field.required}
                          <span class="text-red-500">*</span>
                        {/if}
                      </div>
                      <div class="bg-muted rounded px-2 py-1 text-xs text-muted-foreground min-h-[24px]">
                        {field.placeholder || (field.default_value ? field.default_value : '') || 'Enter text...'}
                      </div>
                      {#if field.max_length || field.min_length}
                        <div class="text-xs text-muted-foreground">
                          {field.min_length ? `Min: ${field.min_length}` : ''}
                          {field.min_length && field.max_length ? ' • ' : ''}
                          {field.max_length ? `Max: ${field.max_length}` : ''}
                        </div>
                      {/if}
                    </div>
                  {/each}
                </div>
              {:else}
                <p class="text-xs text-muted-foreground">No fields configured</p>
              {/if}
            </div>
            {#if modal.workflow_id}
              <div class="text-xs text-muted-foreground">
                ✓ Linked to workflow
              </div>
            {/if}
          </div>
        {:else}
          <p class="text-xs text-muted-foreground">No modal configured</p>
        {/if}
      </div>
    </div>
  </div>
</div>
