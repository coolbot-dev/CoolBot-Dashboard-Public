<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
  import { TrendingUp, TrendingDown, AlertCircle, RefreshCw } from 'lucide-svelte';
  import { economyStore, type Portfolio } from '$lib/stores/economy';
  import type { PageData } from './$types';
  import { DashboardPageActions, DashboardPageContent } from '$lib/components/dashboard';
  
  let { data }: { data: PageData } = $props();
  
  let buyTicker = $state('');
  let buyQuantity = $state(1);
  let sellTicker = $state('');
  let sellQuantity = $state(1);
  let quoteTicker = $state('');
  let quoteData = $state<any>(null);
  let loading = $state(false);
  let error = $state<string | null>(null);
  let success = $state<string | null>(null);
  let selectedServerId = $state<string | null>(null);
  
  // Subscribe to store
  let storeValue = $state<{
    profile: any;
    portfolio: Portfolio | null;
    transactions: any;
    stats: any;
    loading: boolean;
    error: string | null;
    lastUpdated: number | null;
  }>({
    profile: null,
    portfolio: null,
    transactions: null,
    stats: null,
    loading: false,
    error: null,
    lastUpdated: null
  });
  
  $effect(() => {
    const unsubscribe = economyStore.subscribe((value) => {
      storeValue = value;
    });
    return unsubscribe;
  });
  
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
    const profile = storeValue.profile;
    if (!selectedServerId && servers.length > 0) {
      if (profile?.defaultFeedServer) {
        const defaultServer = servers.find(s => s.id === profile.defaultFeedServer);
        if (defaultServer) {
          selectedServerId = defaultServer.id;
          return;
        }
      }
      if (servers.length === 1) {
        selectedServerId = servers[0].id;
      }
    }
  });
  
  // Load data and start auto-refresh
  onMount(() => {
    if (data.userId) {
      economyStore.load(data.userId);
      economyStore.startAutoRefresh(data.userId, 30000);
    }
  });
  
  onDestroy(() => {
    economyStore.stopAutoRefresh();
  });
  
  async function manualRefresh() {
    if (data.userId) {
      await economyStore.refresh(data.userId);
    }
  }
  
  // Format currency - values are already in dollars
  function formatCurrency(amount: number): string {
    if (amount == null || isNaN(amount)) return '$0.00';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  }
  
  async function fetchStockQuote(ticker: string) {
    if (!ticker) return;
    loading = true;
    error = null;
    quoteData = null;
    try {
      const response = await fetch(`/api/economy?path=/economy/stock/quote/${ticker.toUpperCase()}`);
      if (response.ok) {
        const result = await response.json();
        quoteData = result.data || result;
      } else {
        const errorResult = await response.json().catch(() => ({}));
        error = errorResult.error?.message || errorResult.message || 'Failed to fetch stock quote';
      }
    } catch (e) {
      error = 'Error fetching stock quote';
    } finally {
      loading = false;
    }
  }
  
  async function buyStock() {
    if (!buyTicker || !selectedServerId) {
      error = 'Please select a server and enter a ticker';
      return;
    }
    if (buyQuantity <= 0) {
      error = 'Quantity must be greater than 0';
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
          path: '/economy/stock/buy',
          ticker: buyTicker.toUpperCase(),
          quantity: buyQuantity,
          guildId: selectedServerId
        })
      });
      if (response.ok) {
        const result = await response.json();
        success = `Stock purchased successfully! Bought ${buyQuantity} shares of ${buyTicker.toUpperCase()}`;
        buyTicker = '';
        buyQuantity = 1;
        quoteData = null;
        // Refresh store data
        if (data.userId) {
          await economyStore.refresh(data.userId);
        }
      } else {
        const result = await response.json().catch(() => ({}));
        error = result.error?.message || result.message || 'Failed to buy stock';
      }
    } catch (e) {
      error = 'Error buying stock';
    } finally {
      loading = false;
    }
  }
  
  async function sellStock() {
    if (!sellTicker || !selectedServerId) {
      error = 'Please select a server and enter a ticker';
      return;
    }
    if (sellQuantity <= 0) {
      error = 'Quantity must be greater than 0';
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
          path: '/economy/stock/sell',
          ticker: sellTicker.toUpperCase(),
          quantity: sellQuantity,
          guildId: selectedServerId
        })
      });
      if (response.ok) {
        const result = await response.json();
        success = `Stock sold successfully! Sold ${sellQuantity} shares of ${sellTicker.toUpperCase()}`;
        sellTicker = '';
        sellQuantity = 1;
        quoteData = null;
        // Refresh store data
        if (data.userId) {
          await economyStore.refresh(data.userId);
        }
      } else {
        const result = await response.json().catch(() => ({}));
        error = result.error?.message || result.message || 'Failed to sell stock';
      }
    } catch (e) {
      error = 'Error selling stock';
    } finally {
      loading = false;
    }
  }
