<script lang="ts">
  import { page } from '$app/stores';
  import MobileSwitchPrompt from '$lib/components/MobileSwitchPrompt.svelte';

  let { data, children } = $props();
  
  // Check if we're on a mobile route
  let isMobileRoute = $derived($page.url.pathname.startsWith('/m/'));
  // Check if we're on an /s or /u route (uses its own layout)
  let isSRoute = $derived($page.url.pathname.startsWith('/s/'));
  let isURoute = $derived($page.url.pathname.startsWith('/u/'));
</script>

{#if isSRoute || isURoute}
  {#if children}{@render children()}{/if}
{:else}
  <div class="dashboard-layout" class:mobile-route={isMobileRoute}>
    <main class="main-content" class:mobile-route={isMobileRoute}>
      {#if children}{@render children()}{/if}
    </main>
  </div>
{/if}

<!-- Mobile switch prompt for roster pages -->
<MobileSwitchPrompt />



<style>
  .dashboard-layout {
    display: flex;
    background: #353535;
  }

  .dashboard-layout.mobile-route {
    background: #1a1a1a; /* Mobile background color */
  }

  .main-content {
    flex: 1;
    margin-left: var(--main-left, 220px); /* default, overridden by body classes */
    padding: 1rem 1.25rem;
    background: #353535;
  }

  .main-content.mobile-route {
    margin-left: 0; /* No sidebar on mobile */
    padding: 0; /* Mobile pages control their own padding */
    background: #1a1a1a; /* Mobile background color */
  }

  /* Commands routes: reduced left margin and full-width */
  :global(body.commands-compact) {
    --cmd-left: 25px; /* small gutter next to sidebar */
  }
  :global(body.commands-compact) .main-content {
    margin-left: var(--cmd-left) !important;
    width: calc(100vw - var(--cmd-left)) !important;
    max-width: none !important;
    padding-left: 0 !important;
    padding-right: 0 !important;
  }

  /* Remove inner page padding on commands routes so content uses full slot width */
  .main-content:has(:global(.commands-page)) :global(.wrap),
  .main-content:has(:global(.commands-new)) :global(.wrap) {
    padding-left: 0;
    padding-right: 0;
  }

  /* Remove padding for compboards page to allow full width usage */
  .main-content:has(:global(.tracker-flex-layout)) {
    padding: 0;
  }

  @media (max-width: 768px) {
    .main-content {
      margin-left: 0;
      padding: 1rem;
    }

    /* Remove padding for compboards page on mobile too */
    .main-content:has(:global(.tracker-flex-layout)) {
      padding: 0;
    }
  }
</style>
