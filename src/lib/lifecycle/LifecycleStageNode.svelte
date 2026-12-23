<script lang="ts">
  import { Handle, Position, type NodeProps } from '@xyflow/svelte';
  import type { Node } from '@xyflow/svelte';
  import { Badge } from '$lib/components/ui/badge';

  type StageNodeData = { id: string; label: string; isSystem?: boolean; activityMonitorSink?: boolean };
  type StageNodeType = Node<StageNodeData, 'lifecycleStage'>;

  let { id, data, selected }: NodeProps<StageNodeType> = $props();
</script>

<div
  class="lifecycle-stage-node min-w-[140px] max-w-[200px] rounded-lg border-2 bg-card px-3 py-2 shadow-md transition-colors {selected ? 'border-primary ring-2 ring-primary/20' : 'border-border hover:border-muted-foreground/50'}"
  role="button"
  tabindex="0"
>
  <Handle type="target" position={Position.Left} />
  <div class="flex flex-wrap items-center gap-1">
    <span class="text-sm font-semibold">{data?.id ?? id}</span>
    {#if data?.activityMonitorSink}
      <Badge variant="secondary" class="px-1 py-0 text-[10px] font-normal">AM</Badge>
    {:else if data?.isSystem === false}
      <Badge variant="outline" class="px-1 py-0 text-[10px] font-normal">Custom</Badge>
    {:else if data?.isSystem}
      <Badge variant="outline" class="px-1 py-0 text-[10px] font-normal">System</Badge>
    {/if}
  </div>
  {#if data?.label && data.label !== (data?.id ?? id)}
    <div class="text-xs text-muted-foreground">{data.label}</div>
  {/if}
  <Handle type="source" position={Position.Right} />
</div>
