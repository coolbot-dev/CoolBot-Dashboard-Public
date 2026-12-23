<script lang="ts">
  import type { PageData } from './$types';
  import { Badge } from '$lib/components/ui/badge';
  import type { BadgeVariant } from '$lib/components/ui/badge/badge.svelte';
  import * as Table from '$lib/components/ui/table';
  import { Callout, Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  let { data }: { data: PageData } = $props();

  type Severity = 'critical' | 'warning' | 'info';

  type Finding = {
    severity: Severity | string;
    code: string;
    title: string;
    description?: string;
    suggestion?: string;
  };

  const SEVERITY_VARIANT: Record<Severity, NonNullable<BadgeVariant>> = {
    critical: 'danger',
    warning: 'warning',
    info: 'info'
  };

  const SEVERITY_ORDER: Record<Severity, number> = {
    critical: 0,
    warning: 1,
    info: 2
  };

  function isSeverity(value: string): value is Severity {
    return value in SEVERITY_VARIANT;
  }

  const report = $derived(data.report as {
    score?: number;
    generatedAt?: number | string;
    summary?: {
      critical?: number;
      warning?: number;
      info?: number;
      total?: number;
    };
    findings?: Finding[];
  } | null);

  const findings = $derived(Array.isArray(report?.findings) ? report.findings : []);

  const generatedAtLabel = $derived.by(() => {
    if (!report?.generatedAt) return 'Just now';
    const timestamp = typeof report.generatedAt === 'number' ? report.generatedAt : Date.parse(String(report.generatedAt));
    if (!Number.isFinite(timestamp)) return 'Just now';
    return new Date(timestamp).toLocaleString();
  });

  const scoreLabel = $derived.by(() => {
    const score = Number(report?.score ?? 0);
    if (score >= 90) return 'Healthy';
    if (score >= 70) return 'Needs attention';
    return 'High risk';
  });

  const scoreBadgeVariant = $derived.by((): NonNullable<BadgeVariant> => {
    const score = Number(report?.score ?? 0);
    if (score >= 90) return 'success';
    if (score >= 70) return 'warning';
    return 'danger';
  });

  function severityKey(severity: string): Severity {
    const key = String(severity).toLowerCase();
    return isSeverity(key) ? key : 'info';
  }

  const sortedFindings = $derived.by(() =>
    [...findings].sort((a, b) => SEVERITY_ORDER[severityKey(a.severity)] - SEVERITY_ORDER[severityKey(b.severity)])
  );
</script>

<svelte:head>
  <title>Safety Analyzer</title>
</svelte:head>

<Page>
  {#if report}
    <PageToolbar>
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Safety score</span>
        <span class="font-serif text-xl font-semibold tabular-nums">{report.score ?? 0}</span>
        <Badge variant={scoreBadgeVariant}>{scoreLabel}</Badge>
      </div>
      <div class="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="danger" class="font-normal tabular-nums">Critical {report.summary?.critical ?? 0}</Badge>
        <Badge variant="warning" class="font-normal tabular-nums">Warnings {report.summary?.warning ?? 0}</Badge>
        <Badge variant="info" class="font-normal tabular-nums">Info {report.summary?.info ?? 0}</Badge>
      </div>
      {#snippet actions()}
        <span class="text-xs tabular-nums text-muted-foreground">
          {report.summary?.total ?? findings.length} check(s) · Generated {generatedAtLabel}
        </span>
      {/snippet}
    </PageToolbar>
  {/if}

  {#if data.loadError}
    <div class="shrink-0 border-b border-border p-3">
      <Callout variant="danger">
        <span class="font-medium">Unable to load report.</span>
        {data.loadError}
      </Callout>
    </div>
  {/if}

  <PageBody width="full" flush>
    {#if !report}
      <PageState variant="empty" title="No report available yet" />
    {:else if findings.length === 0}
      <PageState variant="empty" title="No active findings detected" />
    {:else}
      <div data-guide="safety-findings">
        <table class="w-full caption-bottom text-sm">
          <Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
            <Table.Row>
              <Table.Head class="h-9 w-[110px]">Severity</Table.Head>
              <Table.Head class="h-9 w-[200px]">Code</Table.Head>
              <Table.Head class="h-9">Title</Table.Head>
              <Table.Head class="h-9 min-w-[200px]">Details</Table.Head>
              <Table.Head class="h-9 min-w-[180px]">Suggested fix</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each sortedFindings as finding}
              <Table.Row class="align-top">
                <Table.Cell class="whitespace-nowrap">
                  <Badge variant={SEVERITY_VARIANT[severityKey(finding.severity)]}>{finding.severity.toUpperCase()}</Badge>
                </Table.Cell>
                <Table.Cell class="font-mono text-[0.8125rem] text-muted-foreground">{finding.code}</Table.Cell>
                <Table.Cell class="font-medium">{finding.title}</Table.Cell>
                <Table.Cell class="text-sm text-muted-foreground">
                  {finding.description ?? '—'}
                </Table.Cell>
                <Table.Cell class="text-xs text-muted-foreground">
                  {finding.suggestion ?? '—'}
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </table>
      </div>
    {/if}
  </PageBody>
</Page>
