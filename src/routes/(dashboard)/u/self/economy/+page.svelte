<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Separator } from '$lib/components/ui/separator';
  import { Button } from '$lib/components/ui/button';
  import * as Dialog from '$lib/components/ui/dialog';
  import { DollarSign, TrendingUp, TrendingDown, Wallet, AlertCircle, BarChart3, RefreshCw, HelpCircle, Briefcase, CreditCard, Coins, Target, Dice1, Dice6, Gamepad2, TrendingDown as TrendingDownIcon } from 'lucide-svelte';
  import { economyStore, type EconomyProfile, type Portfolio, type Transactions, type EconomyStats } from '$lib/stores/economy';
  import type { PageData } from './$types';
  import { DashboardPageActions, DashboardPageContent } from '$lib/components/dashboard';
  
  let { data }: { data: PageData } = $props();
  
  let selectedServerId = $state<string | null>(null);
  let showGuideModal = $state(false);
  
  // Initialize store value from store
  let storeValue = $state<{
    profile: EconomyProfile | null;
    portfolio: Portfolio | null;
    transactions: Transactions | null;
    stats: EconomyStats | null;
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
  
  // Subscribe to store changes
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
  
  // Auto-select server: use defaultFeedServer from profile, or first available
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
      economyStore.startAutoRefresh(data.userId, 30000); // Refresh every 30 seconds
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
  
  // Format percentage
  function formatPercent(value: number): string {
    return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
  }
</script>

<DashboardPageContent>
  <Card>
    <CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
      <div class="space-y-1">
        <CardTitle class="text-xl">Economy</CardTitle>
        <CardDescription>Your portfolio, balance, and stats across servers.</CardDescription>
      </div>
      <DashboardPageActions>
    <div class="flex items-center gap-4 flex-wrap">
      <Button variant="outline" size="sm" onclick={() => showGuideModal = true}>
        <HelpCircle class="h-4 w-4 mr-2" />
        Economy Guide
      </Button>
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
  
  {#if storeValue.profile}
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <Card>
        <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle class="text-sm font-medium">Balance</CardTitle>
          <Wallet class="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div class="text-2xl font-bold">{formatCurrency(storeValue.profile.balance)}</div>
          <p class="text-xs text-muted-foreground mt-1">Available funds</p>
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle class="text-sm font-medium">Net Worth</CardTitle>
          <TrendingUp class="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div class="text-2xl font-bold">{formatCurrency(storeValue.profile.netWorth)}</div>
          <p class="text-xs text-muted-foreground mt-1">Total assets</p>
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle class="text-sm font-medium">Lifetime Earned</CardTitle>
          <DollarSign class="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div class="text-2xl font-bold">{formatCurrency(storeValue.profile.totalEarned)}</div>
          <p class="text-xs text-muted-foreground mt-1">All-time earnings</p>
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle class="text-sm font-medium">Lifetime Spent</CardTitle>
          <TrendingDown class="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div class="text-2xl font-bold">{formatCurrency(storeValue.profile.totalSpent)}</div>
          <p class="text-xs text-muted-foreground mt-1">All-time spending</p>
        </CardContent>
      </Card>
    </div>
    
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      {#if storeValue.portfolio}
        <Card>
          <CardHeader>
            <CardTitle>Portfolio Summary</CardTitle>
            <CardDescription>Your stock holdings overview</CardDescription>
          </CardHeader>
          <CardContent class="space-y-4">
            {#if storeValue.portfolio.holdings && storeValue.portfolio.holdings.length > 0}
              <div class="space-y-2">
                <div class="flex justify-between">
                  <span class="text-sm text-muted-foreground">Total Portfolio Value:</span>
                  <span class="font-bold text-lg">{formatCurrency(storeValue.portfolio.totalValue)}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-sm text-muted-foreground">Total Gain/Loss:</span>
                  <span class="font-bold text-lg {storeValue.portfolio.totalGainLoss >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}">
                    {storeValue.portfolio.totalGainLoss >= 0 ? '+' : ''}{formatCurrency(storeValue.portfolio.totalGainLoss)}
                  </span>
                </div>
                <div class="flex justify-between">
                  <span class="text-sm text-muted-foreground">Number of Holdings:</span>
                  <span class="font-medium">{storeValue.portfolio.holdings.length}</span>
                </div>
              </div>
            {:else}
              <p class="text-muted-foreground text-center py-4">No stock holdings</p>
            {/if}
          </CardContent>
        </Card>
      {/if}
      
      {#if storeValue.stats}
        <Card>
          <CardHeader>
            <CardTitle>Statistics</CardTitle>
            <CardDescription>Detailed economy statistics</CardDescription>
          </CardHeader>
          <CardContent class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <p class="text-sm text-muted-foreground">Total Shares</p>
                <p class="text-2xl font-bold">{storeValue.stats.totalShares || 0}</p>
              </div>
              <div>
                <p class="text-sm text-muted-foreground">Unique Stocks</p>
                <p class="text-2xl font-bold">{storeValue.stats.uniqueStocks || 0}</p>
              </div>
              <div>
                <p class="text-sm text-muted-foreground">Portfolio Value</p>
                <p class="text-xl font-bold">{formatCurrency(storeValue.stats.portfolioValue || 0)}</p>
              </div>
              <div>
                <p class="text-sm text-muted-foreground">Portfolio Gain/Loss</p>
                <p class="text-xl font-bold {storeValue.stats.portfolioGainLoss >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}">
                  {storeValue.stats.portfolioGainLoss >= 0 ? '+' : ''}{formatCurrency(storeValue.stats.portfolioGainLoss || 0)}
                </p>
              </div>
            </div>
            {#if storeValue.stats.portfolioGainLossPercent !== undefined}
              <Separator />
              <div>
                <p class="text-sm text-muted-foreground">Portfolio Return</p>
                <p class="text-2xl font-bold {storeValue.stats.portfolioGainLossPercent >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}">
                  {formatPercent(storeValue.stats.portfolioGainLossPercent)}
                </p>
              </div>
            {/if}
          </CardContent>
        </Card>
      {/if}
    </div>
    
    {#if storeValue.profile.hasLoan}
      <Card class="border-yellow-500/50">
        <CardHeader>
          <CardTitle class="flex items-center gap-2">
            <AlertCircle class="h-5 w-5 text-yellow-500" />
            Active Loan
          </CardTitle>
          <CardDescription>You have an outstanding loan</CardDescription>
        </CardHeader>
        <CardContent>
          <div class="space-y-2">
            <div class="flex justify-between">
              <span class="text-sm text-muted-foreground">Loan Amount:</span>
              <span class="font-medium">{formatCurrency(storeValue.profile.loanAmount)}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-sm text-muted-foreground">Interest:</span>
              <span class="font-medium">{formatCurrency(storeValue.profile.loanInterest)}</span>
            </div>
            <Separator />
            <div class="flex justify-between">
              <span class="text-sm font-medium">Total Owed:</span>
              <span class="font-bold text-lg">{formatCurrency(storeValue.profile.loanAmount + storeValue.profile.loanInterest)}</span>
            </div>
          </div>
        </CardContent>
      </Card>
    {/if}
  {:else}
    <Card>
      <CardContent class="py-8">
        <p class="text-muted-foreground text-center">No economy profile found</p>
      </CardContent>
    </Card>
  {/if}
</DashboardPageContent>

<!-- Economy Guide Modal -->
<Dialog.Root bind:open={showGuideModal}>
  <Dialog.Content class="!max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
    <Dialog.Header>
      <Dialog.Title>Economy System Guide</Dialog.Title>
      <Dialog.Description>
        Learn how to make money and use the economy system
      </Dialog.Description>
    </Dialog.Header>
    <div class="flex-1 overflow-y-auto pr-2">
      <div class="space-y-6 py-4">
        <!-- Ways to Make Money -->
        <section>
          <h3 class="text-lg font-semibold mb-3 flex items-center gap-2">
            <DollarSign class="h-5 w-5" />
            Ways to Make Money
          </h3>
          <div class="space-y-3">
            <div class="flex items-start gap-3 p-3 rounded-lg border">
              <Briefcase class="h-5 w-5 mt-0.5 text-muted-foreground" />
              <div>
                <p class="font-medium">/gamble work</p>
                <p class="text-sm text-muted-foreground">Earn $150-$900 per work session. Lower amounts are more likely. 30 minute cooldown.</p>
              </div>
            </div>
            <div class="flex items-start gap-3 p-3 rounded-lg border">
              <CreditCard class="h-5 w-5 mt-0.5 text-muted-foreground" />
              <div>
                <p class="font-medium">/gamble daily</p>
                <p class="text-sm text-muted-foreground">Claim a daily reward of $750-$2,500. Available once per 24 hours.</p>
              </div>
            </div>
            <div class="flex items-start gap-3 p-3 rounded-lg border">
              <Target class="h-5 w-5 mt-0.5 text-muted-foreground" />
              <div>
                <p class="font-medium">/gamble rob [user]</p>
                <p class="text-sm text-muted-foreground">Attempt to rob another user. Success chance varies based on balances and debt status. 1 hour cooldown.</p>
              </div>
            </div>
          </div>
        </section>

        <Separator />

        <!-- Casino Games -->
        <section>
          <h3 class="text-lg font-semibold mb-3 flex items-center gap-2">
            <Gamepad2 class="h-5 w-5" />
            Casino Games & Odds
          </h3>
          <div class="space-y-3">
            <div class="p-3 rounded-lg border">
              <p class="font-medium mb-2">/gamble coinflip</p>
              <p class="text-sm text-muted-foreground mb-2">Bet on heads or tails. Double your bet if you win.</p>
              <div class="text-sm space-y-1">
                <p><span class="font-medium">Win Chance:</span> 50%</p>
                <p><span class="font-medium">Payout:</span> 2x bet (1:1)</p>
                <p><span class="font-medium">House Edge:</span> 0%</p>
              </div>
            </div>
            <div class="p-3 rounded-lg border">
              <p class="font-medium mb-2">/gamble roulette</p>
              <p class="text-sm text-muted-foreground mb-2">Bet on colors, numbers, or ranges. European roulette with 37 numbers (0-36).</p>
              <div class="text-sm space-y-1">
                <p><span class="font-medium">Red/Black/Even/Odd/High/Low:</span> 48.65% win chance, 2x payout (1:1)</p>
                <p><span class="font-medium">Dozen bets:</span> 32.43% win chance, 3x payout (2:1)</p>
                <p><span class="font-medium">Single number:</span> 2.70% win chance, 36x payout (35:1)</p>
                <p><span class="font-medium">House Edge:</span> 2.70%</p>
              </div>
            </div>
            <div class="p-3 rounded-lg border">
              <p class="font-medium mb-2">/gamble slots</p>
              <p class="text-sm text-muted-foreground mb-2">Spin the reels and match symbols for big wins.</p>
              <div class="text-sm space-y-1">
                <p><span class="font-medium">Jackpot (Three 7s):</span> 0.29% chance, 100x payout</p>
                <p><span class="font-medium">Big Win (Three BARs):</span> 0.29% chance, 10x payout</p>
                <p><span class="font-medium">Medium Win (Three BELLs):</span> 0.29% chance, 5x payout</p>
                <p><span class="font-medium">Small Win (Other matches):</span> ~37% chance, 2x payout</p>
                <p><span class="font-medium">House Edge:</span> ~26%</p>
              </div>
            </div>
            <div class="p-3 rounded-lg border">
              <p class="font-medium mb-2">/gamble blackjack</p>
              <p class="text-sm text-muted-foreground mb-2">Beat the dealer without going over 21. Uses standard blackjack rules.</p>
              <div class="text-sm space-y-1">
                <p><span class="font-medium">Natural Blackjack:</span> 2.5x payout</p>
                <p><span class="font-medium">Regular Win:</span> 2x payout</p>
                <p><span class="font-medium">Push (Tie):</span> Bet returned</p>
                <p><span class="font-medium">House Edge:</span> ~0.5% (with optimal play)</p>
              </div>
            </div>
          </div>
        </section>

        <Separator />

        <!-- Stock Market -->
        <section>
          <h3 class="text-lg font-semibold mb-3 flex items-center gap-2">
            <BarChart3 class="h-5 w-5" />
            Stock Market
          </h3>
          <div class="space-y-3">
            <div class="p-3 rounded-lg border">
              <p class="font-medium">/stock buy [ticker] [quantity]</p>
              <p class="text-sm text-muted-foreground">Buy stocks using real market prices. Prices are fetched from live market data. Maximum 10,000 shares per transaction.</p>
            </div>
            <div class="p-3 rounded-lg border">
              <p class="font-medium">/stock sell [ticker] [quantity]</p>
              <p class="text-sm text-muted-foreground">Sell your stock holdings. Capital gains tax applies: 15% for holdings less than 3 days, 5% for 3+ days. Uses FIFO (First In First Out) method.</p>
            </div>
            <div class="p-3 rounded-lg border">
              <p class="font-medium">/stock quote [ticker]</p>
              <p class="text-sm text-muted-foreground">Get current stock price and market data for a ticker symbol (e.g., AAPL, MSFT, GOOGL).</p>
            </div>
            <div class="p-3 rounded-lg border">
              <p class="font-medium">/stock portfolio [user]</p>
              <p class="text-sm text-muted-foreground">View your stock portfolio showing all holdings, current values, and gain/loss. Optional user parameter to view others' portfolios.</p>
            </div>
          </div>
        </section>

        <Separator />

        <!-- Other Commands -->
        <section>
          <h3 class="text-lg font-semibold mb-3 flex items-center gap-2">
            <Coins class="h-5 w-5" />
            Other Commands
          </h3>
          <div class="space-y-3">
            <div class="p-3 rounded-lg border">
              <p class="font-medium">/gamble balance</p>
              <p class="text-sm text-muted-foreground">View your current balance and financial information.</p>
            </div>
            <div class="p-3 rounded-lg border">
              <p class="font-medium">/gamble pay [user] [amount]</p>
              <p class="text-sm text-muted-foreground">Send money to another user.</p>
            </div>
            <div class="p-3 rounded-lg border">
              <p class="font-medium">/gamble loan [amount]</p>
              <p class="text-sm text-muted-foreground">Take out a loan. Interest rates vary from 5-10% daily based on loan amount. Must repay existing loans before taking a new one.</p>
            </div>
            <div class="p-3 rounded-lg border">
              <p class="font-medium">/gamble repay [amount]</p>
              <p class="text-sm text-muted-foreground">Repay part or all of your loan. Interest is calculated daily.</p>
            </div>
            <div class="p-3 rounded-lg border">
              <p class="font-medium">/gamble chances</p>
              <p class="text-sm text-muted-foreground">View detailed odds and house edge for all casino games.</p>
            </div>
          </div>
        </section>
      </div>
    </div>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => showGuideModal = false}>Close</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
