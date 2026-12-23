import { writable, derived, get } from 'svelte/store';
import { browser } from '$app/environment';

export interface EconomyProfile {
  balance: number;
  netWorth: number;
  totalEarned: number;
  totalSpent: number;
  loanAmount: number;
  loanInterest: number;
  hasLoan: boolean;
  defaultFeedServer?: string | null;
}

export interface PortfolioHolding {
  ticker: string;
  quantity: number;
  currentPrice: number;
  currentValue: number;
  averageBuyPrice: number;
  costBasis: number;
  gainLoss: number;
  gainLossPercent: number;
}

export interface Portfolio {
  holdings: PortfolioHolding[];
  totalValue: number;
  totalCostBasis: number;
  totalGainLoss: number;
}

export interface StockTransaction {
  ticker: string;
  sharePrice: number;
  quantity: number;
  transactionDate: number;
  transactionType: 'BUY' | 'SELL';
  totalValue: number;
}

export interface Transactions {
  transactions: StockTransaction[];
  total: number;
}

export interface EconomyStats {
  totalShares: number;
  uniqueStocks: number;
  portfolioValue: number;
  portfolioCostBasis: number;
  portfolioGainLoss: number;
  portfolioGainLossPercent: number;
}

interface EconomyStore {
  profile: EconomyProfile | null;
  portfolio: Portfolio | null;
  transactions: Transactions | null;
  stats: EconomyStats | null;
  loading: boolean;
  error: string | null;
  lastUpdated: number | null;
}

const initialState: EconomyStore = {
  profile: null,
  portfolio: null,
  transactions: null,
  stats: null,
  loading: false,
  error: null,
  lastUpdated: null
};

function createEconomyStore() {
  const { subscribe, set, update } = writable<EconomyStore>(initialState);
  
  let refreshInterval: ReturnType<typeof setInterval> | null = null;
  let isRefreshing = false;
  
  async function fetchProfile(userId: string): Promise<EconomyProfile | null> {
    try {
      const response = await fetch(`/api/economy?path=/economy/profile/${userId}`);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error?.message || 'Failed to fetch profile');
      }
      const data = await response.json();
      return data.data || data;
    } catch (err: any) {
      console.error('Failed to fetch profile:', err);
      throw err;
    }
  }
  
  async function fetchPortfolio(userId: string): Promise<Portfolio | null> {
    try {
      const response = await fetch(`/api/economy?path=/economy/portfolio/${userId}`);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error?.message || 'Failed to fetch portfolio');
      }
      const data = await response.json();
      return data.data || data;
    } catch (err: any) {
      console.error('Failed to fetch portfolio:', err);
      throw err;
    }
  }
  
  async function fetchTransactions(userId: string): Promise<Transactions | null> {
    try {
      const response = await fetch(`/api/economy?path=/economy/transactions/${userId}`);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error?.message || 'Failed to fetch transactions');
      }
      const data = await response.json();
      return data.data || data;
    } catch (err: any) {
      console.error('Failed to fetch transactions:', err);
      throw err;
    }
  }
  
  async function fetchStats(userId: string): Promise<EconomyStats | null> {
    try {
      const response = await fetch(`/api/economy?path=/economy/stats/${userId}`);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error?.message || 'Failed to fetch stats');
      }
      const data = await response.json();
      return data.data || data;
    } catch (err: any) {
      console.error('Failed to fetch stats:', err);
      throw err;
    }
  }
  
  async function load(userId: string, options: { includeTransactions?: boolean } = {}) {
    if (isRefreshing) return;
    
    update(state => ({ ...state, loading: true, error: null }));
    
    try {
      const [profile, portfolio, stats, transactions] = await Promise.all([
        fetchProfile(userId),
        fetchPortfolio(userId),
        fetchStats(userId),
        options.includeTransactions ? fetchTransactions(userId) : Promise.resolve(null)
      ]);
      
      update(state => ({
        ...state,
        profile,
        portfolio,
        stats,
        transactions: transactions || state.transactions,
        loading: false,
        error: null,
        lastUpdated: Date.now()
      }));
    } catch (err: any) {
      update(state => ({
        ...state,
        loading: false,
        error: err.message || 'Failed to load economy data'
      }));
    }
  }
  
  async function refresh(userId: string, options: { includeTransactions?: boolean } = {}) {
    await load(userId, options);
  }
  
  function startAutoRefresh(userId: string, intervalMs: number = 30000, options: { includeTransactions?: boolean } = {}) {
    if (!browser) return;
    
    stopAutoRefresh();
    
    // Load immediately
    load(userId, options);
    
    // Then refresh periodically
    refreshInterval = setInterval(() => {
      refresh(userId, options);
    }, intervalMs);
  }
  
  function stopAutoRefresh() {
    if (refreshInterval) {
      clearInterval(refreshInterval);
      refreshInterval = null;
    }
  }
  
  function reset() {
    stopAutoRefresh();
    set(initialState);
  }
  
  return {
    subscribe,
    load,
    refresh,
    startAutoRefresh,
    stopAutoRefresh,
    reset
  };
}

export const economyStore = createEconomyStore();



