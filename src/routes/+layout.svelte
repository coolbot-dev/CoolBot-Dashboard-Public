<script lang="ts">
  import "../app.css";
  import { page } from "$app/state";
  import ApiErrorOverlay from "$lib/components/ApiErrorOverlay.svelte";
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import { installFetchVisibilityGuard } from '$lib/client/fetchVisibilityGuard';
  import { signIn, signOut } from "@auth/sveltekit/client";
  import { checkApiHealth } from "$lib/utils/apiClient";
  import { wsStore } from '$lib/stores/wsStore';
  import { injectAnalytics } from '@vercel/analytics/sveltekit';
  import { injectSpeedInsights } from '@vercel/speed-insights/sveltekit';
  import { goto, onNavigate } from '$app/navigation';
  import { theme } from '$lib/stores/theme';
  import { Button } from '$lib/components/ui/button';
  import { 
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger
  } from '$lib/components/ui/dropdown-menu';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import ThemePicker from '$lib/components/ThemePicker.svelte';
  import { Home, MessageSquare, LogIn, LogOut, LayoutDashboard, BookOpen } from 'lucide-svelte';
  import Toaster from '$lib/components/toast/Toaster.svelte';
  
  interface Props {
    data: any;
    children?: import('svelte').Snippet
  }
  
  let { data, children }: Props = $props();
  const site = $derived(data.site);
  const user = data.session?.user;
  // Extract page properties for template use
  let pathname = $derived(page.url.pathname);
  let session = $derived(page.data.session);
  let isRefreshingWSJwt = false;
  let lastWSJwtRefreshAt = 0;
  let wsJwtCache: { token: string; expMs: number } | null = null;
  let wsHandlersBound = false;
  let wsEventUnsub: (() => void) | null = null;
  let wsStateUnsub: (() => void) | null = null;
  let wsAuthUnsub: (() => void) | null = null;

  const isDashboardRoute = (path: string) =>
    path.startsWith('/u/') ||
    path.startsWith('/o/') ||
    path.startsWith('/m/') ||
    path.startsWith('/s/');

  function parseJwtExpMs(token: string): number {
    try {
      const payload = token.split('.')[1];
      if (!payload) return 0;

      const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const parsed = JSON.parse(atob(padded));
      const exp = Number(parsed?.exp);
      return Number.isFinite(exp) && exp > 0 ? exp * 1000 : 0;
    } catch {
      return 0;
    }
  }

  async function fetchWSJwt(forceRefresh = false): Promise<string | null> {
    const now = Date.now();

    if (!forceRefresh && wsJwtCache && wsJwtCache.expMs - now > 60_000) {
      return wsJwtCache.token;
    }

    try {
      const response = await fetch('/api/ws-token', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin'
      });

      if (!response.ok) {
        return null;
      }

      const payload = await response.json().catch(() => null);
      const token = typeof payload?.jwt === 'string' ? payload.jwt : null;
      if (!token) {
        return null;
      }

      wsJwtCache = {
        token,
        expMs: parseJwtExpMs(token)
      };

      return token;
    } catch {
      return null;
    }
  }

  // Initialize WebSocket connection
  async function initializeWebSocket() {
    try {
      const { getWSClient } = await import('$lib/client/wsClient');
      const { dispatchWSEvent } = await import('$lib/client/wsEventDispatcher');
      const { wsStore } = await import('$lib/stores/wsStore');

      // Get API base URL from server-rendered page data
      const apiBaseUrl = (data as any).apiBaseUrl || 'http://localhost:8080';
      if (typeof window !== 'undefined') {
        (window as any).__COOLBOT_API_BASE_URL__ = apiBaseUrl;
      }

      const wsClient = getWSClient(apiBaseUrl);
      wsStore.setConnectionState(wsClient.getState());

      const jwt = await fetchWSJwt(false);
      if (!jwt) {
        return;
      }

      if (!wsHandlersBound) {
        wsEventUnsub = wsClient.onEvent((event) => {
          dispatchWSEvent(event);
        });

        wsStateUnsub = wsClient.onStateChange((state) => {
          wsStore.setConnectionState(state);
          if (state === 'error') {
            wsStore.setError('WebSocket connection failed');
          } else if (state === 'connected') {
            wsStore.setError(null);
          }
        });

        wsAuthUnsub = wsClient.onAuthError(async (authError) => {
          if (!authError.expired) {
            wsStore.setError(authError.message || 'WebSocket authentication failed');
            return;
          }

          const now = Date.now();
          const minRefreshIntervalMs = authError.recoverable
            ? 5000
            : 15000;

          if (
            authError.recoverable &&
            now - lastWSJwtRefreshAt < minRefreshIntervalMs
          ) {
            return;
          }

          if (isRefreshingWSJwt) {
            return;
          }

          isRefreshingWSJwt = true;
          lastWSJwtRefreshAt = now;
          wsStore.setError(
            authError.recoverable
              ? 'Session expiring, refreshing realtime token...'
              : 'Session expired, refreshing realtime connection...'
          );

          try {
            const refreshedApiBaseUrl = (page.data as any)?.apiBaseUrl || apiBaseUrl;
            const refreshedClient = getWSClient(refreshedApiBaseUrl);

            const refreshedJwt = await fetchWSJwt(true);
            if (!refreshedJwt) {
              wsStore.setError('Session expired. Please sign in again.');
              await disconnectWebSocket();
              return;
            }

            if (authError.recoverable && refreshedClient.isConnected()) {
              await refreshedClient.reauthenticate(refreshedJwt);
            } else {
              await refreshedClient.connect(refreshedJwt);
              refreshedClient.subscribe([], true);
            }
            wsStore.setError(null);
          } catch (error) {
            console.error('[WS] Failed to recover from token expiration:', error);
            wsStore.setError('Session expired. Refresh the page or sign in again.');
          } finally {
            isRefreshingWSJwt = false;
          }
        });

        wsHandlersBound = true;
      }

      if (wsClient.getState() !== 'connected') {
        await wsClient.connect(jwt);
      }

      // Subscribe to user stream
      wsClient.subscribe([], true);
    } catch (error) {
      console.error('Failed to initialize WebSocket:', error);
    }
  }

  async function disconnectWebSocket() {
    try {
      const { getWSClient } = await import('$lib/client/wsClient');
      const apiBaseUrl = (page.data as any)?.apiBaseUrl || (data as any).apiBaseUrl || 'http://localhost:8080';
      const wsClient = getWSClient(apiBaseUrl);
      wsClient.disconnect();
    } catch (error) {
      console.error('[WS] Failed to disconnect client:', error);
    }
  }

  // Check API health on mount - defer ALL non-critical operations
  onMount(() => {
    let healthCheckInterval: ReturnType<typeof setInterval> | null = null;
    const removeFetchVisibilityGuard = installFetchVisibilityGuard(60000);

    // Initialize theme for dashboard only; embed pages use /embed/[theme]/kb/... and must not get dashboard theme
    if (!pathname.startsWith('/embed/')) {
      theme.init();
    }

    try {
      const perfDebugValue = localStorage.getItem('roster_perf_debug');
      // perf badge removed; only kept for potential future re-enable
      void perfDebugValue;
    } catch {
      // ignore
    }

    // Initialize WebSocket immediately for authenticated dashboard routes.
    if (session?.user?.id && isDashboardRoute(pathname)) {
      void initializeWebSocket();
    }
    
    // Defer ALL non-critical operations to avoid blocking initial render
    // Use requestIdleCallback if available, otherwise setTimeout
    const defer = (callback: () => void) => {
      if (typeof requestIdleCallback !== 'undefined') {
        requestIdleCallback(callback, { timeout: 2000 });
      } else {
        setTimeout(callback, 100);
      }
    };
    
    defer(() => {
      // Initial health check
      checkApiHealth();
      
      // Periodic health check every 5 minutes
      // Skip polling when WebSocket is connected (real-time connection implies API reachability)
      healthCheckInterval = setInterval(
        () => {
          if (get(wsStore).state === 'connected') {
            return;
          }
          if (typeof document !== 'undefined' && document.hidden) {
            return;
          }
          checkApiHealth();
        },
        300000
      );
      
      // Initialize Vercel Analytics & Speed Insights (non-blocking)
      injectAnalytics();
      injectSpeedInsights();

    });

    // Remove focus/visibility-based WebSocket connection logic
    return () => {
      removeFetchVisibilityGuard();
      if (healthCheckInterval) {
        clearInterval(healthCheckInterval);
      }
      wsEventUnsub?.();
      wsStateUnsub?.();
      wsAuthUnsub?.();
      wsEventUnsub = null;
      wsStateUnsub = null;
      wsAuthUnsub = null;
      wsHandlersBound = false;
    };
  });
  $effect(() => {
    const shouldHaveRealtime = Boolean(session?.user?.id) && isDashboardRoute(pathname);

    if (!shouldHaveRealtime) {
      void disconnectWebSocket();
      return;
    }

    void initializeWebSocket();
  });
  
  async function handleSignIn() {
    await signIn("discord");
  }
  
  async function handleSignOut() {
    await signOut();
    goto('/');
  }
  
  onNavigate((_navigation) => {
    // No view transitions — dashboard uses CSS opacity on the inset
  });

