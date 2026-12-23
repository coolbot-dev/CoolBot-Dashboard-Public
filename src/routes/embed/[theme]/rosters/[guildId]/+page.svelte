<script lang="ts">
  import type { PageData } from './$types';
  import { page } from '$app/state';
  import { DEFAULT_BRAND_NAME } from '$lib/config/brandConstants';
  import RosterShowcaseCard from '$lib/components/roster/RosterShowcaseCard.svelte';
  import { embedRostersStore } from '$lib/stores/embedRostersStore';

  const brandName = $derived(page.data.site?.brandName ?? DEFAULT_BRAND_NAME);

  let { data }: { data: PageData } = $props();
  let embedData = $state<{
    guild: { name: string; iconUrl?: string } | null;
    cards: any[];
    pageTitle: string | null;
    pageDescription: string | null;
    logoUrl: string | null;
    error: string | null;
  } | null>(null);
  let loading = $state(true);

  const cards = $derived(embedData?.cards ?? data.cards ?? []);
  const error = $derived(embedData?.error ?? data.error);
  const guildId = $derived(data.guildId ?? '');
  const theme = $derived(data.theme ?? 'light');
  const meta = $derived(data.meta ?? null);
  const pageDescription = $derived(embedData?.pageDescription ?? data.pageDescription ?? null);
  const logoUrl = $derived(embedData?.logoUrl ?? data.logoUrl ?? null);
  const pageTitle = $derived(embedData?.pageTitle ?? data.pageTitle ?? null);
  const guild = $derived(embedData?.guild ?? data.guild ?? null);
  const headerTitle = $derived(pageTitle?.trim() || (guild?.name ? `${brandName} × ${guild.name} Rosters` : 'Rosters'));

  $effect(() => {
    const gid = guildId;
    if (!gid) return;
    embedData = null;
    embedRostersStore.reset();
  });

  $effect(() => {
    if (!guildId || embedData !== null) return;
    loading = true;
    const controller = new AbortController();
    fetch(`/api/embed/rosters/${guildId}`, { signal: controller.signal })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          const next = {
            guild: null,
            cards: [],
            pageTitle: null,
            pageDescription: null,
            logoUrl: null,
            error: json?.error || (res.status === 404 ? 'Not found' : 'Failed to load')
          };
          embedData = next;
          embedRostersStore.set(next);
          return;
        }
        const d = json?.data ?? json;
        const next = {
          guild: d?.guildName != null ? { name: d.guildName, iconUrl: d.guildIconUrl } : null,
          cards: Array.isArray(d?.cards) ? d.cards : [],
          pageTitle: d?.pageTitle ?? null,
          pageDescription: d?.pageDescription ?? null,
          logoUrl: d?.logoUrl ?? null,
          error: null
        };
        embedData = next;
        embedRostersStore.set(next);
      })
      .catch((e) => {
        if (e?.name !== 'AbortError') {
          const next = {
            guild: null,
            cards: [],
            pageTitle: null,
            pageDescription: null,
            logoUrl: null,
            error: 'Failed to load'
          };
          embedData = next;
          embedRostersStore.set(next);
        }
      })
      .finally(() => {
        loading = false;
      });
    return () => controller.abort();
  });
</script>

<svelte:head>
  {#if meta}
    <title>{meta.title}</title>
    <meta name="description" content={meta.description} />
    <meta property="og:type" content="website" />
    <meta property="og:url" content={meta.url} />
    <meta property="og:site_name" content={brandName} />
    <meta property="og:title" content={meta.title} />
    <meta property="og:description" content={meta.description} />
    <meta property="og:image" content={meta.image} />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
  {:else}
    <title>{brandName} Rosters</title>
  {/if}
</svelte:head>

<div class="embed-rosters-page">
  <h1 class="embed-page-header">{headerTitle}</h1>

  {#if error && !data.guild}
    <p class="embed-message embed-error">{error}</p>
  {:else if error}
    <p class="embed-message embed-error">{error}</p>
  {:else if pageDescription}
    <p class="embed-message embed-description">{pageDescription}</p>
  {/if}

  {#if logoUrl}
    <div class="embed-banner-wrap">
      <img src={logoUrl} alt="" class="embed-banner" />
    </div>
  {/if}

  {#if loading && !embedData}
    <div class="embed-rosters-grid embed-skeleton">
      {#each Array(6) as _}
        <div class="embed-skeleton-card"></div>
      {/each}
    </div>
  {:else if cards.length === 0 && !error}
    <p class="embed-message text-muted-foreground">No rosters to show.</p>
  {:else if cards.length > 0}
    <div class="embed-rosters-grid">
      {#each cards as card (card.rosterId)}
        <RosterShowcaseCard {card} />
      {/each}
    </div>
  {/if}
</div>

<style>
  .embed-rosters-page {
    padding: 1rem 1.25rem;
    width: 100%;
    max-width: 72rem;
    margin: 0 auto;
  }
  .embed-page-header {
    font-size: 1.5rem;
    font-weight: 600;
    margin: 0 0 1rem 0;
    line-height: 1.3;
  }
  .embed-message {
    padding: 1rem 0;
    font-size: 0.875rem;
  }
  .embed-error {
    color: hsl(var(--destructive));
  }
  .embed-description {
    color: hsl(var(--muted-foreground));
    margin-bottom: 1rem;
  }
  .embed-banner-wrap {
    width: 100%;
    margin-bottom: 1.25rem;
    border-radius: 0.5rem;
    overflow: hidden;
    border: 1px solid hsl(var(--border));
    background: hsl(var(--muted));
  }
  .embed-banner {
    display: block;
    width: 100%;
    aspect-ratio: 32 / 9;
    object-fit: cover;
    object-position: center;
  }
  .embed-rosters-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 1.25rem;
  }
  @media (max-width: 768px) {
    .embed-rosters-grid {
      grid-template-columns: repeat(2, 1fr);
    }
  }
  @media (max-width: 400px) {
    .embed-rosters-grid {
      grid-template-columns: 1fr;
    }
  }
  .embed-skeleton-card {
    aspect-ratio: 3 / 4;
    border-radius: 0.5rem;
    background: linear-gradient(to right, hsl(var(--muted)) 0%, hsl(var(--muted) / 0.5) 50%, hsl(var(--muted)) 100%);
    background-size: 200% 100%;
    animation: embed-skeleton 1.5s ease-in-out infinite;
  }
  @keyframes embed-skeleton {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }
</style>
