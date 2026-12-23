<script lang="ts">
  import { wsStore } from '$lib/stores/wsStore';
  import { AlertCircle, CheckCircle, Loader, WifiOff } from 'lucide-svelte';

  let wsState = $derived($wsStore.state);
  let wsError = $derived($wsStore.lastError);

  const statusConfig = $derived.by(() => {
    switch (wsState) {
      case 'connected':
        return {
          icon: CheckCircle,
          label: 'Real-time connected',
          color: 'text-green-500',
          bgColor: 'bg-green-500/10',
          show: true
        };
      case 'connecting':
        return {
          icon: Loader,
          label: 'Connecting...',
          color: 'text-blue-500',
          bgColor: 'bg-blue-500/10',
          show: true
        };
      case 'error':
        return {
          icon: AlertCircle,
          label: wsError || 'Connection failed',
          color: 'text-red-500',
          bgColor: 'bg-red-500/10',
          show: true
        };
      case 'disconnected':
      default:
        return {
          icon: WifiOff,
          label: 'Disconnected',
          color: 'text-amber-500',
          bgColor: 'bg-amber-500/10',
          show: true
        };
    }
  });

  const StatusIcon = $derived(statusConfig.icon);
</script>

{#if statusConfig.show}
  <div
    class="inline-flex items-center gap-1.5 md:gap-2 px-2 py-1 md:px-3 md:py-1.5 rounded-md text-xs font-medium {statusConfig.bgColor} {statusConfig.color}"
    title={statusConfig.label}
  >
    <StatusIcon class="h-3.5 w-3.5 shrink-0" />
    <span class="hidden md:inline">{statusConfig.label}</span>
  </div>
{/if}
