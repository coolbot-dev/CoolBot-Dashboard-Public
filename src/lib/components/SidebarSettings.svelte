<script lang="ts">
  import {
    Dialog,
    DialogContent,
    DialogTitle,
  } from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { sidebarSettings, type NavItemSetting } from '$lib/stores/sidebarSettingsStore';
  import { Eye, EyeOff, GripVertical, RotateCcw, LayoutList } from 'lucide-svelte';

  type ServerGroup = {
    label: string;
    items: string[];
  };

  interface Props {
    open: boolean;
    serverLabels: string[];
    serverGroups?: ServerGroup[];
    selfLabels: string[];
    serverId: string | null;
    user?: { name?: string; image?: string } | null;
  }

  let { open = $bindable(), serverLabels, serverGroups = [], selfLabels, serverId, user }: Props = $props();

  // ── Section nav ────────────────────────────────────────────────────────
  type Section = 'sidebar';
  let activeSection = $state<Section>('sidebar');

  // ── Draft state ────────────────────────────────────────────────────────
  type DraftItem = { label: string; visible: boolean };

  function buildDraft(labels: string[], scopeKey: string): DraftItem[] {
    const scoped = sidebarSettings.getScopedSettings(scopeKey);
    if (!scoped || scoped.items.length === 0) {
      return labels.map((label) => ({ label, visible: true }));
    }
    const ordered = scoped.items
      .filter((s) => labels.includes(s.label))
      .map((s) => ({ label: s.label, visible: s.visible }));
    const seen = new Set(ordered.map((i) => i.label));
    for (const label of labels) {
      if (!seen.has(label)) ordered.push({ label, visible: true });
    }
    return ordered;
  }

  let serverScopeKey = $derived(serverId ?? '__none__');

  let serverDraft = $state<DraftItem[]>([]);
  let selfDraft = $state<DraftItem[]>([]);
  let dragSrcServerLabel = $state<string | null>(null);
  let dragOverServerLabel = $state<string | null>(null);

  $effect(() => {
    if (open) {
      serverDraft = buildDraft(serverLabels, serverScopeKey);
      selfDraft = buildDraft(selfLabels, 'global');
    }
  });

  // ── Drag-to-reorder ────────────────────────────────────────────────────
  let dragSrc = $state<{ group: 'server' | 'self'; index: number } | null>(null);
  let dragOver = $state<{ group: 'server' | 'self'; index: number } | null>(null);

  function onDragStart(group: 'server' | 'self', index: number) {
    dragSrc = { group, index };
  }
  function onDragEnter(group: 'server' | 'self', index: number) {
    if (!dragSrc || dragSrc.group !== group) return;
    dragOver = { group, index };
  }
  function onDrop(group: 'server' | 'self', targetIndex: number) {
    if (!dragSrc || dragSrc.group !== group) return;
    const src = dragSrc.index;
    if (src === targetIndex) return;
    const list = group === 'server' ? serverDraft : selfDraft;
    const next = [...list];
    const [moved] = next.splice(src, 1);
    next.splice(targetIndex, 0, moved);
    if (group === 'server') serverDraft = next;
    else selfDraft = next;
    dragSrc = null;
    dragOver = null;
  }
  function onDragEnd() {
    dragSrc = null;
    dragOver = null;
  }

  function onServerDragStart(label: string) {
    dragSrcServerLabel = label;
  }

  function onServerDragEnter(label: string) {
    if (!dragSrcServerLabel || dragSrcServerLabel === label) return;
    dragOverServerLabel = label;
  }

  function onServerDrop(targetLabel: string) {
    if (!dragSrcServerLabel || dragSrcServerLabel === targetLabel) return;

    const srcIndex = serverDraft.findIndex((item) => item.label === dragSrcServerLabel);
    const targetIndex = serverDraft.findIndex((item) => item.label === targetLabel);
    if (srcIndex === -1 || targetIndex === -1) return;

    const next = [...serverDraft];
    const [moved] = next.splice(srcIndex, 1);
    next.splice(targetIndex, 0, moved);
    serverDraft = next;
    dragSrcServerLabel = null;
    dragOverServerLabel = null;
  }

  function onServerDragEnd() {
    dragSrcServerLabel = null;
    dragOverServerLabel = null;
  }

  function toggleVisible(group: 'server' | 'self', index: number) {
    if (group === 'server') {
      serverDraft = serverDraft.map((item, i) =>
        i === index ? { ...item, visible: !item.visible } : item
      );
    } else {
      selfDraft = selfDraft.map((item, i) =>
        i === index ? { ...item, visible: !item.visible } : item
      );
    }
  }

  // ── Save / Reset ───────────────────────────────────────────────────────
  function toNavItemSettings(draft: DraftItem[]): NavItemSetting[] {
    return draft.map((item, i) => ({ label: item.label, visible: item.visible, order: i }));
  }
  function save() {
    if (serverId) sidebarSettings.saveScopedSettings(serverScopeKey, toNavItemSettings(serverDraft));
    sidebarSettings.saveScopedSettings('global', toNavItemSettings(selfDraft));
    open = false;
  }
  function resetServer() {
    sidebarSettings.resetScope(serverScopeKey);
    serverDraft = buildDraft(serverLabels, serverScopeKey);
  }
  function resetSelf() {
    sidebarSettings.resetScope('global');
    selfDraft = buildDraft(selfLabels, 'global');
  }

  const userInitial = $derived(user?.name?.charAt(0).toUpperCase() ?? 'U');
  let effectiveServerGroups = $derived.by(() => {
    if (serverGroups.length > 0) return serverGroups;
    return serverLabels.length > 0 ? [{ label: 'Features', items: serverLabels }] : [];
  });
  let groupedServerDraft = $derived.by(() =>
    effectiveServerGroups
      .map((group) => ({
        label: group.label,
        items: serverDraft.filter((item) => group.items.includes(item.label))
      }))
      .filter((group) => group.items.length > 0)
  );
