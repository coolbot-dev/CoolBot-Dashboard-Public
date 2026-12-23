<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  import { Label } from '$lib/components/ui/label';
  import { Input } from '$lib/components/ui/input';
  import { Textarea } from '$lib/components/ui/textarea';
  import { Switch } from '$lib/components/ui/switch';
  import { Button } from '$lib/components/ui/button';
  import MultiSelectField from '$lib/components/ui/MultiSelectField.svelte';
  import DiscordEntityPicker, { type DiscordEntityOption } from '$lib/components/ui/DiscordEntityPicker.svelte';
  import { AlertCircle, CheckCircle2, Loader2, Save } from 'lucide-svelte';
  import { Callout, Page, PageBody, PageFooter, PageSection } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { moderationRealtime } from '$lib/client/moderationRealtime';

  let { data }: { data: PageData } = $props();
  const editHref = `/u/${data.serverId}/edit`;

  function uniqSorted(ids: string[] | undefined) {
    return [...new Set((ids ?? []).map((s) => String(s).trim()).filter(Boolean))].sort();
  }

  /** Stable snapshot for comparing unsaved edits (arrays order-insensitive). */
  function serializeComparable(c: Record<string, any>) {
    return JSON.stringify({
      reportsEnabled: Boolean(c.reportsEnabled),
      reportCommandEnabled: Boolean(c.reportCommandEnabled),
      reportContextEnabled: Boolean(c.reportContextEnabled),
      reportCooldownSeconds: Number(c.reportCooldownSeconds ?? 0),
      maxOpenReportsPerUser: Number(c.maxOpenReportsPerUser ?? 0),
      reportLogChannelId: String(c.reportLogChannelId ?? '').trim(),
      logChannelId: String(c.logChannelId ?? '').trim(),
      moderatorRoleIds: uniqSorted(c.moderatorRoleIds),
      evidenceViewerRoleIds: uniqSorted(c.evidenceViewerRoleIds),
      protectedRoleIds: uniqSorted(c.protectedRoleIds),
      excludedChannelIds: uniqSorted(c.excludedChannelIds),
      excludedCategoryIds: uniqSorted(c.excludedCategoryIds),
      caseDiscordCategoryId: String(c.caseDiscordCategoryId ?? '').trim(),
      caseTranscriptChannelId: String(c.caseTranscriptChannelId ?? '').trim(),
      caseChannelNameTemplate: String(c.caseChannelNameTemplate ?? '').trim(),
      caseChannelReporterVisible: Boolean(c.caseChannelReporterVisible),
      caseChannelSubjectVisible: Boolean(c.caseChannelSubjectVisible),
      broadMessageRetentionDays: Number(c.broadMessageRetentionDays ?? 0),
      broadVoiceRetentionDays: Number(c.broadVoiceRetentionDays ?? 0),
      requireReason: Boolean(c.requireReason),
      maxTimeoutDurationHours: Number(c.maxTimeoutDurationHours ?? 0),
      dmUsersOnAction: Boolean(c.dmUsersOnAction),
      softTrustMemberNoticesEnabled: Boolean(c.softTrustMemberNoticesEnabled),
      appealsEnabled: Boolean(c.appealsEnabled),
      appealInstructions: String(c.appealInstructions ?? '').trim(),
      memberFacingInstructions: String(c.memberFacingInstructions ?? '').trim(),
      reportCategories: uniqSorted(
        Array.isArray(c.reportCategories)
          ? c.reportCategories.map((x: string) => String(x).trim().toLowerCase()).filter(Boolean)
          : []
      )
    });
  }

  function mapLoadedConfig(raw: Record<string, any>) {
    let reportCategories: string[] = [];
    if (Array.isArray(raw?.reportCategories)) {
      reportCategories = uniqSorted(
        raw.reportCategories.map((x: string) => String(x).trim().toLowerCase()).filter(Boolean)
      );
    }
    return {
      reportsEnabled: Boolean(raw?.reportsEnabled ?? true),
      reportCommandEnabled: Boolean(raw?.reportCommandEnabled ?? true),
      reportContextEnabled: Boolean(raw?.reportContextEnabled ?? true),
      reportCooldownSeconds: Number(raw?.reportCooldownSeconds ?? 60),
      maxOpenReportsPerUser: Number(raw?.maxOpenReportsPerUser ?? 10),
      reportLogChannelId: raw?.reportLogChannelId ?? '',
      logChannelId: raw?.logChannelId ?? '',
      moderatorRoleIds: Array.isArray(raw?.moderatorRoleIds) ? raw.moderatorRoleIds : [],
      evidenceViewerRoleIds: Array.isArray(raw?.evidenceViewerRoleIds) ? raw.evidenceViewerRoleIds : [],
      protectedRoleIds: Array.isArray(raw?.protectedRoleIds) ? raw.protectedRoleIds : [],
      excludedChannelIds: Array.isArray(raw?.excludedChannelIds) ? raw.excludedChannelIds : [],
      excludedCategoryIds: Array.isArray(raw?.excludedCategoryIds) ? raw.excludedCategoryIds : [],
      reportCategories,
      caseDiscordCategoryId: raw?.caseDiscordCategoryId ?? raw?.caseCategoryId ?? '',
      caseTranscriptChannelId: raw?.caseTranscriptChannelId ?? '',
      caseChannelNameTemplate: raw?.caseChannelNameTemplate ?? 'case-{caseNumber}',
      caseChannelReporterVisible: Boolean(raw?.caseChannelReporterVisible ?? false),
      caseChannelSubjectVisible: Boolean(raw?.caseChannelSubjectVisible ?? false),
      broadMessageRetentionDays: Number(raw?.broadMessageRetentionDays ?? 90),
      broadVoiceRetentionDays: Number(raw?.broadVoiceRetentionDays ?? 30),
      requireReason: Boolean(raw?.requireReason ?? true),
      maxTimeoutDurationHours: Math.max(
        1,
        Math.round(Number(raw?.maxTimeoutDurationMs ?? 2419200000) / 3600000)
      ),
      dmUsersOnAction: Boolean(raw?.dmUsersOnAction ?? false),
      softTrustMemberNoticesEnabled: Boolean(raw?.softTrustMemberNoticesEnabled ?? false),
      appealsEnabled: Boolean(raw?.appealsEnabled ?? false),
      appealInstructions: raw?.appealInstructions ?? '',
      memberFacingInstructions: raw?.memberFacingInstructions ?? ''
    };
  }
  const initialConfig = ((data as any).config ?? {}) as Record<string, any>;
  let config = $state(mapLoadedConfig(initialConfig));

  let originalComparable = $state('');
  let configHydrated = $state(false);
  let saveStatus = $state<'saved' | 'not-saved' | 'saving' | null>(null);
  let saveError = $state<string | null>(null);
  let hydrateError = $state<string | null>(null);
  const hasChanges = $derived(configHydrated && serializeComparable(config) !== originalComparable);
  $effect(() => {
    if (!configHydrated) return;
    void config;
    const cur = serializeComparable(config);
    if (cur !== originalComparable && saveStatus !== 'saving') {
      saveStatus = 'not-saved';
    }
    if (cur === originalComparable && saveStatus === 'not-saved') {
      saveStatus = 'saved';
      saveError = null;
    }
  });

  let loadingOptions = $state(false);
  let channelOptions = $state<DiscordEntityOption[]>([]);
  let categoryOptions = $state<DiscordEntityOption[]>([]);
  let roleOptions = $state<Array<{ object_id: string; object_name: string; object_color?: string | number | null }>>([]);

  const channelMultiOptions = $derived(
    channelOptions.map((row: DiscordEntityOption) => ({ object_id: row.id, object_name: row.label }))
  );
  const categoryMultiOptions = $derived(
    categoryOptions.map((row: DiscordEntityOption) => ({ object_id: row.id, object_name: row.label }))
  );

  async function loadOptions() {
    loadingOptions = true;
    try {
      const response = await fetch('/api/guild-full', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId: data.serverId })
      });
      if (!response.ok) return;

      const payload = await response.json();
      const channels = Array.isArray(payload?.data?.textChannels) ? payload.data.textChannels : [];
      const categories = Array.isArray(payload?.data?.categoryChannels) ? payload.data.categoryChannels : [];
      const roles = Array.isArray(payload?.data?.roles) ? payload.data.roles : [];
      channelOptions = channels
        .map((channel: any) => ({
          id: String(channel.object_id ?? channel.id ?? ''),
          label: String(channel.object_name ?? channel.name ?? ''),
          subtitle: `#${String(channel.object_name ?? channel.name ?? '')}`,
          kind: 'channel'
        }))
        .filter((channel: DiscordEntityOption) => channel.id && channel.label);
      categoryOptions = categories
        .map((category: any) => ({
          id: String(category.object_id ?? category.id ?? ''),
          label: String(category.object_name ?? category.name ?? ''),
          kind: 'category'
        }))
        .filter((category: DiscordEntityOption) => category.id && category.label);
      roleOptions = roles
        .map((role: any) => ({
          object_id: String(role.object_id ?? role.id ?? ''),
          object_name: String(role.object_name ?? role.name ?? ''),
          object_color: role.object_color ?? role.color ?? role.colorRaw ?? null
        }))
        .filter((role: { object_id: string; object_name: string }) => Boolean(role.object_id && role.object_name));
    } finally {
      loadingOptions = false;
    }
  }

  async function save() {
    saveError = null;
    saveStatus = 'saving';
    try {
      const payload = {
        ...config,
        maxTimeoutDurationMs: Math.max(3600000, Number(config.maxTimeoutDurationHours || 0) * 3600000)
      };
      await moderationRealtime.updateConfig(data.serverId, payload);
      originalComparable = serializeComparable(config);
      saveStatus = 'saved';
      toast.success('Moderation settings saved');
    } catch (error) {
      saveError = error instanceof Error ? error.message : 'Save failed';
      toast.error(saveError);
      saveStatus = 'not-saved';
    }
  }

  onMount(() => {
    void loadOptions();
    void (async () => {
      try {
        const response = await moderationRealtime.getConfig(data.serverId);
        const next = response?.config ?? response ?? null;
        if (!next) return;
        config = mapLoadedConfig(next);
        originalComparable = serializeComparable(config);
        configHydrated = true;
        saveStatus = 'saved';
        saveError = null;
      } catch (error) {
        hydrateError = error instanceof Error ? error.message : 'Failed to load config';
      }
    })();
  });