</script>

<svelte:head>
  {#if site}
    <meta name="apple-mobile-web-app-title" content={site.brandName} />
    <meta name="title" content={site.brandName} />
    <meta name="description" content="Discord bot for rosters, activity tracking, and guild management." />
    <link rel="canonical" href="{site.siteUrl}/" />
    <meta property="og:site_name" content={site.brandName} />
    <meta property="og:title" content={site.brandName} />
    <meta property="og:description" content="Discord bot for rosters, guild analytics and management." />
    <meta property="og:image" content={site.ogImageUrl} />
    <meta property="og:url" content="{site.siteUrl}/" />
  {/if}
</svelte:head>

<div>

  <!-- Global API Error Overlay - only load for dashboard pages -->
  {#if pathname.startsWith('/u/') || pathname.startsWith('/o/') || pathname.startsWith('/m/') || pathname.startsWith('/s/')}
    <ApiErrorOverlay showRetry={true} autoRetryDelay={30} />
  {/if}
  
  {#if !pathname.startsWith('/u/') && !pathname.startsWith('/o/') && !pathname.startsWith('/m/') && !pathname.startsWith('/s/') && !pathname.startsWith('/embed/')}
    <header class="border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
      <div class="container mx-auto px-4">
        <div class="flex h-16 items-center justify-between">
          <div class="flex items-center gap-8">
            <a href="/" class="flex items-center gap-2 text-xl font-bold text-foreground hover:text-primary transition-colors">
              {site?.brandDomain ?? 'coolbot.dev'}
            </a>
            <nav class="hidden md:flex items-center gap-4">
              <Button variant="ghost" href="/" class={pathname === '/' ? 'bg-accent text-foreground' : 'text-foreground'}>
                <Home class="h-4 w-4 mr-2" />
                Home
              </Button>
              <Button variant="ghost" href="/commands" class={pathname === '/commands' ? 'bg-accent text-foreground' : 'text-foreground'}>
                <MessageSquare class="h-4 w-4 mr-2" />
                Commands
              </Button>
              <Button variant="ghost" href="/kb" class={pathname === '/kb' || pathname.startsWith('/kb/') ? 'bg-accent text-foreground' : 'text-foreground'}>
                <BookOpen class="h-4 w-4 mr-2" />
                Knowledge Base
              </Button>
            </nav>
          </div>
          <div class="flex items-center gap-4">
            <ThemePicker />
            {#if session}
              <DropdownMenu>
                <DropdownMenuTrigger asChild let:builder>
                  {#snippet child({ props })}
                    <Button variant="ghost" class="relative h-10 w-10 rounded-full" builders={[props]}>
                      <Avatar class="h-10 w-10">
                        <AvatarImage src={user?.image} alt={user?.name || 'User'} />
                        <AvatarFallback>{user?.name?.charAt(0).toUpperCase() || 'U'}</AvatarFallback>
                      </Avatar>
                    </Button>
                  {/snippet}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" class="w-56">
                  <DropdownMenuLabel>
                    <div class="flex flex-col space-y-1">
                      <p class="text-sm font-medium leading-none">Signed in as</p>
                      <p class="text-xs leading-none text-muted-foreground">{user?.name || 'User'}</p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem href="/s/select-server">
                    <LayoutDashboard class="mr-2 h-4 w-4" />
                    Dashboard
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onclick={handleSignOut}>
                    <LogOut class="mr-2 h-4 w-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            {:else}
              <Button onclick={handleSignIn}>
                <LogIn class="h-4 w-4 mr-2" />
                Sign in
              </Button>
            {/if}
          </div>
        </div>
      </div>
    </header>
  {/if}

  <div class={pathname.startsWith('/u/') || pathname.startsWith('/o/') || pathname.startsWith('/m/') || pathname.startsWith('/s/') ? 'dashboard-page' : pathname.startsWith('/embed/') ? 'embed-page' : 'page'}>
    {@render children?.()}
  </div>

  <!-- Toast notifications -->
  <Toaster />
</div>

<style>
  :global(body) {
    font-family: var(--font-sans);
    background: hsl(var(--background));
    margin: 0;
    width: 100%;
    overflow-x: hidden;
    color: hsl(var(--foreground));
  }

  .page {
    min-height: calc(100vh - 4rem);
  }

  .dashboard-page {
    margin: 0;
  }

  .embed-page {
    margin: 0;
    min-height: 100vh;
  }
</style>
