<script lang="ts">
  import { apiStatus } from '$lib/stores/apiStatus';
  import { fade, fly } from 'svelte/transition';
  import { WifiOff, AlertTriangle, Wrench, RefreshCw, X } from 'lucide-svelte';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Separator } from '$lib/components/ui/separator';
  
  // Props
  interface Props {
    showRetry?: boolean;
    autoRetryDelay?: number; // in seconds
  }
  
  let { showRetry = true, autoRetryDelay = 30 }: Props = $props();
  
  // Local state
  let retryCountdown = $state(0);
  
  // Reactive values
  let show = $derived($apiStatus.status === 'offline' || $apiStatus.status === 'error' || $apiStatus.status === 'maintenance');
  let StatusIcon = $derived(getStatusIcon($apiStatus.status));
  let statusTitle = $derived(getStatusTitle($apiStatus.status, $apiStatus.lastError));
  let statusMessage = $derived(getStatusMessage($apiStatus.status, $apiStatus.lastError));
  let statusColor = $derived(getStatusColor($apiStatus.status));
  
  // Auto-retry countdown
  $effect(() => {
    if (show && autoRetryDelay > 0) {
      retryCountdown = autoRetryDelay;
      
      const interval = setInterval(() => {
        retryCountdown--;
        
        if (retryCountdown <= 0) {
          clearInterval(interval);
          handleRetry();
        }
      }, 1000);
      
      return () => clearInterval(interval);
    }
  });
  
  function getStatusIcon(status: string) {
    switch (status) {
      case 'offline':
        return WifiOff;
      case 'error':
        return AlertTriangle;
      case 'maintenance':
        return Wrench;
      default:
        return null;
    }
  }
  
  function getStatusColor(status: string): string {
    switch (status) {
      case 'offline':
        return 'text-destructive';
      case 'error':
        return 'text-destructive';
      case 'maintenance':
        return 'text-yellow-600 dark:text-yellow-500';
      default:
        return 'text-foreground';
    }
  }
  
  function getStatusTitle(status: string, lastError?: any): string {
    if (status === 'error' && lastError?.code === 'DATABASE_UNAVAILABLE') {
      return 'Database Unavailable';
    }
    switch (status) {
      case 'offline':
        return 'Connection Lost';
      case 'error':
        return 'Service Error';
      case 'maintenance':
        return 'Maintenance Mode';
      default:
        return 'All Systems Operational';
    }
  }
  
  function getStatusMessage(status: string, lastError: any): string {
    if (status === 'maintenance') {
      return lastError?.message || 'The service is currently undergoing maintenance. Please check back soon.';
    }
    
    if (status === 'offline') {
      return 'Unable to connect to the API. Please check your internet connection or try again later.';
    }
    
    if (status === 'error') {
      if (lastError?.code === 'DATABASE_UNAVAILABLE') {
        return "The bot's database is currently down. The bot owner has been notified; please try again shortly.";
      }
      if (lastError?.statusCode === 503) {
        return 'The service is temporarily unavailable. Please try again in a few moments.';
      }
      if (lastError?.statusCode === 502 || lastError?.statusCode === 504) {
        return 'The API gateway is experiencing issues. Please try again later.';
      }
      return lastError?.message || 'An unexpected error occurred. Please try again.';
    }
    
    return 'Everything is working normally.';
  }
  
  async function handleRetry() {
    try {
      // Try to ping the API health endpoint
      const response = await fetch('/api/health', {
        method: 'GET',
        cache: 'no-cache'
      });
      
      if (response.ok) {
        apiStatus.setOnline();
        // Reload the page to refresh data
        window.location.reload();
      } else {
        const body = await response.json().catch(() => null);
        apiStatus.setError({
          message: body?.message || 'API health check failed',
          statusCode: response.status,
          code: body?.code,
          timestamp: Date.now()
        });
      }
    } catch (error) {
      apiStatus.setOffline({
        message: 'Failed to reconnect to API',
        timestamp: Date.now()
      });
    }
  }
  
  function handleDismiss() {
    // Allow user to dismiss the overlay (but keep tracking status)
    apiStatus.setOnline();
  }
</script>

{#if show}
  <div 
    class="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
    transition:fade={{ duration: 200 }}
  >
    <div transition:fly={{ y: -20, duration: 300 }}>
      <Card 
        class="w-full max-w-lg border-destructive/50 shadow-xl"
      >
      <CardHeader class="text-center pb-4">
        {#if StatusIcon}
          {@const Icon = StatusIcon}
          <div class="flex justify-center mb-4">
            <div class="relative">
              <Icon 
                class="h-16 w-16 {statusColor} animate-pulse" 
              />
            </div>
          </div>
        {/if}
        <CardTitle class="text-2xl {statusColor}">
          {statusTitle}
        </CardTitle>
        <CardDescription class="text-base mt-2">
          {statusMessage}
        </CardDescription>
      </CardHeader>
      
      <CardContent class="space-y-4">
        {#if $apiStatus.lastError?.endpoint}
          <div class="flex items-center gap-2 text-sm text-muted-foreground">
            <span class="font-medium">Endpoint:</span>
            <code class="px-2 py-1 rounded bg-muted text-xs font-mono">
              {$apiStatus.lastError.endpoint}
            </code>
          </div>
        {/if}
        
        {#if $apiStatus.lastError?.statusCode}
          <div class="flex items-center gap-2 text-sm text-muted-foreground">
            <span class="font-medium">Status Code:</span>
            <span class="px-2 py-1 rounded bg-muted text-xs font-mono">
              {$apiStatus.lastError.statusCode}
            </span>
          </div>
        {/if}
        
        {#if $apiStatus.retryCount > 0}
          <div class="text-sm text-yellow-600 dark:text-yellow-500 font-medium">
            Retry attempts: {$apiStatus.retryCount}
          </div>
        {/if}
        
        <Separator />
        
        <div class="flex flex-col sm:flex-row gap-3 items-center justify-center">
          {#if showRetry}
            <Button 
              onclick={handleRetry}
              variant="default"
              class="w-full sm:w-auto"
            >
              <RefreshCw class="h-4 w-4 mr-2" />
              Retry Now
            </Button>
          {/if}
          
          {#if retryCountdown > 0}
            <div class="text-sm text-muted-foreground font-medium">
              Auto-retry in {retryCountdown}s
            </div>
          {/if}
          
          <Button 
            onclick={handleDismiss}
            variant="outline"
            class="w-full sm:w-auto"
          >
            <X class="h-4 w-4 mr-2" />
            Dismiss
          </Button>
        </div>
        
        <Separator />
        
        <p class="text-xs text-center text-muted-foreground">
          If this issue persists, please contact adamsben.
        </p>
      </CardContent>
    </Card>
    </div>
  </div>
{/if}

