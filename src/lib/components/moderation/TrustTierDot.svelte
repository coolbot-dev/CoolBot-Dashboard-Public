<script lang="ts">
  import { trustTierAriaLabel, trustTierDotClass } from '$lib/moderation/trustTierVisual';

  let { tier }: { tier: unknown } = $props();
</script>

<span
  class="inline-flex shrink-0 items-center justify-center"
  title={trustTierAriaLabel(tier)}
  role="img"
  aria-label={trustTierAriaLabel(tier)}
>
  <span class="h-3 w-3 rounded-full {trustTierDotClass(tier)}"></span>
</span>
