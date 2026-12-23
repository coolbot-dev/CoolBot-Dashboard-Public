// src/lib/stores/metrics.ts
import { writable } from 'svelte/store';
import type { MetricsData, HealthData, SystemInfo } from '$lib/types/metrics';

function createMetricsStore() {
  const { subscribe, set, update } = writable<MetricsData | null>(null);
  let refreshInterval: NodeJS.Timeout | null = null;

  return {
    subscribe,
    set,
    update,

    async fetchMetrics(options: { type?: string } = {}) {
      try {
        const params = new URLSearchParams();
        if (options.type) params.set('type', options.type);

        const response = await fetch(`/api/metrics?${params}`);
        const data: MetricsData = await response.json();
        set(data);
        return data;
      } catch (error) {
        console.error('Failed to fetch metrics:', error);
        throw error;
      }
    },

    async fetchMetricsByName(name: string) {
      try {
        const response = await fetch(`/api/metrics/${name}`);
        const data = await response.json();
        return data;
      } catch (error) {
        console.error('Failed to fetch metrics by name:', error);
        throw error;
      }
    },

    startAutoRefresh(intervalMs: number = 30000) {
      this.stopAutoRefresh();
      refreshInterval = setInterval(async () => {
        try {
          await this.fetchMetrics();
        } catch (error) {
          console.error('Auto-refresh failed:', error);
        }
      }, intervalMs);
    },

    stopAutoRefresh() {
      if (refreshInterval) {
        clearInterval(refreshInterval);
        refreshInterval = null;
      }
    }
  };
}

function createHealthStore() {
  const { subscribe, set, update } = writable<HealthData | null>(null);
  let refreshInterval: NodeJS.Timeout | null = null;

  return {
    subscribe,
    set,
    update,

    async fetchHealth() {
      try {
        const response = await fetch('/api/health', {
          headers: {
            'Content-Type': 'application/json'
          }
        });
        const data: HealthData = await response.json();
        set(data);
        return data;
      } catch (error) {
        console.error('Failed to fetch health data:', error);
        throw error;
      }
    },

    startAutoRefresh(intervalMs: number = 30000) {
      this.stopAutoRefresh();
      refreshInterval = setInterval(async () => {
        try {
          await this.fetchHealth();
        } catch (error) {
          console.error('Health auto-refresh failed:', error);
        }
      }, intervalMs);
    },

    stopAutoRefresh() {
      if (refreshInterval) {
        clearInterval(refreshInterval);
        refreshInterval = null;
      }
    }
  };
}

function createSystemStore() {
  const { subscribe, set, update } = writable<SystemInfo | null>(null);
  let refreshInterval: NodeJS.Timeout | null = null;

  return {
    subscribe,
    set,
    update,

    async fetchSystemInfo() {
      try {
        const response = await fetch('/api/system-info', {
          headers: {
            'Content-Type': 'application/json'
          }
        });
        const data: SystemInfo = await response.json();
        set(data);
        return data;
      } catch (error) {
        console.error('Failed to fetch system info:', error);
        throw error;
      }
    },

    startAutoRefresh(intervalMs: number = 30000) {
      this.stopAutoRefresh();
      refreshInterval = setInterval(async () => {
        try {
          await this.fetchSystemInfo();
        } catch (error) {
          console.error('System info auto-refresh failed:', error);
        }
      }, intervalMs);
    },

    stopAutoRefresh() {
      if (refreshInterval) {
        clearInterval(refreshInterval);
        refreshInterval = null;
      }
    }
  };
}

export const metricsStore = createMetricsStore();
export const healthStore = createHealthStore();
export const systemStore = createSystemStore();
