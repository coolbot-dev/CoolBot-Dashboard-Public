<!-- "Cool Bot" from straight segments only — angles/diagonals OK; no text, no arcs, square caps -->
<script lang="ts">
  const sw = '4.25';

  /** Core letterforms: C, o, o, l, B stem, B top bowl, B bot bowl, o, t */
  const ortho: readonly string[] = [
    'M8 10 V40 M8 10 H26 M8 40 H26',
    'M32 22 H46 V40 H32 V22',
    'M52 22 H66 V40 H52 V22',
    'M72 10 V40 M70 40 H76',
    'M98 10 V40',
    'M98 10 H116 V24 H98',
    'M98 24 H118 V40 H98',
    'M124 22 H138 V40 H124 V22',
    'M154 14 H172 M163 14 V40'
  ];

  const prism: readonly string[] = [
    ortho[0],
    'M39 22 L46 31 L39 40 L32 31 Z',
    'M59 22 L66 31 L59 40 L52 31 Z',
    ortho[3],
    ortho[4],
    ortho[5],
    ortho[6],
    'M131 22 L138 31 L131 40 L124 31 Z',
    ortho[8]
  ];

  const chamfer: readonly string[] = [
    ortho[0],
    'M34.5 22 H43.5 L46 24.5 V37.5 L43.5 40 H34.5 L32 37.5 V24.5 Z',
    'M54.5 22 H63.5 L66 24.5 V37.5 L63.5 40 H54.5 L52 37.5 V24.5 Z',
    ortho[3],
    ortho[4],
    ortho[5],
    ortho[6],
    'M126.5 22 H135.5 L138 24.5 V37.5 L135.5 40 H126.5 L124 37.5 V24.5 Z',
    ortho[8]
  ];

  /** C with angled entry/exit; B bowls get diagonal “seams”; t with notch */
  const shard: readonly string[] = [
    'M10 10 L8 12 V38 L10 40 M8 12 H24 M8 38 H24',
    'M39 21 L46 30 L39 39 L32 30 Z',
    'M59 21 L66 30 L59 39 L52 30 Z',
    'M72 10 V40 M70 40 H76',
    'M98 10 V40',
    'M98 10 H114 L116 12 V22 L114 24 H98',
    'M98 24 H116 L118 26 V38 L116 40 H98',
    'M131 21 L138 30 L131 39 L124 30 Z',
    'M156 14 H170 M163 14 L165 16 V40'
  ];

  const variants = [
    { id: 'ortho', name: 'Orthogonal terminal', blurb: 'Pure grid — baseline cyber HUD.' },
    { id: 'slant', name: 'Bus skew', blurb: 'Whole lockup sheared like italic data tape.' },
    { id: 'prism', name: 'Prism vowels', blurb: 'Diamond o’s; consonants stay structural.' },
    { id: 'chamfer', name: 'Chamfer cell', blurb: 'Octagonal o’s — fab / PCB vibe.' },
    { id: 'shard', name: 'Shard cut', blurb: 'Angled C entry, diagonal bowl seams, clipped t.' },
    { id: 'chroma', name: 'Chromatic drift', blurb: 'Offset RGB traces — classic glitch-neon stack.' },
    { id: 'matrix', name: 'Matrix frame', blurb: 'Corner brackets + scan rails behind the word.' }
  ] as const;
</script>

<svg class="sr-only" aria-hidden="true" width="0" height="0">
  <defs>
    <linearGradient id="cb-line-pro" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#00f0ff" />
      <stop offset="40%" stop-color="#a855f7" />
      <stop offset="100%" stop-color="#ff2d95" />
    </linearGradient>
    <linearGradient id="cb-line-acid" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#39ff14" />
      <stop offset="50%" stop-color="#00f0ff" />
      <stop offset="100%" stop-color="#bf00ff" />
    </linearGradient>
  </defs>
</svg>

