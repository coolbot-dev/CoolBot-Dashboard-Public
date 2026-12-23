<script lang="ts">
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import { page } from '$app/state';
  import { Button } from '$lib/components/ui/button';
  import { X, Heart } from 'lucide-svelte';
  import { DEFAULT_DONATE_URL } from '$lib/config/brandConstants';

  interface Props {
    donateUrl?: string;
  }

  let { donateUrl = DEFAULT_DONATE_URL }: Props = $props();

  const DONATION_BANNER_COOKIE = 'donation-banner-dismissed';

  let showBanner = $state(false);

  const hideOnLifecycle = $derived(page.url.pathname.includes('/lifecycle'));

  function getCookie(name: string): string | null {
    if (!browser) return null;
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) {
      return parts.pop()?.split(';').shift() || null;
    }
    return null;
  }

  function setCookie(name: string, value: string, days: number = 365) {
    if (!browser) return;
    const date = new Date();
    date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000);
    const expires = `expires=${date.toUTCString()}`;
    document.cookie = `${name}=${value};${expires};path=/`;
  }

  function dismissBanner(neverShowAgain: boolean = false) {
    if (neverShowAgain) {
      setCookie(DONATION_BANNER_COOKIE, 'true', 365);
    }
    showBanner = false;
  }

  onMount(() => {
    if (browser) {
      const dismissed = getCookie(DONATION_BANNER_COOKIE);
      if (!dismissed) {
        showBanner = true;
      }
    }
  });
</script>

{#if showBanner && !hideOnLifecycle}
  <div class="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-sm animate-in slide-in-from-top-2 fade-in">
    <div class="bg-card border border-border rounded-lg shadow-lg p-4 space-y-3">
      <div class="flex items-start justify-between gap-2">
        <div class="flex-1">
          <div class="flex items-center gap-2 mb-1">
            <Heart class="h-4 w-4 text-red-500 fill-red-500" />
            <h3 class="text-sm font-semibold">Support Cool Bot</h3>
          </div>
          <p class="text-xs text-muted-foreground">
            Help support the development of Cool Bot by making a donation.
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          class="h-6 w-6 flex-shrink-0"
          onclick={() => dismissBanner(false)}
          aria-label="Close"
        >
          <X class="h-4 w-4" />
        </Button>
      </div>
      
      <div class="flex gap-2">
        <Button
          class="flex-1 text-xs"
          size="sm"
          onclick={() => {
            window.open(donateUrl, '_blank', 'noopener,noreferrer');
          }}
        >
          Donate
        </Button>
        <Button
          variant="ghost"
          size="sm"
          class="text-xs"
          onclick={() => dismissBanner(true)}
        >
          Never show again
        </Button>
      </div>
    </div>
  </div>
{/if}

<style>
  @keyframes slide-in-from-top-2 {
    from {
      transform: translate(-50%, -0.5rem);
    }
    to {
      transform: translate(-50%, 0);
    }
  }

  @keyframes fade-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  .animate-in {
    animation-duration: 0.3s;
    animation-timing-function: ease-out;
    animation-fill-mode: both;
  }

  .slide-in-from-top-2 {
    animation-name: slide-in-from-top-2;
  }

  .fade-in {
    animation-name: fade-in;
  }
</style>
