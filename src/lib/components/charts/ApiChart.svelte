<script lang="ts">
  import type { MetricsData } from '$lib/types/metrics';

  interface Props {
    metrics: MetricsData | null;
  }

  let { metrics }: Props = $props();


  function calculateApiStats(metrics: MetricsData | null) {
    if (!metrics?.counters) return [];

    const apiRequests = metrics.counters.filter((c: any) =>
      c.name === 'api.requests'
    );
    const apiErrors = metrics.counters.filter((c: any) =>
      c.name === 'api.errors'
    );

    return apiRequests.map((request: any) => {
      const endpoint = request.tags.endpoint || request.tags.path || 'unknown';
      const method = request.tags.method || 'GET';
      const error = apiErrors.find((e: any) =>
        e.tags.endpoint === endpoint || e.tags.path === endpoint
      );

      const errorRate = error ? ((error.value / request.value) * 100) : 0;

      // Find corresponding timer for average response time
      const timer = metrics.timers?.find((t: any) =>
        t.name === 'api.response_time' &&
        (t.tags.endpoint === endpoint || t.tags.path === endpoint)
      );

      return {
        endpoint,
        method,
        requests: request.value,
        errorRate: errorRate.toFixed(1),
        avgResponseTime: timer?.averageTimeMs?.toFixed(1) || 'N/A'
      };
    }).slice(0, 8); // Limit to top 8 endpoints
  }
  let apiStats = $derived(calculateApiStats(metrics));
</script>

<div class="api-chart">
  <div class="chart-header">
    <h4>API Performance</h4>
  </div>

  {#if apiStats.length === 0}
    <div class="no-data">No API data available</div>
  {:else}
    <div class="api-list">
      {#each apiStats as stat}
        <div class="api-item">
          <div class="api-info">
            <span class={`method-badge method-${stat.method.toLowerCase()}`}>{stat.method}</span>
            <span class="endpoint">{stat.endpoint}</span>
          </div>
          <div class="api-metrics">
            <div class="metric">
              <span class="label">Requests:</span>
              <span class="value">{stat.requests}</span>
            </div>
            <div class="metric">
              <span class="label">Errors:</span>
              <span class="value error">{stat.errorRate}%</span>
            </div>
            <div class="metric">
              <span class="label">Avg Time:</span>
              <span class="value">{stat.avgResponseTime}ms</span>
            </div>
          </div>
          <div class="error-bar">
            <div class="bar-fill" style="width: {Math.max(1, parseFloat(stat.errorRate))}%"></div>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .api-chart {
    padding: 1rem;
  }

  .chart-header {
    margin-bottom: 1rem;
  }

  .chart-header h4 {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 600;
    color: #ffffff;
  }

  .no-data {
    text-align: center;
    padding: 2rem;
    color: #cccccc;
    font-style: italic;
  }

  .api-list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .api-item {
    background: #333333;
    border-radius: 6px;
    padding: 0.75rem;
    border: 1px solid #444444;
  }

  .api-info {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.5rem;
  }

  .method-badge {
    font-size: 0.75rem;
    font-weight: bold;
    padding: 0.2rem 0.5rem;
    border-radius: 4px;
    color: white;
    text-transform: uppercase;
  }

  .method-get { background: #28a745; }
  .method-post { background: #007bff; }
  .method-put { background: #fbbf24; color: #000; }
  .method-delete { background: #dc3545; }
  .method-patch { background: #6f42c1; }

  .endpoint {
    font-family: var(--font-sans);
    font-size: 0.9rem;
    color: #ffffff;
    flex: 1;
  }

  .api-metrics {
    display: flex;
    gap: 1rem;
    margin-bottom: 0.5rem;
  }

  .metric {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.2rem;
  }

  .label {
    font-size: 0.8rem;
    color: #cccccc;
  }

  .value {
    font-size: 0.9rem;
    font-weight: 600;
    color: #ffffff;
  }

  .value.error {
    color: #ef4444;
  }

  .error-bar {
    height: 6px;
    background: #444444;
    border-radius: 3px;
    overflow: hidden;
  }

  .bar-fill {
    height: 100%;
    background: linear-gradient(90deg, #fbbf24, #f97316);
    transition: width 0.3s ease;
  }
</style>
