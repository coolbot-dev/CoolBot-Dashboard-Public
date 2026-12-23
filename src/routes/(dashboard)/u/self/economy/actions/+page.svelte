<script lang="ts">
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Separator } from '$lib/components/ui/separator';
  import { AlertCircle, Calendar, CreditCard } from 'lucide-svelte';
  import { invalidateAll } from '$app/navigation';
  import type { PageData } from './$types';
  import { DashboardPageActions, DashboardPageContent } from '$lib/components/dashboard';
  
  let { data }: { data: PageData } = $props();
  
  let dailyLoading = $state(false);
  let loanAmount = $state(0);
  let repayAmount = $state(0);
  let selectedServerId = $state<string | null>(null);
  let error = $state<string | null>(null);
  let success = $state<string | null>(null);
  let loading = $state(false);
  
  // Get available servers with economy enabled from page data
  let availableServers = $derived.by((): Array<{ id: string; name: string }> => {
    if (!data.servers || !Array.isArray(data.servers)) return [];
    return data.servers
      .filter((s: any) => s.permissions?.economy === true)
      .map((s: any) => ({ 
        id: s.object_id || s.id, 
        name: s.object_name || s.name || s.object_id || 'Unknown Server' 
      }));
  });
  
  // Auto-select server
  $effect(() => {
    const servers = availableServers;
    if (!selectedServerId && servers.length === 1) {
      selectedServerId = servers[0].id;
    }
  });
  
  // Format currency
  function formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  }
  
  async function claimDaily() {
    if (!selectedServerId) {
      error = 'Please select a server';
      return;
    }
    dailyLoading = true;
    error = null;
    success = null;
    try {
      const response = await fetch('/api/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          path: '/economy/daily',
          guildId: selectedServerId 
        })
      });
      if (response.ok) {
        const result = await response.json();
        const reward = result.data?.reward || result.data?.amount || result.reward || 0;
        success = `Daily reward claimed! Received ${formatCurrency(reward)}`;
        await invalidateAll();
      } else {
        const result = await response.json().catch(() => ({}));
        error = result.error?.message || result.message || 'Failed to claim daily reward';
      }
    } catch (e) {
      error = 'Error claiming daily reward';
    } finally {
      dailyLoading = false;
    }
  }
  
  async function requestLoan() {
    if (!selectedServerId || loanAmount <= 0) {
      error = 'Please select a server and enter a valid loan amount';
      return;
    }
    loading = true;
    error = null;
    success = null;
    try {
      const response = await fetch('/api/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          path: '/economy/loan',
          amount: loanAmount,
          guildId: selectedServerId 
        })
      });
      if (response.ok) {
        success = `Loan of ${formatCurrency(loanAmount)} approved!`;
        loanAmount = 0;
        await invalidateAll();
      } else {
        const result = await response.json().catch(() => ({}));
        error = result.error?.message || result.message || 'Failed to request loan';
      }
    } catch (e) {
      error = 'Error requesting loan';
    } finally {
      loading = false;
    }
  }
  
  async function repayLoan() {
    if (!selectedServerId || repayAmount <= 0) {
      error = 'Please select a server and enter a valid repayment amount';
      return;
    }
    loading = true;
    error = null;
    success = null;
    try {
      const response = await fetch('/api/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          path: '/economy/repay',
          amount: repayAmount,
          guildId: selectedServerId 
        })
      });
      if (response.ok) {
        success = `Repaid ${formatCurrency(repayAmount)} towards your loan!`;
        repayAmount = 0;
        await invalidateAll();
      } else {
        const result = await response.json().catch(() => ({}));
        error = result.error?.message || result.message || 'Failed to repay loan';
      }
    } catch (e) {
      error = 'Error repaying loan';
    } finally {
      loading = false;
    }
  }
</script>

<DashboardPageContent>
  <Card>
    <CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
      <div class="space-y-1">
        <CardTitle class="text-xl">Economy actions</CardTitle>
        <CardDescription>Claim daily rewards and manage loans.</CardDescription>
      </div>
      <DashboardPageActions>
        {#if availableServers.length > 0}
          <div class="flex items-center gap-2">
            <label for="server-select" class="text-sm text-muted-foreground">Server:</label>
            <select
              id="server-select"
              bind:value={selectedServerId}
              class="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <option value="">Select a server</option>
              {#each availableServers as server}
                <option value={server.id}>{server.name}</option>
              {/each}
            </select>
          </div>
        {/if}
      </DashboardPageActions>
    </CardHeader>
  </Card>

  {#if error}
    <div class="bg-destructive/10 text-destructive px-4 py-3 rounded-md flex items-center gap-2">
      <AlertCircle class="h-4 w-4" />
      <span>{error}</span>
    </div>
  {/if}
  
  {#if success}
    <div class="bg-green-500/10 text-green-600 dark:text-green-400 px-4 py-3 rounded-md">
      {success}
    </div>
  {/if}
  
  <Card>
    <CardHeader>
      <CardTitle class="flex items-center gap-2">
        <Calendar class="h-5 w-5" />
        Daily Reward
      </CardTitle>
      <CardDescription>Claim your daily reward (once per 24 hours)</CardDescription>
    </CardHeader>
    <CardContent>
      <Button onclick={claimDaily} disabled={dailyLoading || !selectedServerId} class="w-full">
        {dailyLoading ? 'Claiming...' : 'Claim Daily Reward'}
      </Button>
    </CardContent>
  </Card>
  
  <Card>
    <CardHeader>
      <CardTitle class="flex items-center gap-2">
        <CreditCard class="h-5 w-5" />
        Loans
      </CardTitle>
      <CardDescription>Manage your loans</CardDescription>
    </CardHeader>
    <CardContent class="space-y-4">
      <div class="space-y-2">
        <Label>Take Out Loan</Label>
        <div class="flex gap-2">
          <Input type="number" placeholder="Amount" bind:value={loanAmount} min="1" />
          <Button onclick={requestLoan} disabled={loading || !selectedServerId || loanAmount <= 0}>
            Request Loan
          </Button>
        </div>
      </div>
      <Separator />
      <div class="space-y-2">
        <Label>Repay Loan</Label>
        <div class="flex gap-2">
          <Input type="number" placeholder="Amount" bind:value={repayAmount} min="1" />
          <Button onclick={repayLoan} disabled={loading || !selectedServerId || repayAmount <= 0}>
            Repay Loan
          </Button>
        </div>
      </div>
    </CardContent>
  </Card>
</DashboardPageContent>

