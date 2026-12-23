<script lang="ts">
  import { page } from '$app/state';
  import { DEFAULT_BRAND_NAME, DEFAULT_SITE_URL } from '$lib/config/brandConstants';
  import { embedRostersStore } from '$lib/stores/embedRostersStore';

  let { data, children } = $props();
  const site = $derived(page.data.site);
  const brandName = $derived(site?.brandName ?? DEFAULT_BRAND_NAME);
  const siteUrl = $derived(site?.siteUrl ?? DEFAULT_SITE_URL);
  const guildName = $derived($embedRostersStore?.guild?.name ?? data.guild?.name ?? null);
</script>

<header class="embed-header">
  <a href={siteUrl} target="_blank" rel="noopener" class="embed-brand">
    <span class="embed-brand-text">{brandName}</span>
    {#if guildName}
      <span class="embed-brand-sep" aria-hidden="true">×</span>
      <span class="embed-brand-server">{guildName}</span>
    {/if}
    <span class="embed-brand-sub">Rosters</span>
  </a>
</header>
{#if children}{@render children()}{/if}

<style>
  .embed-header {
    flex-shrink: 0;
    position: sticky;
    top: 0;
    z-index: 10;
    padding: 0.5rem 1rem;
    border-bottom: 1px solid hsl(var(--border));
    background: hsl(var(--background));
    box-shadow: 0 1px 0 0 hsl(var(--border));
  }
  .embed-brand {
    display: inline-flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0.35rem 0.5rem;
    text-decoration: none;
    color: hsl(var(--foreground));
    font-weight: 600;
  }
  .embed-brand:hover {
    color: hsl(var(--primary));
  }
  .embed-brand-text {
    font-size: 1rem;
  }
  .embed-brand-sep {
    font-size: 0.9rem;
    font-weight: 400;
    color: hsl(var(--muted-foreground));
    opacity: 0.9;
  }
  .embed-brand-server {
    font-size: 1rem;
  }
  .embed-brand-sub {
    font-size: 0.75rem;
    font-weight: 400;
    color: hsl(var(--muted-foreground));
  }

  /* League theme: set link to gold so Cool Bot + Server name are gold; override × to white */
  :global(.embed-root.league .embed-header .embed-brand) {
    color: hsl(46 72% 58%) !important;
  }
  :global(.embed-root.league .embed-header .embed-brand-sep) {
    color: hsl(0 0% 100%) !important;
  }
  :global(.embed-root.league .embed-header .embed-brand-sub) {
    color: hsl(0 0% 85%) !important;
  }
  :global(.embed-root.league .embed-header .embed-brand:hover) {
    color: hsl(46 85% 65%) !important;
  }
  :global(.embed-root.league .embed-header .embed-brand:hover .embed-brand-sep) {
    color: hsl(0 0% 100%) !important;
  }
</style>
