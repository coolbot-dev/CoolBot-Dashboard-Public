<script lang="ts">
  let { children } = $props();
</script>

<!-- Ops Console owns navigation + chrome; no duplicate “dashboard back” strip -->
<div class="h-full min-h-0">
  {#if children}{@render children()}{/if}
</div>
