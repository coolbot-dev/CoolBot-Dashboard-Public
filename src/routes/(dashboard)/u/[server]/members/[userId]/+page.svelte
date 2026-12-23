<script lang="ts">
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import type { PageData } from './$types';
  import MemberActivityPanel from '$lib/components/member/MemberActivityPanel.svelte';
  import MemberLifecyclePanel from '$lib/components/member/MemberLifecyclePanel.svelte';
  import MemberModerationPanel from '$lib/components/member/MemberModerationPanel.svelte';
  import MemberOverviewStrip from '$lib/components/member/MemberOverviewStrip.svelte';
  import MemberWithAvatar from '$lib/components/moderation/MemberWithAvatar.svelte';
  import { Button } from '$lib/components/ui/button';
  import { Callout, Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';

  let { data }: { data: PageData } = $props();

  type TabId = 'activity' | 'lifecycle' | 'moderation';

  const tabDefs = $derived.by(() => {
    const tabs: { id: TabId; label: string; available: boolean }[] = [];
    if (data.tabAvailability.activity)
      tabs.push({ id: 'activity', label: 'Activity', available: true });
    if (data.tabAvailability.lifecycle)
      tabs.push({ id: 'lifecycle', label: 'Lifecycle', available: true });
    if (data.tabAvailability.moderation)
      tabs.push({ id: 'moderation', label: 'Moderation', available: true });
    return tabs;
  });

  let activeTab = $state<TabId>('moderation');
  let tabFallbackNote = $state<string | null>(null);

  $effect(() => {
    const usable = tabDefs.filter((t) => t.available);
    if (usable.length === 0) return;
    const wanted = ($page.url.searchParams.get('tab') ?? '').toLowerCase() as TabId;
    const ids = usable.map((t) => t.id);
    if (wanted && ids.includes(wanted)) {
      activeTab = wanted;
      tabFallbackNote = null;
      return;
    }
    if (wanted && !ids.includes(wanted)) {
      tabFallbackNote = `“${wanted}” is not available for this server or your permissions. Showing ${usable[0].label} instead.`;
    } else {
      tabFallbackNote = null;
    }
    activeTab = ids.includes(activeTab) ? activeTab : (ids[0] as TabId);
  });

  function selectTab(id: TabId) {
    activeTab = id;
    const u = new URL($page.url);
    u.searchParams.set('tab', id);
    goto(`${u.pathname}${u.search}`, { replaceState: true, keepFocus: true, noScroll: true });
  }

  const headerMember = $derived(
    ((data.activityData as any)?.userProfile ?? null) ||
      ((data.lifecycleData as any)?.member ?? null)
  );

  async function copyId() {
    try {
      await navigator.clipboard.writeText(data.userId);
      toast.success('Member ID copied');
    } catch {
      toast.error('Could not copy member ID');
    }
  }
</script>

<Page>
  <PageToolbar>
    <MemberWithAvatar userId={data.userId} member={headerMember} whenEmpty={`User ${data.userId}`} />
    <span class="font-mono text-[0.8125rem] text-muted-foreground">{data.userId}</span>
    <Button size="sm" variant="ghost" class="h-7 px-2 text-xs" onclick={() => copyId()}>Copy id</Button>
    {#snippet actions()}
      {#each tabDefs as t}
        <Button size="sm" variant={activeTab === t.id ? 'default' : 'outline'} onclick={() => selectTab(t.id)}>
          {t.label}
        </Button>
      {/each}
    {/snippet}
  </PageToolbar>

  <PageBody width="wide">
    {#if tabFallbackNote}
      <Callout variant="info">{tabFallbackNote}</Callout>
    {/if}

    <MemberOverviewStrip
      serverId={data.serverId}
      userId={data.userId}
      moderationView={Boolean((data as { moderationView?: boolean }).moderationView)}
      tabAvailability={data.tabAvailability}
      activityData={data.activityData}
      lifecycleData={data.lifecycleData}
      lifecycleLoadError={data.lifecycleLoadError}
    />

    {#if activeTab === 'activity' && data.activityData}
      <MemberActivityPanel data={data.activityData} />
    {:else if activeTab === 'lifecycle' && data.lifecycleData}
      <MemberLifecyclePanel data={data.lifecycleData} />
    {:else if activeTab === 'lifecycle' && data.lifecycleLoadError}
      <Callout variant="warning">{data.lifecycleLoadError}</Callout>
    {:else if activeTab === 'moderation' && data.tabAvailability.moderation}
      <MemberModerationPanel
        serverId={data.serverId}
        userId={data.userId}
        canModerate={Boolean((data as { canModerateWs?: boolean }).canModerateWs)}
      />
    {:else}
      <PageState
        variant="empty"
        title="Tab unavailable"
        message="This tab is not available. Use the buttons above to switch sections."
      />
    {/if}
  </PageBody>
</Page>