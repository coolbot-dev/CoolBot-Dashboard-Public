<script lang="ts">
  import { Button } from '$lib/components/ui/button';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Badge } from '$lib/components/ui/badge';
  import { AlertCircle, CheckCircle2, ChevronRight } from 'lucide-svelte';
  import type { LifecycleReadinessResult } from './lifecycleReadiness';

  let {
    readiness,
    onConfigure,
    onOpenAdvanced,
    compactHeader = false,
    hideReadinessBanners = false
  }: {
    readiness: LifecycleReadinessResult;
    onConfigure: (anchor: string) => void;
    onOpenAdvanced: () => void;
    /** When true (e.g. inside a dialog), omit the large page title — parent supplies context. */
    compactHeader?: boolean;
    /** When true, only show checklist steps (warnings live on the parent page). */
    hideReadinessBanners?: boolean;
  } = $props();

  const steps: Array<{
    id: keyof LifecycleReadinessResult['stepComplete'];
    title: string;
    purpose: string;
    required: boolean;
    anchor: string;
  }> = [
    {
      id: 'enable',
      title: 'Enable Lifecycle',
      purpose: 'Turn on automated stage management for this server.',
      required: true,
      anchor: 'lifecycle-basic'
    },
    {
      id: 'inactivity',
      title: 'Inactivity policy',
      purpose: 'Set how long before someone is inactive and which role they get.',
      required: true,
      anchor: 'lifecycle-basic'
    },
    {
      id: 'roles_log',
      title: 'Core roles & log channel',
      purpose: 'Choose the role pool Lifecycle may assign and where to post logs.',
      required: true,
      anchor: 'lifecycle-basic'
    },
    {
      id: 'stages',
      title: 'Review stage flow',
      purpose: 'Confirm stages and transitions match how your org works.',
      required: true,
      anchor: 'lifecycle-stages'
    },
    {
      id: 'applications',
      title: 'Applications & tickets',
      purpose: 'Optional: connect application tickets to lifecycle stages.',
      required: false,
      anchor: 'lifecycle-applications'
    }
  ];
</script>

<div class="space-y-4">
  <div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
    {#if !compactHeader}
      <div>
        <h2 class="text-lg font-semibold tracking-tight">Lifecycle setup</h2>
        <p class="text-sm text-muted-foreground">Work through these once. You can always open advanced settings later.</p>
      </div>
    {/if}
    <Button type="button" variant="outline" class={compactHeader ? 'sm:ml-auto' : ''} onclick={onOpenAdvanced}
      >{compactHeader ? 'Back to configuration' : 'Advanced configuration'}</Button
    >
  </div>

  {#if !hideReadinessBanners}
    {#if readiness.warnings.length > 0}
      <div class="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm text-amber-950 dark:text-amber-100">
        {#each readiness.warnings as w}
          <p>{w}</p>
        {/each}
      </div>
    {/if}

    {#if readiness.status === 'needs_attention' && readiness.requiredMissing.length > 0}
      <div class="flex flex-wrap items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
        <div class="min-w-0 flex-1 space-y-1">
          <p class="font-medium text-destructive">Before Lifecycle is ready</p>
          <ul class="list-disc space-y-0.5 pl-4 text-muted-foreground">
            {#each readiness.requiredMissing as m}
              <li>{m.title}</li>
            {/each}
          </ul>
        </div>
      </div>
    {/if}
  {/if}

  <div class="grid gap-3">
    {#each steps as step (step.id)}
      {@const done = readiness.stepComplete[step.id]}
      <Card class={done ? 'border-emerald-500/30' : ''}>
        <CardHeader class="pb-2">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="flex items-start gap-2">
              {#if done}
                <CheckCircle2 class="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              {:else}
                <AlertCircle class="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
              {/if}
              <div>
                <CardTitle class="text-base">{step.title}</CardTitle>
                <CardDescription class="mt-1">{step.purpose}</CardDescription>
              </div>
            </div>
            <Badge variant={step.required ? 'secondary' : 'outline'}>{step.required ? 'Required' : 'Optional'}</Badge>
          </div>
        </CardHeader>
        <CardContent class="pt-0">
          <Button type="button" variant={done ? 'outline' : 'default'} class="gap-1" onclick={() => onConfigure(step.anchor)}>
            {done ? 'Review' : 'Configure'}
            <ChevronRight class="h-4 w-4" />
          </Button>
        </CardContent>
      </Card>
    {/each}
  </div>
</div>
