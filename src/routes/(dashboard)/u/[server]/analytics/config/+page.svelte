<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import { matchesRealtimeRefresh, onRealtimeRefresh } from '$lib/client/realtimeRefresh';
  import { Page, PageBody, PageSection, PageFooter, PageState, Callout } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Button } from '$lib/components/ui/button';
  import { Save } from 'lucide-svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // Form state
  let configForm = $state({
    weightBasicMessage: data.config?.weightBasicMessage ?? 0.2,
    weightMessage: data.config?.weightMessage ?? 1.0,
    weightRichMessage: data.config?.weightRichMessage ?? 2.0,
    weightReactionAdd: data.config?.weightReactionAdd ?? 0.3,
    weightVoicePerMinute: data.config?.weightVoicePerMinute ?? 0.25,
    weightVoiceDeafMutedPerMinute: data.config?.weightVoiceDeafMutedPerMinute ?? 0,
    weightVoiceAlonePerMinute: data.config?.weightVoiceAlonePerMinute ?? 0,
    rosterVoiceMinute: data.config?.rosterVoiceMinute ?? 0.75,
    rosterVoiceDeafMutedPerMinute: data.config?.rosterVoiceDeafMutedPerMinute ?? 0,
    rosterVoiceAlonePerMinute: data.config?.rosterVoiceAlonePerMinute ?? 0,
    retentionRawEventHours: data.config?.retentionRawEventHours ?? 48,
    retentionWindowDays: data.config?.retentionWindowDays ?? 30,
    hourlyResolutionDays: data.config?.hourlyResolutionDays ?? 60,
    dailyResolutionDays: data.config?.dailyResolutionDays ?? 365,
    activitySessionRetentionDays: data.config?.activitySessionRetentionDays ?? 7,
    scoreHistoryDays: data.config?.scoreHistoryDays ?? 30,
    guildMetricsHistoryDays: data.config?.guildMetricsHistoryDays ?? 90,
    channelMetricsHistoryDays: data.config?.channelMetricsHistoryDays ?? 90,
    roleMetricsHistoryDays: data.config?.roleMetricsHistoryDays ?? 90,
    rosterAttendanceBonusPoints: data.config?.rosterAttendanceBonusPoints ?? 50.0,
    rosterAttendanceThresholdPercent: data.config?.rosterAttendanceThresholdPercent ?? 33.33
  });

  type ConfigKey = keyof typeof configForm;

  interface ConfigField {
    key: ConfigKey;
    label: string;
    help: string;
    min: string;
    max: string;
    step: string;
    note?: string;
  }

  interface ConfigGroup {
    title: string;
    description: string;
    fields: ConfigField[];
  }

  const CONFIG_GROUPS: ConfigGroup[] = [
    {
      title: 'Activity Weights',
      description: 'Point values for different activity types',
      fields: [
        { key: 'weightBasicMessage', label: 'Basic Message Weight', help: 'Point value for basic text messages', min: '0', max: '10', step: '0.05' },
        { key: 'weightMessage', label: 'Message Weight', help: 'Point value for regular messages', min: '0', max: '10', step: '0.05' },
        { key: 'weightRichMessage', label: 'Rich Message Weight', help: 'Point value for messages with embeds/attachments', min: '0', max: '10', step: '0.05' },
        { key: 'weightReactionAdd', label: 'Reaction Weight', help: 'Point value for adding reactions', min: '0', max: '10', step: '0.05' },
        { key: 'weightVoicePerMinute', label: 'Voice (active) per minute', help: 'Points per minute in standard voice while not muted/deafened and not alone', min: '0', max: '10', step: '0.05' },
        { key: 'weightVoiceDeafMutedPerMinute', label: 'Voice (muted/deafened) per minute', help: 'Standard voice while self or server muted/deafened (takes priority over “alone”)', min: '0', max: '10', step: '0.05' },
        { key: 'weightVoiceAlonePerMinute', label: 'Voice (alone) per minute', help: 'Standard voice with no other humans in the channel (excludes muted/deafened time)', min: '0', max: '10', step: '0.05' }
      ]
    },
    {
      title: 'Roster Settings',
      description: 'Roster-specific scoring',
      fields: [
        { key: 'rosterVoiceMinute', label: 'Roster voice (active) per minute', help: 'Roster VC time while active (not muted/deafened, not alone)', min: '0', max: '10', step: '0.05' },
        { key: 'rosterVoiceDeafMutedPerMinute', label: 'Roster voice (muted/deafened) per minute', help: 'Roster VC while muted or deafened', min: '0', max: '10', step: '0.05' },
        { key: 'rosterVoiceAlonePerMinute', label: 'Roster voice (alone) per minute', help: 'Roster VC while alone (no other humans), not muted/deafened', min: '0', max: '10', step: '0.05' },
        { key: 'rosterAttendanceBonusPoints', label: 'Roster Attendance Bonus', help: 'Flat bonus points for attending a roster event', min: '0', max: '1000', step: '1' },
        { key: 'rosterAttendanceThresholdPercent', label: 'Attendance Threshold (%)', help: 'Minimum % of roster duration required for bonus', min: '0', max: '100', step: '0.01' }
      ]
    },
    {
      title: 'Data Retention',
      description: 'How long analytics data is retained at different resolutions',
      fields: [
        { key: 'retentionRawEventHours', label: 'Raw Event Retention (Hours)', help: 'How long to keep raw event data for activity sessions', min: '1', max: '168', step: '1' },
        { key: 'retentionWindowDays', label: 'Analytics Window (Days)', help: 'How many days to include in engagement score calculations', min: '1', max: '365', step: '1' },
        { key: 'hourlyResolutionDays', label: 'Hourly Resolution (Days)', help: 'How many days to keep hourly buckets before aggregating to daily buckets', min: '1', max: '365', step: '1', note: 'Must be ≤ Daily Resolution. Older hourly buckets are aggregated to daily.' },
        { key: 'dailyResolutionDays', label: 'Daily Resolution (Days)', help: 'Total days to keep daily buckets (full retention window)', min: '1', max: '365', step: '1', note: 'Must be ≥ Hourly Resolution. Maximum 365 days.' },
        { key: 'activitySessionRetentionDays', label: 'Activity Session Retention (Days)', help: 'How many days to keep activity session data', min: '1', max: '365', step: '1' },
        { key: 'scoreHistoryDays', label: 'Score History (Days)', help: 'How many days of engagement score history to maintain', min: '1', max: '365', step: '1' }
      ]
    },
    {
      title: 'Advanced Metrics Retention',
      description: 'Retention for advanced guild-level metrics history',
      fields: [
        { key: 'guildMetricsHistoryDays', label: 'Guild Metrics History (Days)', help: 'How many days to keep history for all advanced guild metrics', min: '1', max: '365', step: '1' },
        { key: 'channelMetricsHistoryDays', label: 'Channel Metrics History (Days)', help: 'How many days to keep channel activity and health trend history', min: '1', max: '365', step: '1' },
        { key: 'roleMetricsHistoryDays', label: 'Role Metrics History (Days)', help: 'How many days to keep role-based activity statistics history', min: '1', max: '365', step: '1' }
      ]
    }
  ];

  let isSaving = $state(false);

  async function handleSubmit() {
    isSaving = true;

    // Validate retention settings
    if (configForm.hourlyResolutionDays > configForm.dailyResolutionDays) {
      toast.error('Hourly Resolution must be less than or equal to Daily Resolution');
      isSaving = false;
      return;
    }

    if (configForm.dailyResolutionDays > 365) {
      toast.error('Daily Resolution cannot exceed 365 days');
      isSaving = false;
      return;
    }

    try {
      const response = await fetch(`/api/v2/analytics/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serverId: data.serverId,
          config: {
            guildId: data.serverId,
            ...configForm
          }
        })
      });

      if (response.ok) {
        const result = await response.json();
        if (result.success || result.data) {
          toast.success('Configuration saved');
        } else {
          toast.error(result.error || 'Failed to save config');
        }
      } else {
        toast.error(`Failed to save config (${response.status})`);
      }
    } catch (error) {
      console.error('Failed to save config:', error);
      toast.fail(error, 'Failed to save config');
    } finally {
      isSaving = false;
    }
  }

  onMount(() => {
    return onRealtimeRefresh((detail) => {
      if (matchesRealtimeRefresh(detail, 'analytics_config', data.serverId)) {
        void invalidateAll();
      }
    });
  });
</script>

<svelte:head>
  <title>Config - Analytics - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
</svelte:head>

<Page>
  {#if data.config}
    <form
      class="flex min-h-0 flex-1 flex-col"
      onsubmit={(e) => {
        e.preventDefault();
        handleSubmit();
      }}
    >
      <PageBody width="narrow">
        {#if data.configError}
          <Callout variant="danger">
            <span class="font-medium">Config error:</span>
            {data.configError}
          </Callout>
        {/if}

        {#each CONFIG_GROUPS as group (group.title)}
          <PageSection title={group.title} description={group.description}>
            <div class="grid grid-cols-1 gap-5 md:grid-cols-2">
              {#each group.fields as field (field.key)}
                <div class="space-y-1.5">
                  <Label for={field.key}>{field.label}</Label>
                  <p class="text-xs text-muted-foreground">{field.help}</p>
                  <Input
                    type="number"
                    id={field.key}
                    bind:value={configForm[field.key]}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    class="w-full tabular-nums"
                  />
                  {#if field.note}
                    <p class="text-xs text-warning">{field.note}</p>
                  {/if}
                </div>
              {/each}
            </div>
          </PageSection>
        {/each}
      </PageBody>

      <PageFooter>
        <Button type="submit" size="sm" disabled={isSaving}>
          <Save class="mr-2 h-4 w-4" />
          {isSaving ? 'Saving...' : 'Save Configuration'}
        </Button>
      </PageFooter>
    </form>
  {:else if data.configError}
    <PageState variant="error" title="Config error" message={data.configError} />
  {:else}
    <PageState
      variant="empty"
      title="No configuration"
      message="Analytics configuration is not available for this server."
    />
  {/if}
</Page>