<div class="flex flex-col gap-12">
  {#each variants as v (v.id)}
    <article class="rounded-xl border border-border bg-card/30 p-4 md:p-6" aria-labelledby="cb-h-{v.id}">
      <div class="mb-4">
        <h3 id="cb-h-{v.id}" class="text-base font-semibold tracking-tight text-foreground">{v.name}</h3>
        <p class="mt-1 text-sm text-muted-foreground">{v.blurb}</p>
      </div>

      <div class="grid gap-4 md:grid-cols-2">
        <div class="space-y-2">
          <p class="text-xs font-medium uppercase tracking-wider text-muted-foreground">Basic</p>
          <div
            class="flex min-h-[112px] items-center justify-center bg-muted/25 p-5 ring-1 ring-border/50"
            class:cyber-panel={v.id === 'chroma' || v.id === 'matrix'}
          >
            {#if v.id === 'chroma'}
              <svg class="w-full max-w-lg" viewBox="0 0 288 54" role="img" aria-label="Cool Bot chroma basic">
                <g fill="none" stroke-width={sw} stroke-linecap="square" stroke-linejoin="miter">
                  <g stroke="#ff2d95" opacity="0.55" transform="translate(2.5,1.5)">
                    {#each ortho as d}<path {d} />{/each}
                  </g>
                  <g stroke="#00f0ff" opacity="0.55" transform="translate(-2,-1)">
                    {#each ortho as d}<path {d} />{/each}
                  </g>
                  <g stroke="currentColor">
                    {#each ortho as d}<path {d} />{/each}
                  </g>
                </g>
              </svg>
            {:else if v.id === 'matrix'}
              <svg class="w-full max-w-lg text-foreground" viewBox="0 0 300 58" role="img" aria-label="Cool Bot matrix basic">
                <g fill="none" stroke="currentColor" stroke-width="1" opacity="0.22">
                  <path d="M0 48 L292 10" />
                  <path d="M8 52 L300 14" />
                </g>
                <g fill="none" stroke="currentColor" stroke-width="2" opacity="0.5">
                  <path d="M6 6 V16 M6 6 H22" />
                  <path d="M294 42 V52 M294 52 H278" />
                </g>
                <g
                  fill="none"
                  stroke="currentColor"
                  stroke-width={sw}
                  stroke-linecap="square"
                  stroke-linejoin="miter"
                  transform="translate(14,4)"
                >
                  {#each ortho as d}<path {d} />{/each}
                </g>
              </svg>
            {:else}
              <svg
                class="w-full max-w-lg text-foreground"
                viewBox={v.id === 'slant' ? '0 0 296 56' : '0 0 280 54'}
                role="img"
                aria-label="Cool Bot {v.name} basic"
              >
                <g
                  fill="none"
                  stroke="currentColor"
                  stroke-width={sw}
                  stroke-linecap="square"
                  stroke-linejoin="miter"
                  transform={v.id === 'slant'
                    ? 'translate(148,28) skewX(-11) translate(-148,-28)'
                    : undefined}
                >
                  {#if v.id === 'ortho' || v.id === 'slant'}
                    {#each ortho as d}<path {d} />{/each}
                  {:else if v.id === 'prism'}
                    {#each prism as d}<path {d} />{/each}
                  {:else if v.id === 'chamfer'}
                    {#each chamfer as d}<path {d} />{/each}
                  {:else if v.id === 'shard'}
                    {#each shard as d}<path {d} />{/each}
                  {/if}
                </g>
              </svg>
            {/if}
          </div>
        </div>

        <div class="space-y-2">
          <p class="text-xs font-medium uppercase tracking-wider text-muted-foreground">Pro</p>
          <div
            class="flex min-h-[112px] items-center justify-center bg-muted/25 p-5 ring-1 ring-border/50"
            class:cyber-panel={v.id === 'chroma' || v.id === 'matrix'}
          >
            {#if v.id === 'chroma'}
              <svg class="w-full max-w-lg" viewBox="0 0 288 54" role="img" aria-label="Cool Bot chroma pro">
                <g fill="none" stroke-width={sw} stroke-linecap="square" stroke-linejoin="miter">
                  <g stroke="#ff2d95" opacity="0.7" transform="translate(2.5,1.5)">
                    {#each ortho as d}<path {d} />{/each}
                  </g>
                  <g stroke="#00f0ff" opacity="0.7" transform="translate(-2,-1)">
                    {#each ortho as d}<path {d} />{/each}
                  </g>
                  <g stroke="url(#cb-line-pro)">
                    {#each ortho as d}<path {d} />{/each}
                  </g>
                </g>
              </svg>
            {:else if v.id === 'matrix'}
              <svg class="w-full max-w-lg" viewBox="0 0 300 58" role="img" aria-label="Cool Bot matrix pro">
                <g fill="none" stroke-width="1" opacity="0.35">
                  <path d="M0 48 L292 10" stroke="url(#cb-line-acid)" />
                  <path d="M8 52 L300 14" stroke="url(#cb-line-pro)" />
                </g>
                <g fill="none" stroke="url(#cb-line-pro)" stroke-width="2" opacity="0.85">
                  <path d="M6 6 V16 M6 6 H22" />
                  <path d="M294 42 V52 M294 52 H278" />
                </g>
                <g
                  fill="none"
                  stroke="url(#cb-line-pro)"
                  stroke-width={sw}
                  stroke-linecap="square"
                  stroke-linejoin="miter"
                  transform="translate(14,4)"
                >
                  {#each ortho as d}<path {d} />{/each}
                </g>
              </svg>
            {:else}
              <svg
                class="w-full max-w-lg"
                viewBox={v.id === 'slant' ? '0 0 296 56' : '0 0 280 54'}
                role="img"
                aria-label="Cool Bot {v.name} pro"
              >
                <g
                  fill="none"
                  stroke="url(#cb-line-pro)"
                  stroke-width={sw}
                  stroke-linecap="square"
                  stroke-linejoin="miter"
                  transform={v.id === 'slant'
                    ? 'translate(148,28) skewX(-11) translate(-148,-28)'
                    : undefined}
                >
                  {#if v.id === 'ortho' || v.id === 'slant'}
                    {#each ortho as d}<path {d} />{/each}
                  {:else if v.id === 'prism'}
                    {#each prism as d}<path {d} />{/each}
                  {:else if v.id === 'chamfer'}
                    {#each chamfer as d}<path {d} />{/each}
                  {:else if v.id === 'shard'}
                    {#each shard as d}<path {d} />{/each}
                  {/if}
                </g>
              </svg>
            {/if}
          </div>
        </div>
      </div>
    </article>
  {/each}
</div>

<style>
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .cyber-panel {
    background: linear-gradient(
      165deg,
      hsl(var(--muted) / 0.5) 0%,
      hsl(var(--card) / 0.35) 40%,
      hsl(280 45% 12% / 0.22) 100%
    );
  }

  :global(.dark) .cyber-panel {
    background: linear-gradient(
      165deg,
      hsl(var(--muted) / 0.25) 0%,
      hsl(260 30% 8% / 0.55) 50%,
      hsl(195 60% 6% / 0.45) 100%
    );
  }
</style>
