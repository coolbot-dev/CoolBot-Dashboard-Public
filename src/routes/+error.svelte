<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import type { SiteConfig } from '$lib/config/siteConfig';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { AlertCircle, Home, ArrowLeft, AlertTriangle, XCircle } from 'lucide-svelte';
  
  // Get error details from page store (SvelteKit error page pattern)
  const status = $page.status;
  const message = $page.error?.message || 'Something went wrong';
  const site = ($page.data as { site?: SiteConfig })?.site;
  const brandDomain = site?.brandDomain ?? 'coolbot.dev';
  
  // Determine error type
  const is404 = status === 404;
  const is500 = status >= 500;
  const isApiError = status >= 400 && status < 500 && !is404;
  
  function goHome() {
    goto('/');
  }
  
  function goBack() {
    window.history.back();
  }
</script>

<svelte:head>
  <title>{status} - {is404 ? 'Page Not Found' : is500 ? 'Server Error' : 'Error'} | {brandDomain}</title>
</svelte:head>

<div class="min-h-screen flex items-center justify-center p-4 bg-background">
  <Card class="w-full max-w-2xl">
    <CardHeader class="text-center space-y-4">
      <div class="flex justify-center">
        {#if is404}
          <XCircle class="h-16 w-16 sm:h-24 sm:w-24 text-destructive animate-pulse" />
        {:else if is500}
          <AlertTriangle class="h-16 w-16 sm:h-24 sm:w-24 text-destructive animate-pulse" />
        {:else if isApiError}
          <AlertCircle class="h-16 w-16 sm:h-24 sm:w-24 text-destructive animate-pulse" />
        {:else}
          <XCircle class="h-16 w-16 sm:h-24 sm:w-24 text-destructive animate-pulse" />
        {/if}
      </div>
      
      <div class="space-y-2">
        <h1 class="text-6xl sm:text-8xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
          {status}
        </h1>
        <CardTitle class="text-2xl sm:text-3xl">
          {#if is404}
            Page Not Found
          {:else if is500}
            Server Error
          {:else if isApiError}
            API Error
          {:else}
            Something Went Wrong
          {/if}
        </CardTitle>
      </div>
    </CardHeader>
    
    <CardContent class="space-y-6 text-center">
      <CardDescription class="text-lg">
        {#if is404}
          The page you're looking for doesn't exist or has been moved.
        {:else if is500}
          We're experiencing technical difficulties. Please try again later.
        {:else if isApiError}
          {message}
        {:else}
          {message}
        {/if}
      </CardDescription>
      
      <div class="flex flex-col sm:flex-row gap-3 justify-center">
        <Button onclick={goHome} class="w-full sm:w-auto">
          <Home class="h-4 w-4 mr-2" />
          Go Home
        </Button>
        <Button variant="outline" onclick={goBack} class="w-full sm:w-auto">
          <ArrowLeft class="h-4 w-4 mr-2" />
          Go Back
        </Button>
      </div>
      
      {#if is404}
        <div class="pt-6 border-t space-y-3">
          <h3 class="text-sm font-semibold text-muted-foreground">You might want to:</h3>
          <div class="flex flex-col sm:flex-row gap-2 justify-center">
            <Button variant="ghost" size="sm" href="/">
              Visit the homepage
            </Button>
            <Button variant="ghost" size="sm" href="/u/select-server">
              Go to dashboard
            </Button>
          </div>
        </div>
      {/if}
    </CardContent>
  </Card>
</div>

