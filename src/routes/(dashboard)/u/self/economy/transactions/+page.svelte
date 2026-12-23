<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
  import { Badge } from '$lib/components/ui/badge';
  import { History, RefreshCw } from 'lucide-svelte';
  import { economyStore, type Transactions } from '$lib/stores/economy';
  import type { PageData } from './$types';
  import { DashboardPageActions, DashboardPageContent } from '$lib/components/dashboard';
  
  let { data }: { data: PageData } = $props();
  
  // Subscribe to store
  let storeValue = $state<{
    profile: any;
    portfolio: any;
    transactions: Transactions | null;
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
  
  // Load data and start auto-refresh
  onMount(() => {
    if (data.userId) {
      economyStore.load(data.userId, { includeTransactions: true });
      economyStore.startAutoRefresh(data.userId, 30000, { includeTransactions: true });
    }
  });
  
  onDestroy(() => {
    economyStore.stopAutoRefresh();
  });
  
  async function manualRefresh() {
    if (data.userId) {
      await economyStore.refresh(data.userId, { includeTransactions: true });
    }
  }
  
  // Format currency - sharePrice is in cents, need to convert to dollars
  function formatCurrency(amount: number): string {
    if (amount == null || isNaN(amount)) return '$0.00';
    // If amount seems like cents (very large), divide by 100
    // Otherwise assume it's already in dollars
    const dollars = amount > 1000000 ? amount / 100 : amount;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(dollars);
  }
  
  // Format date - handle both number timestamps and MongoDB date objects
  function formatDate(dateValue: any): string {
    if (!dateValue) return 'Invalid Date';
    
    let timestamp: number;
    
    // Handle MongoDB date object format: { $numberLong: "..." }
    if (typeof dateValue === 'object' && dateValue.$numberLong) {
      timestamp = parseInt(dateValue.$numberLong);
    } else if (typeof dateValue === 'object' && dateValue.getTime) {
      // Date object
      timestamp = dateValue.getTime();
    } else if (typeof dateValue === 'number') {
      timestamp = dateValue;
    } else if (typeof dateValue === 'string') {
      timestamp = parseInt(dateValue);
    } else {
      return 'Invalid Date';
    }
    
    if (isNaN(timestamp)) return 'Invalid Date';
    
    return new Date(timestamp).toLocaleString();
  }
</script>

<DashboardPageContent>
  <Card>
    <CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
      <div class="space-y-1">
        <CardTitle class="text-xl">Transactions</CardTitle>
        <CardDescription>All your stock buy and sell transactions</CardDescription>
      </div>
      <DashboardPageActions>
        <div class="flex items-center gap-4">
          {#if storeValue.loading}
            <RefreshCw class="h-4 w-4 animate-spin text-muted-foreground" />
          {/if}
          {#if storeValue.lastUpdated}
            <span class="text-xs text-muted-foreground">
              Updated {new Date(storeValue.lastUpdated).toLocaleTimeString()}
            </span>
          {/if}
          <button
            onclick={manualRefresh}
            disabled={storeValue.loading}
            class="flex items-center gap-2 px-3 py-1.5 text-sm rounded-md border border-input bg-background hover:bg-accent hover:text-accent-foreground disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw class="h-4 w-4 {storeValue.loading ? 'animate-spin' : ''}" />
            Refresh
          </button>
        </div>
      </DashboardPageActions>
    </CardHeader>
  </Card>

  {#if storeValue.error}
    <Card>
      <CardContent class="py-8">
        <div class="flex items-center gap-2 text-destructive">
          <AlertCircle class="h-5 w-5" />
          <p>{storeValue.error}</p>
        </div>
      </CardContent>
    </Card>
  {/if}
  
  <Card>
    <CardContent>
      {#if storeValue.transactions && storeValue.transactions.transactions && storeValue.transactions.transactions.length > 0}
        <div class="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Ticker</TableHead>
                <TableHead>Quantity</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Total Value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {#each storeValue.transactions.transactions as transaction}
                {@const dateValue = transaction.transactionDate ?? transaction.date}
                {@const sharePriceCents = transaction.sharePrice ?? (transaction.price ? transaction.price * 100 : 0)}
                {@const quantity = transaction.quantity ?? 0}
                {@const totalValue = transaction.totalValue ?? (sharePriceCents * Math.abs(quantity) / 100)}
                <TableRow>
                  <TableCell>{formatDate(dateValue)}</TableCell>
                  <TableCell>
                    <Badge variant={transaction.type === 'BUY' ? 'default' : 'destructive'}>
                      {transaction.type}
                    </Badge>
                  </TableCell>
                  <TableCell class="font-medium">{transaction.ticker}</TableCell>
                  <TableCell>{Math.abs(quantity)}</TableCell>
                  <TableCell>{formatCurrency(sharePriceCents / 100)}</TableCell>
                  <TableCell>{formatCurrency(totalValue)}</TableCell>
                </TableRow>
              {/each}
            </TableBody>
          </Table>
        </div>
        <div class="mt-4 text-sm text-muted-foreground">
          Showing {storeValue.transactions.transactions.length} of {storeValue.transactions.total || storeValue.transactions.transactions.length} transactions
        </div>
      {:else}
        <div class="text-center py-12">
          <History class="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <p class="text-muted-foreground">No transactions yet</p>
          <p class="text-sm text-muted-foreground mt-2">Start trading stocks to see your transaction history here</p>
        </div>
      {/if}
    </CardContent>
  </Card>
</DashboardPageContent>

