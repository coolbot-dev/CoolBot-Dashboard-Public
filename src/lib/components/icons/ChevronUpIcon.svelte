<script lang="ts">
  let { class: className = '', size = 24 }: { class?: string; size?: number } = $props();
</script>

<svg
  class={className}
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  <polyline points="18 15 12 9 6 15" />
</svg>

