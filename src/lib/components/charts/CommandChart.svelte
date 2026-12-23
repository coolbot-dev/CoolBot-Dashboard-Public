<script lang="ts">
  import type { MetricsData } from '$lib/types/metrics';

  interface Props {
    metrics: MetricsData | null;
  }

  let { metrics }: Props = $props();


  function calculateCommandStats(metrics: MetricsData | null) {
    if (!metrics?.counters) return [];

    const attempts = metrics.counters.filter((c: any) =>
      c.name === 'command.attempts'
    );
    const successes = metrics.counters.filter((c: any) =>
      c.name === 'command.success'
    );

    return attempts.map((attempt: any) => {
      const command = attempt.tags.command;
      const category = attempt.tags.category;
      const success = successes.find((s: any) =>
        s.tags.command === command && s.tags.category === category
      );

      const successRate = success ? ((success.value / attempt.value) * 100) : 0;

      // Find corresponding timer for average response time
      const timer = metrics.timers?.find((t: any) =>
        t.name === 'command.execution_time' &&
        t.tags.command === command &&
        t.tags.category === category &&
        t.tags.status === 'success'
      );

      return {
        command,
        category,
        attempts: attempt.value,
        successRate: successRate.toFixed(1),
        avgResponseTime: timer?.averageTimeMs?.toFixed(1) || 'N/A'
      };
    }).slice(0, 10); // Limit to top 10 commands
  }
  let commandStats = $derived(calculateCommandStats(metrics));
</script>

<div class="command-chart">
  <div class="chart-header">
    <h4>Command Performance</h4>
  </div>

  {#if commandStats.length === 0}
    <div class="no-data">No command data available</div>
  {:else}
    <div class="command-list">
      {#each commandStats as stat}
        <div class="command-item">
          <div class="command-info">
            <span class="command-name">{stat.command}</span>
            <span class="command-category">{stat.category}</span>
          </div>
          <div class="command-metrics">
            <div class="metric">
              <span class="label">Attempts:</span>
              <span class="value">{stat.attempts}</span>
            </div>
            <div class="metric">
              <span class="label">Success:</span>
              <span class="value success">{stat.successRate}%</span>
            </div>
            <div class="metric">
              <span class="label">Avg Time:</span>
              <span class="value">{stat.avgResponseTime}ms</span>
            </div>
          </div>
          <div class="success-bar">
            <div class="bar-fill" style="width: {stat.successRate}%"></div>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .command-chart {
    padding: 1rem;
  }

  .chart-header {
    margin-bottom: 1rem;
  }

  .chart-header h4 {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 600;
    color: #333;
  }

  .no-data {
    text-align: center;
    padding: 2rem;
    color: #666;
    font-style: italic;
  }

  .command-list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .command-item {
    background: #f8f9fa;
    border-radius: 6px;
    padding: 0.75rem;
    border: 1px solid #e9ecef;
  }

  .command-info {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.5rem;
  }

  .command-name {
    font-weight: 600;
    color: #ffffff;
  }

  .command-category {
    font-size: 0.85rem;
    color: #cccccc;
    background: #444444;
    padding: 0.2rem 0.5rem;
    border-radius: 12px;
  }

  .command-metrics {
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

  .value.success {
    color: #4ade80;
  }

  .success-bar {
    height: 6px;
    background: #444444;
    border-radius: 3px;
    overflow: hidden;
  }

  .bar-fill {
    height: 100%;
    background: linear-gradient(90deg, #4ade80, #22d3ee);
    transition: width 0.3s ease;
  }
</style>
