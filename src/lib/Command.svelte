<script lang="ts">
  import { Card, CardContent, CardHeader } from '$lib/components/ui/card';
  import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
  } from '$lib/components/ui/accordion';
  let { command } = $props();
  const hasOptions = command.options?.length > 0;
</script>

<Card class="transition-colors hover:border-primary/30">
  {#if hasOptions}
    <Accordion type="single" class="w-full">
      <AccordionItem value="options" class="border-0">
        <AccordionTrigger class="px-6 py-4 hover:no-underline [&[data-state=open]>svg]:rotate-180">
          <div class="flex flex-col items-start gap-1.5 text-left">
            <span class="font-semibold text-primary">/{command.name}</span>
            <span class="text-sm font-normal text-muted-foreground">{command.help}</span>
          </div>
        </AccordionTrigger>
        <AccordionContent class="px-6 pb-4 pt-0">
          <p class="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Available options
          </p>
          <ul class="space-y-2">
            {#each command.options as option}
              <li class="flex flex-wrap items-baseline gap-2 text-sm">
                <span class="font-medium text-foreground">{option.name}</span>
                <span class="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                  {option.type}
                </span>
                <span class="text-muted-foreground">{option.description}</span>
              </li>
            {/each}
          </ul>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  {:else}
    <CardHeader class="pb-6">
      <span class="font-semibold text-primary">/{command.name}</span>
      <p class="text-sm text-muted-foreground">{command.help}</p>
    </CardHeader>
  {/if}
</Card>
