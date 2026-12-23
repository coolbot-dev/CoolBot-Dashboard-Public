<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  
  onMount(() => {
    goto('/u/self/economy');
  });
</script>

<div class="flex items-center justify-center h-full">
  <p class="text-gray-500">Redirecting...</p>
</div>