</script>

<Dialog bind:open>
  <DialogContent class="max-w-2xl p-0 gap-0 overflow-hidden max-h-[80vh] flex flex-col">

    <!-- Visually hidden title for a11y -->
    <DialogTitle class="sr-only">Settings</DialogTitle>

    <div class="flex flex-1 min-h-0">

      <!-- Left nav -->
      <div class="w-48 flex-shrink-0 border-r border-border flex flex-col">

        <!-- User block -->
        <div class="px-4 py-5 border-b border-border flex items-center gap-3">
          <Avatar class="h-9 w-9 flex-shrink-0">
            <AvatarImage src={user?.image} alt={user?.name ?? 'User'} />
            <AvatarFallback class="text-sm">{userInitial}</AvatarFallback>
          </Avatar>
          <div class="min-w-0">
            <p class="text-sm font-semibold leading-tight truncate">{user?.name ?? 'User'}</p>
            <p class="text-xs text-muted-foreground leading-tight mt-0.5">Settings</p>
          </div>
        </div>

        <!-- Nav items -->
        <nav class="flex-1 p-2 space-y-0.5">
          <button
            onclick={() => activeSection = 'sidebar'}
            class="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors
                   {activeSection === 'sidebar'
                     ? 'bg-accent text-accent-foreground font-medium'
                     : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'}"
          >
            <LayoutList size={15} />
            Sidebar
          </button>
        </nav>

      </div>

      <!-- Right content -->
      <div class="flex-1 flex flex-col min-w-0 min-h-0">

        {#if activeSection === 'sidebar'}
          <div class="px-6 py-4 border-b border-border flex-shrink-0">
            <h2 class="text-sm font-semibold">Sidebar</h2>
            <p class="text-xs text-muted-foreground mt-0.5">Reorder items within each section and hide navigation items.</p>
          </div>

          <div class="flex-1 overflow-y-auto px-6 py-4 space-y-6">

            {#if serverId && serverDraft.length > 0}
              <section>
                <div class="flex items-center justify-between mb-2">
                  <h3 class="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Server</h3>
                  <button
                    onclick={resetServer}
                    class="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                    title="Reset to defaults"
                  >
                    <RotateCcw size={11} />
                    Reset
                  </button>
                </div>
                <div class="space-y-4">
                  {#each groupedServerDraft as group}
                    <div>
                      <h4 class="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/80">
                        {group.label}
                      </h4>
                      <ul class="space-y-0.5" role="list">
                        {#each group.items as item (item.label)}
                          {@const serverIndex = serverDraft.findIndex((entry) => entry.label === item.label)}
                          {@const isDragOver = dragOverServerLabel === item.label && dragSrcServerLabel !== item.label}
                          <li
                            draggable="true"
                            ondragstart={() => onServerDragStart(item.label)}
                            ondragenter={(e) => { e.preventDefault(); onServerDragEnter(item.label); }}
                            ondragover={(e) => e.preventDefault()}
                            ondrop={() => onServerDrop(item.label)}
                            ondragend={onServerDragEnd}
                            class="flex items-center gap-2 rounded-md px-2 py-1.5 select-none transition-colors
                                   {isDragOver ? 'bg-accent ring-1 ring-ring' : 'hover:bg-accent/50'}
                                   {!item.visible ? 'opacity-40' : ''}"
                          >
                            <GripVertical size={13} class="text-muted-foreground cursor-grab flex-shrink-0" />
                            <span class="flex-1 text-sm">{item.label}</span>
                            <button
                              onclick={() => toggleVisible('server', serverIndex)}
                              class="text-muted-foreground hover:text-foreground transition-colors p-0.5"
                              title={item.visible ? 'Hide' : 'Show'}
                            >
                              {#if item.visible}<Eye size={14} />{:else}<EyeOff size={14} />{/if}
                            </button>
                          </li>
                        {/each}
                      </ul>
                    </div>
                  {/each}
                </div>
              </section>
            {/if}

            <section>
              <div class="flex items-center justify-between mb-2">
                <h3 class="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Self</h3>
                <button
                  onclick={resetSelf}
                  class="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  title="Reset to defaults"
                >
                  <RotateCcw size={11} />
                  Reset
                </button>
              </div>
              <ul class="space-y-0.5" role="list">
                {#each selfDraft as item, i (item.label)}
                  {@const isDragOver = dragOver?.group === 'self' && dragOver.index === i && dragSrc?.index !== i}
                  <li
                    draggable="true"
                    ondragstart={() => onDragStart('self', i)}
                    ondragenter={(e) => { e.preventDefault(); onDragEnter('self', i); }}
                    ondragover={(e) => e.preventDefault()}
                    ondrop={() => onDrop('self', i)}
                    ondragend={onDragEnd}
                    class="flex items-center gap-2 rounded-md px-2 py-1.5 select-none transition-colors
                           {isDragOver ? 'bg-accent ring-1 ring-ring' : 'hover:bg-accent/50'}
                           {!item.visible ? 'opacity-40' : ''}"
                  >
                    <GripVertical size={13} class="text-muted-foreground cursor-grab flex-shrink-0" />
                    <span class="flex-1 text-sm">{item.label}</span>
                    <button
                      onclick={() => toggleVisible('self', i)}
                      class="text-muted-foreground hover:text-foreground transition-colors p-0.5"
                      title={item.visible ? 'Hide' : 'Show'}
                    >
                      {#if item.visible}<Eye size={14} />{:else}<EyeOff size={14} />{/if}
                    </button>
                  </li>
                {/each}
              </ul>
            </section>

          </div>

          <div class="px-6 py-3 border-t border-border flex justify-end gap-2 flex-shrink-0">
            <Button variant="outline" size="sm" onclick={() => open = false}>Cancel</Button>
            <Button size="sm" onclick={save}>Save</Button>
          </div>
        {/if}

      </div>
    </div>

  </DialogContent>
</Dialog>
