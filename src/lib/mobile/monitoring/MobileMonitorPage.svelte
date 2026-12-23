<script lang="ts">
  import { ExternalLink } from 'lucide-svelte';

  type StatTone = 'success' | 'warning' | undefined;

  type Stat = {
    label: string;
    value: string;
    tone?: StatTone;
  };

  type MetaRow = { label: string; value: string };

  type SectionItem = {
    title: string;
    eyebrow?: string;
    body?: string;
    meta?: MetaRow[];
  };

  type Section = {
    title: string;
    description?: string;
    empty?: string;
    items: SectionItem[];
  };

  type Action = {
    label: string;
    href: string;
    tone?: 'secondary' | 'primary';
  };

  let {
    eyebrow,
    title,
    description,
    desktopHref,
    error = null,
    stats = [],
    sections = [],
    actions = []
  }: {
    eyebrow: string;
    title: string;
    description: string;
    desktopHref: string;
    error?: string | null;
    stats?: Stat[];
    sections?: Section[];
    actions?: Action[];
  } = $props();

  function statToneClass(tone: StatTone): string {
    switch (tone) {
      case 'success':
        return 'border-emerald-500/40 bg-emerald-500/5';
      case 'warning':
        return 'border-amber-500/40 bg-amber-500/5';
      default:
        return 'border-border bg-card';
    }
  }
</script>

<div class="mx-auto flex min-h-dvh max-w-lg flex-col gap-6 px-4 pb-10 pt-6 text-foreground">
  <header class="space-y-2">
    <p class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{eyebrow}</p>
    <h1 class="text-2xl font-semibold tracking-tight">{title}</h1>
    <p class="text-sm leading-relaxed text-muted-foreground">{description}</p>
    <a
      class="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
      href={desktopHref}
    >
      Edit on desktop
      <ExternalLink class="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
    </a>
  </header>

  {#if error}
    <div
      class="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
      role="alert"
    >
      {error}
    </div>
  {/if}

  {#if stats.length}
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {#each stats as stat (stat.label)}
        <div
          class="rounded-lg border px-3 py-2 shadow-sm {statToneClass(stat.tone)}"
        >
          <p class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {stat.label}
          </p>
          <p class="mt-1 text-sm font-semibold">{stat.value}</p>
        </div>
      {/each}
    </div>
  {/if}

  <div class="flex flex-col gap-8">
    {#each sections as section (section.title)}
      <section class="space-y-3">
        <div>
          <h2 class="text-lg font-semibold">{section.title}</h2>
          {#if section.description}
            <p class="mt-1 text-sm text-muted-foreground">{section.description}</p>
          {/if}
        </div>

        {#if section.items.length === 0 && section.empty}
          <p class="rounded-lg border border-dashed border-border bg-muted/30 px-3 py-4 text-center text-sm text-muted-foreground">
            {section.empty}
          </p>
        {:else}
          <div class="flex flex-col gap-3">
            {#each section.items as item (item.title + (item.eyebrow ?? ''))}
              <article class="rounded-xl border border-border bg-card p-4 shadow-sm">
                {#if item.eyebrow}
                  <p class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {item.eyebrow}
                  </p>
                {/if}
                <h3 class="text-base font-semibold">{item.title}</h3>
                {#if item.body}
                  <p class="mt-2 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                {/if}
                {#if item.meta?.length}
                  <dl class="mt-3 grid gap-2 text-sm">
                    {#each item.meta as row (row.label)}
                      <div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 border-t border-border/60 pt-2 first:border-t-0 first:pt-0">
                        <dt class="text-muted-foreground">{row.label}</dt>
                        <dd class="max-w-[65%] text-right font-medium break-words">{row.value}</dd>
                      </div>
                    {/each}
                  </dl>
                {/if}
              </article>
            {/each}
          </div>
        {/if}
      </section>
    {/each}
  </div>

  {#if actions.length}
    <div class="flex flex-wrap gap-2">
      {#each actions as action (action.href + action.label)}
        <a
          class="inline-flex items-center justify-center rounded-md border px-3 py-2 text-sm font-medium transition-colors {action.tone ===
          'secondary'
            ? 'border-border bg-secondary text-secondary-foreground hover:bg-secondary/80'
            : 'border-primary bg-primary text-primary-foreground hover:bg-primary/90'}"
          href={action.href}
        >
          {action.label}
        </a>
      {/each}
    </div>
  {/if}
</div>