</script>

<DashboardPageContent>
  <Card>
    <CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
      <div class="space-y-1">
        <CardTitle class="text-xl">Stocks</CardTitle>
        <CardDescription>Look up quotes, buy and sell stocks, and view your holdings.</CardDescription>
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
      <CardTitle>Stock Quote</CardTitle>
      <CardDescription>Look up current stock prices</CardDescription>
    </CardHeader>
    <CardContent class="space-y-4">
      <div class="flex gap-2">
        <Input
          placeholder="Enter ticker symbol (e.g., AAPL)"
          bind:value={quoteTicker}
          onkeydown={(e) => e.key === 'Enter' && fetchStockQuote(quoteTicker)}
        />
        <Button onclick={() => fetchStockQuote(quoteTicker)} disabled={loading || !quoteTicker}>
          Get Quote
        </Button>
      </div>
      
      {#if quoteData}
        <div class="p-4 border rounded-lg space-y-2">
          <div class="flex justify-between">
            <span class="font-bold text-lg">{quoteData.ticker}</span>
            <span class="font-bold text-lg">{formatCurrency(quoteData.currentPrice)}</span>
          </div>
          <div class="flex items-center gap-2 text-sm">
            {#if quoteData.change >= 0}
              <TrendingUp class="h-4 w-4 text-green-600" />
              <span class="text-green-600">+{formatCurrency(quoteData.change)} ({quoteData.percentChange?.toFixed(2) || '0.00'}%)</span>
            {:else}
              <TrendingDown class="h-4 w-4 text-red-600" />
              <span class="text-red-600">{formatCurrency(quoteData.change)} ({quoteData.percentChange?.toFixed(2) || '0.00'}%)</span>
            {/if}
          </div>
        </div>
      {/if}
    </CardContent>
  </Card>
  
  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
    <Card>
      <CardHeader>
        <CardTitle>Buy Stocks</CardTitle>
        <CardDescription>Purchase stocks with your balance</CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        <div class="space-y-2">
          <Label for="buy-ticker">Ticker Symbol</Label>
          <Input id="buy-ticker" placeholder="AAPL" bind:value={buyTicker} />
        </div>
        <div class="space-y-2">
          <Label for="buy-quantity">Quantity</Label>
          <Input id="buy-quantity" type="number" min="1" bind:value={buyQuantity} />
        </div>
        <Button onclick={buyStock} disabled={loading || !buyTicker || !selectedServerId || buyQuantity <= 0} class="w-full">
          Buy Stock
        </Button>
      </CardContent>
    </Card>
    
    <Card>
      <CardHeader>
        <CardTitle>Sell Stocks</CardTitle>
        <CardDescription>Sell stocks from your portfolio</CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        <div class="space-y-2">
          <Label for="sell-ticker">Ticker Symbol</Label>
          <Input id="sell-ticker" placeholder="AAPL" bind:value={sellTicker} />
        </div>
        <div class="space-y-2">
          <Label for="sell-quantity">Quantity</Label>
          <Input id="sell-quantity" type="number" min="1" bind:value={sellQuantity} />
        </div>
        <Button onclick={sellStock} disabled={loading || !sellTicker || !selectedServerId || sellQuantity <= 0} class="w-full" variant="destructive">
          Sell Stock
        </Button>
      </CardContent>
    </Card>
  </div>
  
  {#if storeValue.portfolio && storeValue.portfolio.holdings && storeValue.portfolio.holdings.length > 0}
    <Card>
      <CardHeader>
        <CardTitle>Current Holdings</CardTitle>
        <CardDescription>Your stock portfolio</CardDescription>
      </CardHeader>
      <CardContent>
        <div class="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ticker</TableHead>
                <TableHead>Quantity</TableHead>
                <TableHead>Current Price</TableHead>
                <TableHead>Value</TableHead>
                <TableHead>Gain/Loss</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {#each storeValue.portfolio.holdings as holding}
                <TableRow>
                  <TableCell class="font-medium">{holding.ticker}</TableCell>
                  <TableCell>{holding.quantity}</TableCell>
                  <TableCell>{formatCurrency(holding.currentPrice)}</TableCell>
                  <TableCell>{formatCurrency(holding.currentValue)}</TableCell>
                  <TableCell>
                    <div class="flex items-center gap-1 {holding.gainLoss >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}">
                      {#if holding.gainLoss >= 0}
                        <TrendingUp class="h-4 w-4" />
                      {:else}
                        <TrendingDown class="h-4 w-4" />
                      {/if}
                      <span>{holding.gainLoss >= 0 ? '+' : ''}{formatCurrency(holding.gainLoss)}</span>
                      <span class="text-xs">({holding.gainLossPercent >= 0 ? '+' : ''}{holding.gainLossPercent.toFixed(2)}%)</span>
                    </div>
                  </TableCell>
                </TableRow>
              {/each}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  {/if}
</DashboardPageContent>

