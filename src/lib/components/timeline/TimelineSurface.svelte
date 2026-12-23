<script lang="ts">
  import { flip } from 'svelte/animate';
  import { onMount, tick } from 'svelte';
  import TimelineViewportControls from './TimelineViewportControls.svelte';
  import TimelineTooltipBody from './TimelineTooltipBody.svelte';
  import {
    buildTimelineTicks,
    clamp,
    computeTimelineScale,
    formatLocalDateTime,
    getViewportFromScroll,
    getVisibleLaneIdsForWindow,
    viewportStartToScrollLeft,
    type TimelineDomain,
    type TimelineLane,
    type TimelinePointItem,
    type TimelineRangeItem,
    type TimelineViewport,
    type TimelineZoomPreset
  } from './model.js';

  let {
    domain,
    lanes = [],
    ranges = [],
    points = [],
    presets,
    railLabel = 'Timeline',
    emptyTitle = 'No timeline data',
    emptyDescription = 'There is nothing to render for this timeline.',
    emptyWindowTitle = 'Nothing in this window',
    emptyWindowDescription = 'Drag or zoom to reveal more timeline activity.',
    rowHeight = 58,
    maxHeight = 'auto',
    hideEmptyLanes = false,
    showAvatars = true,
    onViewportChange = (_viewport: TimelineViewport) => {},
    ariaLabel = 'Timeline'
  }: {
    domain: TimelineDomain;
    lanes?: TimelineLane[];
    ranges?: TimelineRangeItem[];
    points?: TimelinePointItem[];
    presets: TimelineZoomPreset[];
    railLabel?: string;
    emptyTitle?: string;
    emptyDescription?: string;
    emptyWindowTitle?: string;
    emptyWindowDescription?: string;
    rowHeight?: number;
    maxHeight?: string;
    hideEmptyLanes?: boolean;
    showAvatars?: boolean;
    onViewportChange?: (viewport: TimelineViewport) => void;
    ariaLabel?: string;
  } = $props();

  let scrollerEl = $state<HTMLDivElement | null>(null);
  let containerWidth = $state(960);
  let scrollLeft = $state(0);
  let selectedPresetKey = $state(presets[presets.length - 1]?.key ?? 'all');
  let hoveredTooltip = $state<TimelineRangeItem['tooltip'] | TimelinePointItem['tooltip'] | null>(null);
  let tooltipX = $state(0);
  let tooltipY = $state(0);
  let activePointerId = $state<number | null>(null);
  let dragStartX = $state(0);
  let dragStartScrollLeft = $state(0);
  let isDragging = $state(false);

  const requestedDurationMs = $derived(
    presets.find((preset) => preset.key === selectedPresetKey)?.durationMs ?? null
  );
  const scale = $derived(computeTimelineScale(domain, containerWidth, requestedDurationMs));
  const viewport = $derived(getViewportFromScroll(domain, containerWidth, requestedDurationMs, scrollLeft));
  const ticks = $derived(buildTimelineTicks(domain, viewport.durationMs, scale.pixelsPerMs));
  const pagingDisabled = $derived(scale.contentWidth <= scale.containerWidth + 1);
  const viewportLabel = $derived(
    `${formatLocalDateTime(viewport.startMs)} to ${formatLocalDateTime(viewport.endMs)}`
  );
  const isPannable = $derived(scale.contentWidth > scale.containerWidth + 1);
  const visibleLaneIds = $derived.by(() =>
    getVisibleLaneIdsForWindow(
      lanes,
      ranges,
      points,
      {
        startMs: viewport.startMs,
        endMs: viewport.endMs
      },
      hideEmptyLanes
    )
  );
  const renderedLanes = $derived(
    hideEmptyLanes ? lanes.filter((lane) => visibleLaneIds.has(lane.id)) : lanes
  );

  const rangesByLane = $derived.by(() => {
    const mapped = new Map<string, TimelineRangeItem[]>();
    for (const range of ranges) {
      const laneRanges = mapped.get(range.laneId) ?? [];
      laneRanges.push(range);
      mapped.set(range.laneId, laneRanges);
    }
    return mapped;
  });

  const pointsByLane = $derived.by(() => {
    const mapped = new Map<string, TimelinePointItem[]>();
    for (const point of points) {
      const lanePoints = mapped.get(point.laneId) ?? [];
      lanePoints.push(point);
      mapped.set(point.laneId, lanePoints);
    }
    return mapped;
  });

  function readScrollerWidth() {
    containerWidth = Math.max(scrollerEl?.clientWidth ?? 960, 1);
    scrollLeft = scrollerEl?.scrollLeft ?? 0;
  }

  function setScrollerLeft(nextScrollLeft: number, behavior: ScrollBehavior = 'auto') {
    if (!scrollerEl) return;
    const maxScroll = Math.max(scale.contentWidth - scale.containerWidth, 0);
    const clampedScrollLeft = clamp(nextScrollLeft, 0, maxScroll);
    scrollLeft = clampedScrollLeft;

    if (typeof scrollerEl.scrollTo === 'function') {
      try {
        scrollerEl.scrollTo({ left: clampedScrollLeft, behavior });
      } catch {
        scrollerEl.scrollLeft = clampedScrollLeft;
      }
    } else {
      scrollerEl.scrollLeft = clampedScrollLeft;
    }

    if (scrollerEl.scrollLeft !== clampedScrollLeft) {
      scrollerEl.scrollLeft = clampedScrollLeft;
    }
  }

  function handleScroll() {
    scrollLeft = scrollerEl?.scrollLeft ?? 0;
  }

  function getTimelineAnchorRatio(clientX: number): number {
    if (!scrollerEl) return 0.5;
    const rect = scrollerEl.getBoundingClientRect();
    if (rect.width <= 0) return 0.5;
    return clamp((clientX - rect.left) / rect.width, 0, 1);
  }

  function getSelectedPresetIndex(): number {
    const explicitIndex = presets.findIndex((preset) => preset.key === selectedPresetKey);
    if (explicitIndex !== -1) return explicitIndex;

    const currentDurationMs = requestedDurationMs ?? domain.durationMs;
    let bestIndex = presets.length - 1;
    let bestDistance = Number.POSITIVE_INFINITY;
    presets.forEach((preset, index) => {
      const presetDurationMs = preset.durationMs ?? domain.durationMs;
      const distance = Math.abs(presetDurationMs - currentDurationMs);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });
    return bestIndex;
  }

  function scrollToStart(startMs: number, behavior: ScrollBehavior = 'auto') {
    const nextScrollLeft = viewportStartToScrollLeft(domain, containerWidth, requestedDurationMs, startMs);
    setScrollerLeft(nextScrollLeft, behavior);
  }

  async function applyPreset(key: string, anchorRatio = 0.5, behavior: ScrollBehavior = 'auto') {
    const nextPreset = presets.find((preset) => preset.key === key);
    if (!nextPreset) return;

    const clampedAnchorRatio = clamp(anchorRatio, 0, 1);
    const anchorMs = viewport.startMs + viewport.durationMs * clampedAnchorRatio;
    selectedPresetKey = key;
    await tick();

    const nextDurationMs = nextPreset.durationMs ?? domain.durationMs;
    const nextStartMs = Math.min(
      Math.max(anchorMs - nextDurationMs * clampedAnchorRatio, domain.startMs),
      Math.max(domain.endMs - nextDurationMs, domain.startMs)
    );
    scrollToStart(nextStartMs, behavior);
  }

  async function selectPreset(key: string) {
    await applyPreset(key, 0.5, 'smooth');
  }

  function pageViewport(direction: -1 | 1) {
    const nextStartMs = viewport.startMs + direction * viewport.durationMs * 0.75;
    scrollToStart(nextStartMs, 'smooth');
  }

  function handleWheel(event: WheelEvent) {
    if (!scrollerEl) return;

    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      if (!isPannable) return;
      event.preventDefault();
      setScrollerLeft((scrollerEl.scrollLeft ?? 0) + event.deltaX);
      return;
    }

    if (event.deltaY === 0) return;
    const currentIndex = getSelectedPresetIndex();
    const nextIndex = clamp(currentIndex + (event.deltaY < 0 ? -1 : 1), 0, presets.length - 1);
    if (nextIndex === currentIndex) return;

    event.preventDefault();
    void applyPreset(presets[nextIndex]?.key ?? selectedPresetKey, getTimelineAnchorRatio(event.clientX));
  }

  function handlePointerDown(event: PointerEvent) {
    if (!scrollerEl || event.button !== 0 || !isPannable) return;
    activePointerId = event.pointerId;
    dragStartX = event.clientX;
    dragStartScrollLeft = scrollerEl.scrollLeft ?? 0;
    isDragging = true;
    hideTooltip();
    (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  function handlePointerMove(event: PointerEvent) {
    if (!scrollerEl || activePointerId !== event.pointerId || !isDragging) return;
    const deltaX = event.clientX - dragStartX;
    setScrollerLeft(dragStartScrollLeft - deltaX);
  }

  function stopDragging(target?: EventTarget | null) {
    if (activePointerId != null) {
      (target as HTMLElement | null)?.releasePointerCapture?.(activePointerId);
    }
    activePointerId = null;
    isDragging = false;
  }

  function handlePointerUp(event: PointerEvent) {
    if (activePointerId !== event.pointerId) return;
    stopDragging(event.currentTarget);
  }

  function positionTooltip(event: MouseEvent) {
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const estimatedWidth = 320;
    const estimatedHeight = 160;
    let nextX = event.clientX + 14;
    let nextY = event.clientY + 14;
    if (nextX + estimatedWidth > viewportWidth - 12) nextX = viewportWidth - estimatedWidth - 12;
    if (nextY + estimatedHeight > viewportHeight - 12) nextY = viewportHeight - estimatedHeight - 12;
    tooltipX = Math.max(nextX, 12);
    tooltipY = Math.max(nextY, 12);
  }

  function showTooltip(tooltip: TimelineRangeItem['tooltip'] | TimelinePointItem['tooltip'], event: MouseEvent) {
    hoveredTooltip = tooltip;
    positionTooltip(event);
  }

  function moveTooltip(event: MouseEvent) {
    if (!hoveredTooltip || isDragging) return;
    positionTooltip(event);
  }

  function hideTooltip() {
    hoveredTooltip = null;
  }

  $effect(() => {
    onViewportChange(viewport);
  });

  onMount(() => {
    readScrollerWidth();
    const observer = new ResizeObserver(() => {
      const centerMs = viewport.startMs + viewport.durationMs / 2;
      readScrollerWidth();
      const nextStartMs = Math.min(
        Math.max(centerMs - viewport.durationMs / 2, domain.startMs),
        Math.max(domain.endMs - viewport.durationMs, domain.startMs)
      );
      scrollToStart(nextStartMs);
    });
    if (scrollerEl) observer.observe(scrollerEl);
    return () => observer.disconnect();
  });
</script>

<div class="grid gap-4" style={`max-height:${maxHeight};`}>
  <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
    <div class="grid gap-1">
      <div class="text-sm font-medium text-foreground">{railLabel}</div>
      <div class="text-xs text-muted-foreground">{viewportLabel}</div>
    </div>
    <TimelineViewportControls
      {presets}
      {selectedPresetKey}
      onSelectPreset={selectPreset}
      onPageBack={() => pageViewport(-1)}
      onPageForward={() => pageViewport(1)}
      disablePaging={pagingDisabled}
    />
  </div>

  {#if lanes.length === 0}
    <div class="rounded-xl border border-dashed border-border/80 bg-muted/30 px-6 py-10 text-center">
      <div class="text-base font-semibold text-foreground">{emptyTitle}</div>
      <div class="mt-2 text-sm text-muted-foreground">{emptyDescription}</div>
    </div>
  {:else}
    <div class="grid gap-0 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div class="grid grid-cols-[minmax(72px,220px)_minmax(0,1fr)] border-b border-border/70 bg-muted/40">
        <div class="flex min-h-14 items-center border-r border-border/70 px-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          {railLabel}
        </div>
        <div
          class="overflow-hidden select-none"
          style={isPannable ? `cursor:${isDragging ? 'grabbing' : 'grab'};` : undefined}
          data-testid="timeline-axis-viewport"
          onwheel={handleWheel}
          onpointerdown={handlePointerDown}
          onpointermove={handlePointerMove}
          onpointerup={handlePointerUp}
          onpointercancel={handlePointerUp}
          onlostpointercapture={() => stopDragging()}
        >
          <div
            class="relative min-h-14 will-change-transform"
            data-testid="timeline-axis-track"
            style={`width:${scale.contentWidth}px; transform:translateX(-${scrollLeft}px);`}
          >
            {#each ticks as axisTick}
              <div
                class="absolute inset-y-0 w-px bg-border/60"
                style={`left:${axisTick.leftPx}px;`}
                aria-hidden="true"
              ></div>
              <div
                class="absolute top-0 -translate-x-1/2 px-2 pt-3 text-[11px] font-medium text-muted-foreground"
                style={`left:${axisTick.leftPx}px;`}
              >
                {axisTick.label}
              </div>
            {/each}
          </div>
        </div>
      </div>

      <div class="grid grid-cols-[minmax(72px,220px)_minmax(0,1fr)]">
        <div class="divide-y divide-border/60 bg-muted/20">
          {#if renderedLanes.length === 0}
            <div class="min-h-40 border-r border-border/70"></div>
          {:else}
            {#each renderedLanes as lane (lane.id)}
              <div
                animate:flip={{ duration: 180 }}
                class={`flex h-[var(--row-height)] items-center border-r border-border/70 px-3 ${showAvatars ? 'gap-3' : 'gap-2'}`}
                style={`--row-height:${rowHeight}px;`}
                data-testid={`timeline-lane-${lane.id}`}
              >
                {#if showAvatars}
                  <div class="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border border-border bg-muted" data-testid={`timeline-avatar-${lane.id}`}>
                    {#if lane.avatar}
                      <img src={lane.avatar} alt="" class="h-full w-full object-cover" loading="lazy" />
                    {:else}
                      <div class="flex h-full w-full items-center justify-center text-xs font-semibold text-muted-foreground">
                        {lane.compactLabel || lane.label.slice(0, 2)}
                      </div>
                    {/if}
                  </div>
                {/if}
                <div class="min-w-0 flex-1">
                  <div
                    class="truncate text-sm font-semibold text-foreground"
                    style={lane.accentColor ? `color:${lane.accentColor};` : undefined}
                    title={lane.label}
                  >
                    {lane.label}
                  </div>
                  {#if lane.secondaryLabel}
                    <div class="truncate text-xs text-muted-foreground">{lane.secondaryLabel}</div>
                  {/if}
                </div>
                {#if lane.isActive}
                  <div class="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.16)]" aria-label="Active"></div>
                {/if}
              </div>
            {/each}
          {/if}
        </div>

        <div
          bind:this={scrollerEl}
          class="overflow-x-auto overflow-y-hidden bg-card select-none"
          style={isPannable ? `cursor:${isDragging ? 'grabbing' : 'grab'};` : undefined}
          data-testid="timeline-scroll-region"
          aria-label={ariaLabel}
          onscroll={handleScroll}
          onwheel={handleWheel}
          onpointerdown={handlePointerDown}
          onpointermove={handlePointerMove}
          onpointerup={handlePointerUp}
          onpointercancel={handlePointerUp}
          onlostpointercapture={() => stopDragging()}
        >
          <div
            class="relative"
            style={`width:${Math.max(scale.contentWidth, containerWidth)}px; min-height:${Math.max(renderedLanes.length * rowHeight, 160)}px;`}
          >
            {#if renderedLanes.length === 0}
              <div class="flex min-h-40 items-center justify-center px-6 text-center">
                <div>
                  <div class="text-base font-semibold text-foreground">{emptyWindowTitle}</div>
                  <div class="mt-2 text-sm text-muted-foreground">{emptyWindowDescription}</div>
                </div>
              </div>
            {:else}
              {#each renderedLanes as lane (lane.id)}
                <div
                  animate:flip={{ duration: 180 }}
                  class="relative border-b border-border/60"
                  style={`height:${rowHeight}px; min-height:${rowHeight}px;`}
                >
                  <div class="absolute inset-0 bg-gradient-to-r from-muted/20 via-transparent to-muted/10"></div>
                  {#each ticks as gridTick}
                    <div
                      class="absolute inset-y-0 w-px bg-border/50"
                      style={`left:${gridTick.leftPx}px;`}
                      aria-hidden="true"
                    ></div>
                  {/each}

                  {#each rangesByLane.get(lane.id) ?? [] as range}
                    {@const leftPx = (range.startMs - domain.startMs) * scale.pixelsPerMs}
                    {@const widthPx = Math.max((range.endMs - range.startMs) * scale.pixelsPerMs, 10)}
                    <button
                      type="button"
                      class="absolute top-1/2 -translate-y-1/2 rounded-full border border-white/15 shadow-sm transition duration-150 hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-ring"
                      style={`left:${leftPx}px; width:${widthPx}px; height:18px; background:${range.color ?? 'hsl(var(--primary))'}; opacity:${range.isActive ? 1 : 0.8};`}
                      aria-label={range.tooltip.title}
                      data-testid={`timeline-range-${range.id}`}
                      onmouseenter={(event) => showTooltip(range.tooltip, event)}
                      onmousemove={moveTooltip}
                      onmouseleave={hideTooltip}
                    ></button>
                  {/each}

                  {#each pointsByLane.get(lane.id) ?? [] as point}
                    {@const leftPx = (point.timestampMs - domain.startMs) * scale.pixelsPerMs}
                    <button
                      type="button"
                      class="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-background/80 shadow-sm transition duration-150 hover:scale-105 focus:outline-none focus:ring-2 focus:ring-ring"
                      style={`left:${leftPx}px; background:${point.color ?? 'hsl(var(--primary))'};`}
                      aria-label={point.tooltip.title}
                      data-testid={`timeline-point-${point.id}`}
                      onmouseenter={(event) => showTooltip(point.tooltip, event)}
                      onmousemove={moveTooltip}
                      onmouseleave={hideTooltip}
                    ></button>
                  {/each}
                </div>
              {/each}
            {/if}
          </div>
        </div>
      </div>
    </div>

    {#if hoveredTooltip}
      <div
        class="pointer-events-none fixed z-[60] rounded-md border bg-popover px-3 py-2 shadow-lg"
        style={`left:${tooltipX}px; top:${tooltipY}px;`}
        data-testid="timeline-hover-tooltip"
      >
        <TimelineTooltipBody
          title={hoveredTooltip.title}
          subtitle={hoveredTooltip.subtitle}
          lines={hoveredTooltip.lines ?? []}
          avatar={hoveredTooltip.avatar}
        />
      </div>
    {/if}
  {/if}
</div>
