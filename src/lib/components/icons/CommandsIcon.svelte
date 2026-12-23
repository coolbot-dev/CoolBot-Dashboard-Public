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
  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  <line x1="9" y1="10" x2="15" y2="10" />
  <line x1="9" y1="14" x2="15" y2="14" />
</svg>

