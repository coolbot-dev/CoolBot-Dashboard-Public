<script lang="ts">
  import { onMount } from 'svelte';
  import MobileMonitorPage from '$lib/mobile/monitoring/MobileMonitorPage.svelte';
  import { loadLifecyclePayload } from '$lib/mobile/monitoring/lifecycleClient';
  import { asRecord, formatCompactNumber, safeArray } from '$lib/mobile/monitoring/utils';

  let { data } = $props();
  const serverId = data.serverId;

  let loading = $state(true);
  let error = $state<string | null>(null);
  let payload = $state<any | null>(null);

  onMount(async () => {
    try {
      payload = await loadLifecyclePayload(serverId);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to load lifecycle configuration';
    } finally {
      loading = false;
    }
  });

  const coreConfig = $derived(asRecord(payload?.coreConfig));
  const config = $derived(asRecord(payload?.config));
  const stageDefinitions = $derived(safeArray<any>(config?.stageDefinitions));
  const managedRoles = $derived(safeArray<string>(config?.lifecycleManagedRoleIds));
  const ticketSetup = $derived(asRecord(payload?.applicationTicketSetup));
  const flowMap = $derived(asRecord(config?.trackApplicationTargetByCategoryId));
  const categoryIds = $derived(safeArray<string>(config?.applicationCategoryIds));
  const flowIds = $derived(Array.from(new Set([...categoryIds, ...Object.keys(flowMap)])));

  const stats = $derived([
    {
      label: 'Lifecycle enabled',
      value: coreConfig?.enabled === false ? 'Off' : 'On',
      tone: (coreConfig?.enabled === false ? 'warning' : 'success') as 'warning' | 'success'
    },
    { label: 'Inactive cutoff', value: `${coreConfig?.cutoff ?? 14} days` },
    { label: 'Stages', value: formatCompactNumber(stageDefinitions.length) },
    { label: 'Managed roles', value: formatCompactNumber(managedRoles.length) },
    {
      label: 'Applications enabled',
      value: payload?.applicationTicketsEnabled ? 'On' : 'Off',
      tone: (payload?.applicationTicketsEnabled ? 'success' : 'warning') as 'warning' | 'success'
    },
    { label: 'Tracked categories', value: formatCompactNumber(flowIds.length) },
    { label: 'Auto close approve', value: config?.autoCloseOnApprove === false ? 'Off' : 'On' },
    { label: 'Auto create on join', value: config?.autoCreateOnJoin ? 'On' : 'Off' }
  ]);

  const sections = $derived([
    {
      title: 'Core policy',
      description: 'Current defaults.',
      items: [
        {
          title: 'Automation defaults',
          body: loading ? 'Loading…' : 'Edit graph and flows on desktop.',
          meta: [
            { label: 'Auto join role', value: String(coreConfig?.autoJoinRoleId ?? 'Not set') },
            { label: 'Inactive role', value: String(coreConfig?.inactiveRoleId ?? 'Not set') },
            { label: 'Log channel', value: String(coreConfig?.logChannelId ?? 'Not set') },
            { label: 'Hierarchy warnings', value: coreConfig?.showHierarchyErrors ? 'Visible' : 'Hidden' }
          ]
        },
        {
          title: 'Promotion gates',
          meta: [
            { label: 'Engagement / roster', value: 'Per stage (desktop)' },
            { label: 'Autorole', value: coreConfig?.autoroleEnabled ? 'Enabled' : 'Disabled' },
            { label: 'Role dry run', value: coreConfig?.activityRoleDryRun ? 'Enabled' : 'Disabled' },
            {
              label: 'Inactive Discord roles',
              value:
                coreConfig?.activityMonitorLegacyRoleStrip !== false
                  ? 'Legacy strip'
                  : coreConfig?.activityMonitorDiscordIsolateOnCutoff !== false
                    ? 'Lifecycle + inactive-only'
                    : 'Lifecycle-only (no mass strip)'
            }
          ]
        }
      ]
    },
    {
      title: 'Application panel',
      description: 'Ticket intake.',
      items: [
        {
          title: 'Current panel behavior',
          body: loading ? 'Refreshing application settings...' : 'Use desktop for quick-create, category wiring, and reviewer policy changes.',
          meta: [
            { label: 'Panel visible', value: config?.applicationPanelEnabled === false ? 'No' : 'Yes' },
            { label: 'Manager role', value: String(ticketSetup?.managerRoleId ?? 'Not set') },
            { label: 'Needs attention', value: ticketSetup?.needsAttention ? 'Yes' : 'No' },
            { label: 'Setup enabled', value: ticketSetup?.enabled ? 'Yes' : 'No' }
          ]
        }
      ]
    },
    {
      title: 'Application routes',
      description: 'Category → stage on approve.',
      empty: 'No application categories are registered yet.',
      items: flowIds.map((categoryId: string) => ({
        title: `Category ${categoryId}`,
        eyebrow: 'Tracked route',
        meta: [
          { label: 'Target stage', value: String(flowMap[categoryId] ?? config?.approvedStageDefault ?? 'probation') },
          { label: 'Category id', value: categoryId }
        ]
      }))
    },
    {
      title: 'Stage map',
      description: 'Stages and automation.',
      items: stageDefinitions.map((stage: any) => ({
        title: String(stage?.label ?? stage?.id ?? 'Stage'),
        eyebrow: String(stage?.id ?? '').toUpperCase(),
        meta: [
          { label: 'Next stages', value: safeArray<string>(stage?.allowedNextStageIds).join(', ') || 'None' },
          {
            label: 'Automation rules',
            value:
              Array.isArray(stage?.automationRules) && stage.automationRules.length > 0
                ? stage.automationRules
                    .map(
                      (r: { kind?: string; targetStageId?: string; afterDays?: number }) =>
                        `${r.kind ?? '?'}${r.afterDays != null ? ` ${r.afterDays}d` : ''} → ${r.targetStageId ?? '?'}`
                    )
                    .join('; ')
                : 'None'
          }
        ]
      }))
    }
  ]);
</script>

<MobileMonitorPage
  eyebrow="Lifecycle"
  title="Configuration"
  description="Summary only—edit on desktop (Lifecycle → Config)."
  desktopHref={`/u/${serverId}/lifecycle/core`}
  error={error}
  {stats}
  {sections}
  actions={[{ label: 'Member queue', href: `/m/${serverId}/lifecycle`, tone: 'secondary' }]}
/>
