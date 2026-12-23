<script lang="ts">
  import * as Dialog from '$lib/components/ui/dialog';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';

  let { open = $bindable(false) }: { open?: boolean } = $props();
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[85vh] max-w-2xl overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title>How trust and signals work</Dialog.Title>
      <Dialog.Description>
        Trust score combines a fixed baseline with positive factors and subtracts active signal impact.
      </Dialog.Description>
    </Dialog.Header>

    <div class="space-y-4 text-sm">
      <section class="space-y-2">
        <p class="font-medium">Trust formula</p>
        <p class="text-muted-foreground">
          <span class="font-mono">trust = clamp(50 + positiveCredits - activeSignalPenalty, 0..100)</span>
        </p>
        <ul class="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>Baseline starts at 50.</li>
          <li>Positive credits come from account age, server age, engagement, consistency, and moderation history.</li>
          <li>Penalty comes from active signals that have not expired.</li>
        </ul>
      </section>

      <section class="space-y-2">
        <p class="font-medium">Trust tiers</p>
        <div class="flex flex-wrap gap-2">
          <Badge variant="outline">Green: 80+</Badge>
          <Badge variant="outline">Blue: 65-79.99</Badge>
          <Badge variant="outline">Yellow: 45-64.99</Badge>
          <Badge variant="outline">Orange: 25-44.99</Badge>
          <Badge variant="outline">Red: &lt;25</Badge>
        </div>
      </section>

      <section class="space-y-2">
        <p class="font-medium">Signal status meaning</p>
        <ul class="list-disc space-y-1 pl-5 text-muted-foreground">
          <li><span class="font-medium text-foreground">Active</span>: can currently reduce trust if not expired.</li>
          <li><span class="font-medium text-foreground">Acknowledged</span>: reviewed by a moderator, not counted as active.</li>
          <li><span class="font-medium text-foreground">Expired</span>: window elapsed; kept for history.</li>
        </ul>
      </section>
    </div>

    <Dialog.Footer>
      <Button type="button" variant="outline" onclick={() => (open = false)}>Close</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
