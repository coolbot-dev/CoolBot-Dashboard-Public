<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { Button } from '$lib/components/ui/button';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';

  onMount(() => {
    // Redirect to dashboard by default
    goto('/u/owner/dashboard', { replaceState: true });
  });
</script>

<svelte:head>
  <title>Owner Dashboard</title>
</svelte:head>

<div class="flex items-center justify-center min-h-[60vh]">
  <Card class="max-w-md">
    <CardHeader>
      <CardTitle>Owner Dashboard</CardTitle>
      <CardDescription>Redirecting to dashboard...</CardDescription>
    </CardHeader>
    <CardContent>
      <Button asChild>
        <a href="/u/owner/dashboard">Go to Dashboard</a>
      </Button>
    </CardContent>
  </Card>
</div>