</script>

<svelte:head>
  <title>Moderation settings</title>
</svelte:head>

<Page>
  <PageBody width="narrow">
    {#if data.loadError}
      <Callout variant="danger">
        <p class="font-medium">Config error</p>
        <p>{data.loadError}</p>
      </Callout>
    {/if}
    {#if hydrateError}
      <Callout variant="danger">{hydrateError}</Callout>
    {/if}

    <Callout variant="info">
      <span class="font-semibold text-danger">*</span> marks values required before Coolbot treats moderation as fully configured.
      Moderation view and manage Discord roles live on
      <a class="text-primary underline underline-offset-4" href={editHref}>server edit → Features → Moderation</a>, not on this page.
    </Callout>

    <PageSection
      title="Report intake"
      description="New report alerts go to the alert channel; the moderation log receives mod action embeds (separate from case close summaries)."
    >
      <div class="flex items-center justify-between gap-4 rounded-md border border-border p-3">
        <div>
          <p class="text-sm font-medium">Reports enabled</p>
          <p class="text-xs text-muted-foreground">Master switch for report submission.</p>
        </div>
        <Switch bind:checked={config.reportsEnabled} />
      </div>
      <div class="flex items-center justify-between gap-4 rounded-md border border-border p-3">
        <div>
          <p class="text-sm font-medium">Allow `/report` command</p>
          <p class="text-xs text-muted-foreground">Slash command reports in channels.</p>
        </div>
        <Switch bind:checked={config.reportCommandEnabled} />
      </div>
      <div class="flex items-center justify-between gap-4 rounded-md border border-border p-3">
        <div>
          <p class="text-sm font-medium">Allow message context reports</p>
          <p class="text-xs text-muted-foreground">Apps menu “Report message” on messages.</p>
        </div>
        <Switch bind:checked={config.reportContextEnabled} />
      </div>
      <div class="flex items-center justify-between gap-4 rounded-md border border-border p-3">
        <div>
          <p class="text-sm font-medium">Require reason / description</p>
          <p class="text-xs text-muted-foreground">
            When on: new reports must include a non-empty description; warn/kick/ban/timeout/delete-message from the dashboard require a reason.
          </p>
        </div>
        <Switch bind:checked={config.requireReason} />
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-2">
          <Label for="reportCooldownSeconds">Report cooldown (seconds)</Label>
          <Input id="reportCooldownSeconds" type="number" class="tabular-nums" bind:value={config.reportCooldownSeconds} min="0" max="86400" />
        </div>
        <div class="space-y-2">
          <Label for="maxOpenReportsPerUser">Max open reports per user</Label>
          <Input id="maxOpenReportsPerUser" type="number" class="tabular-nums" bind:value={config.maxOpenReportsPerUser} min="1" max="100" />
        </div>
      </div>
      <div class="space-y-2">
        <Label for="reportLogChannel">New report alert channel</Label>
        <p class="text-xs text-muted-foreground">Embeds for each new report (Discord + dashboard).</p>
        <DiscordEntityPicker
          id="reportLogChannel"
          kind="channel"
          options={channelOptions}
          bind:value={config.reportLogChannelId}
          loading={loadingOptions}
          placeholder="Choose a channel"
          emptyLabel="No channels available"
          searchPlaceholder="Search channels..."
        />
      </div>
      <div class="space-y-2">
        <Label for="logChannel">Moderation log channel</Label>
        <p class="text-xs text-muted-foreground">Embeds when a mod action runs from the dashboard/bot pipeline.</p>
        <DiscordEntityPicker
          id="logChannel"
          kind="channel"
          options={channelOptions}
          bind:value={config.logChannelId}
          loading={loadingOptions}
          placeholder="Choose a channel"
          emptyLabel="No channels available"
          searchPlaceholder="Search channels..."
        />
      </div>
      <div class="space-y-2">
        <Label for="reportCategoriesInput">
          {#if config.reportsEnabled}<span class="font-semibold text-danger">*</span>{/if}
          Allowed report categories
        </Label>
        <p class="text-xs text-muted-foreground">
          Comma-separated <strong>lowercase</strong> values that members may choose for <code class="rounded bg-muted px-1 font-mono text-[0.8125rem]">/report</code>’s category option;
          they must match exactly (common: <code class="font-mono text-[0.8125rem]">spam</code>,
          <code class="font-mono text-[0.8125rem]">harassment</code>, <code class="font-mono text-[0.8125rem]">raid</code>, <code class="font-mono text-[0.8125rem]">other</code>).
          Leaving it empty while <strong>Reports enabled</strong> is on keeps the dashboard warning until you add at least one.
        </p>
        <Input
          id="reportCategoriesInput"
          value={config.reportCategories.join(', ')}
          placeholder="spam, harassment, raid, other"
          oninput={(e) => {
            const raw = e.currentTarget.value;
            const next = uniqSorted(raw.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean));
            config = { ...config, reportCategories: next };
          }}
        />
      </div>
    </PageSection>

    <PageSection
      title="Roles"
      description="Extra Discord roles for case channels, evidence viewers and protected targets. Who can open the moderation UI is set on server edit."
    >
      <div class="space-y-2">
        <Label>Moderator roles</Label>
        <p class="mb-1 text-xs text-muted-foreground">
          Used for Discord case-channel permission overrides. Dashboard and slash moderation actions require the moderation feature’s <strong>manage</strong> role in server settings (not Discord permission bypass).
        </p>
        <MultiSelectField
          type="role"
          options={roleOptions}
          bind:selectedValues={config.moderatorRoleIds}
          placeholder="Select moderator roles"
          emptyValueBehavior="empty-array"
        />
      </div>
      <div class="space-y-2">
        <Label>Evidence viewer roles</Label>
        <p class="mb-1 text-xs text-muted-foreground">
          Optional read-only path: if you add roles here, only moderators <em>or</em> members with these roles (still subject to the moderation “view” feature gate) can open cases, reports, message search, and config in the dashboard/API.
          Leave empty to allow anyone who already passes the view gate to read.
        </p>
        <MultiSelectField
          type="role"
          options={roleOptions}
          bind:selectedValues={config.evidenceViewerRoleIds}
          placeholder="Leave empty for default read access"
          emptyValueBehavior="empty-array"
        />
      </div>
      <div class="space-y-2">
        <Label>Protected roles</Label>
        <p class="mb-1 text-xs text-muted-foreground">
          Members who have any of these roles cannot be the target of moderation actions (kick/ban/timeout/etc.) from the bot/dashboard hierarchy checks.
        </p>
        <MultiSelectField
          type="role"
          options={roleOptions}
          bind:selectedValues={config.protectedRoleIds}
          placeholder="Select protected roles"
          emptyValueBehavior="empty-array"
        />
      </div>
    </PageSection>

    <PageSection
      title="Cases on Discord"
      description="Each case channel is a private text channel under the category you pick. Case close summaries fall back to the moderation log channel."
    >
      <div class="space-y-2">
        <Label for="caseDiscordCategory"
          ><span class="font-semibold text-danger">*</span> Case channel category</Label
        >
        <p class="text-xs text-muted-foreground">
          Required before new case Discord channels can be opened. Pick the Discord <strong>category</strong> whose children will include each case’s
          <code class="font-mono text-[0.8125rem]">#case-…</code> channel.
        </p>
        <DiscordEntityPicker
          id="caseDiscordCategory"
          kind="category"
          options={categoryOptions}
          bind:value={config.caseDiscordCategoryId}
          loading={loadingOptions}
          placeholder="Choose a category"
          emptyLabel="No categories available"
          searchPlaceholder="Search categories..."
        />
      </div>
      <div class="space-y-2">
        <Label for="caseTranscript">Case close summary channel</Label>
        <p class="text-xs text-muted-foreground">
          Optional <strong>text</strong> channel for a “case closed” embed (not the live case thread). If empty, summaries go to the moderation log channel when that is set.
        </p>
        <DiscordEntityPicker
          id="caseTranscript"
          kind="channel"
          options={channelOptions}
          bind:value={config.caseTranscriptChannelId}
          loading={loadingOptions}
          placeholder="Optional — defaults to moderation log"
          emptyLabel="No channels available"
          searchPlaceholder="Search channels..."
        />
      </div>
      <div class="flex items-center justify-between gap-4 rounded-md border border-border p-3">
        <div>
          <p class="text-sm font-medium">Reporter can open case channel</p>
          <p class="text-xs text-muted-foreground">Grant the reporter view/send in the case channel when the case has a reporter.</p>
        </div>
        <Switch bind:checked={config.caseChannelReporterVisible} />
      </div>
      <div class="flex items-center justify-between gap-4 rounded-md border border-border p-3">
        <div>
          <p class="text-sm font-medium">Subjects can open case channel</p>
          <p class="text-xs text-muted-foreground">Grant case subjects (listed user IDs) view/send in the case channel.</p>
        </div>
        <Switch bind:checked={config.caseChannelSubjectVisible} />
      </div>
      <div class="space-y-2">
        <Label for="caseChannelNameTemplate">Case channel name template</Label>
        <p class="mb-1 text-xs text-muted-foreground">Placeholders: <code class="font-mono text-[0.8125rem]">{'{caseNumber}'}</code>, <code class="font-mono text-[0.8125rem]">{'{caseId}'}</code>, <code class="font-mono text-[0.8125rem]">{'{guildId}'}</code>.</p>
        <Input id="caseChannelNameTemplate" class="font-mono text-[0.8125rem]" bind:value={config.caseChannelNameTemplate} placeholder={'case-{caseNumber}'} />
      </div>
      <div class="space-y-2 rounded-md border border-border p-3">
        <p class="text-sm font-medium text-foreground">Appeals copy (same case workflow)</p>
        <p class="mb-3 text-xs text-muted-foreground">
          Shown in the opening embed for new case channels and appended to DMs when “DM users on moderation action” is on. This does not create a separate ticket or slash command yet — it is instructions text only.
        </p>
        <div class="mb-3 flex items-center justify-between gap-4 rounded-md border border-border p-3">
          <div>
            <p class="text-sm font-medium">Appeals messaging enabled</p>
            <p class="text-xs text-muted-foreground">Show appeals block in case embeds / action DMs.</p>
          </div>
          <Switch bind:checked={config.appealsEnabled} />
        </div>
        <Label for="appealInstructions">Appeal instructions</Label>
        <Input
          id="appealInstructions"
          bind:value={config.appealInstructions}
          placeholder="Where and how members should appeal (e.g. open a forum thread, email, etc.)"
        />
      </div>
      <div class="space-y-2">
        <Label for="memberFacingInstructions">Member-facing instructions</Label>
        <p class="mb-1 text-xs text-muted-foreground">
          Shown in the opening embed for new case channels and appended to action DMs (when DMs on action are enabled), after reason and appeals.
        </p>
        <Textarea
          id="memberFacingInstructions"
          class="min-h-[88px]"
          bind:value={config.memberFacingInstructions}
          placeholder="Short explanation of how moderation works in this server…"
        />
      </div>
    </PageSection>

    <PageSection
      title="Report scope exclusions"
      description="Members cannot open new reports from these channels or from channels under excluded categories. Existing dashboards are unchanged."
    >
      <div class="space-y-2">
        <Label>Excluded channels</Label>
        <MultiSelectField
          type="channel"
          options={channelMultiOptions}
          bind:selectedValues={config.excludedChannelIds}
          placeholder="Select channels"
          emptyValueBehavior="empty-array"
        />
      </div>
      <div class="space-y-2">
        <Label>Excluded categories</Label>
        <MultiSelectField
          type="channel"
          options={categoryMultiOptions}
          bind:selectedValues={config.excludedCategoryIds}
          placeholder="Select categories"
          emptyValueBehavior="empty-array"
        />
      </div>
    </PageSection>

    <PageSection
      title="Retention & action limits"
      description="Indexed history for the message explorer and caps for automated actions."
    >
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-2">
          <Label for="broadMessageRetentionDays">Indexed message history (days)</Label>
          <Input id="broadMessageRetentionDays" type="number" class="tabular-nums" bind:value={config.broadMessageRetentionDays} min="1" max="365" />
        </div>
        <div class="space-y-2">
          <Label for="broadVoiceRetentionDays">Voice retention hint (days)</Label>
          <Input id="broadVoiceRetentionDays" type="number" class="tabular-nums" bind:value={config.broadVoiceRetentionDays} min="1" max="365" />
        </div>
        <div class="space-y-2">
          <Label for="maxTimeoutDurationHours">Maximum timeout duration (hours)</Label>
          <Input id="maxTimeoutDurationHours" type="number" class="tabular-nums" bind:value={config.maxTimeoutDurationHours} min="1" max="8760" />
        </div>
      </div>
      <div class="flex items-center justify-between gap-4 rounded-md border border-border p-3">
        <div>
          <p class="text-sm font-medium">DM users on moderation action</p>
          <p class="text-xs text-muted-foreground">DM the affected user when an action succeeds (except pure notes).</p>
        </div>
        <Switch bind:checked={config.dmUsersOnAction} />
      </div>
      <div class="flex items-center justify-between gap-4 rounded-md border border-border p-3">
        <div>
          <p class="text-sm font-medium">Trust automation messages in Discord</p>
          <p class="text-xs text-muted-foreground">
            When off (default), trust scoring and signals still run for dashboards; the bot does not post slowdown lines in chat or AI chat trust-gate replies. Turn on when you are ready to show members those notices.
          </p>
        </div>
        <Switch bind:checked={config.softTrustMemberNoticesEnabled} />
      </div>
    </PageSection>
  </PageBody>

  <PageFooter>
    <div class="mr-auto flex min-h-[1.35rem] flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      {#if configHydrated && saveStatus !== null}
        {#if saveStatus === 'saving'}
          <span class="inline-flex items-center gap-2"><Loader2 class="h-4 w-4 animate-spin" /><span>Saving…</span></span>
        {:else if saveStatus === 'saved'}
          <span class="inline-flex items-center gap-2 text-success"><CheckCircle2 class="h-4 w-4" /><span>Saved</span></span>
        {:else if saveStatus === 'not-saved'}
          <span class="inline-flex items-center gap-2 text-warning"><AlertCircle class="h-4 w-4" /><span>Unsaved changes</span></span>
        {/if}
      {/if}
      {#if saveError}<span class="text-danger">{saveError}</span>{/if}
    </div>
    <Button onclick={() => void save()} disabled={saveStatus === 'saving' || !hasChanges} class="min-w-[132px]">
      <Save class="mr-2 h-4 w-4" />
      Save
    </Button>
  </PageFooter>
</Page>