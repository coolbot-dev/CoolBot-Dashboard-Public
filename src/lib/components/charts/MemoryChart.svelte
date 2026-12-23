<script lang="ts">
  import type { SystemInfo } from '$lib/types/metrics';

  interface Props {
    memory: SystemInfo['memory'] | undefined;
  }

  let { memory }: Props = $props();

  const heapUsedPercent = $derived(memory?.heap_usage_percent || 0);
  const maxUsedPercent = $derived(memory?.max_heap_usage_percent || 0);
</script>

<div class="memory-chart">
  <div class="chart-container">
    <div class="bar heap-bar" style="width: {heapUsedPercent}%">
      <span class="label">Heap: {heapUsedPercent.toFixed(1)}%</span>
    </div>
    <div class="bar max-bar" style="width: {maxUsedPercent}%">
      <span class="label">Max: {maxUsedPercent.toFixed(1)}%</span>
    </div>
  </div>
  <div class="chart-legend">
    <div class="legend-item">
      <div class="color-box heap-color"></div>
      <span>Heap Usage ({memory?.heap_used_mb?.toFixed(1) || 0}MB / {memory?.heap_allocated_mb?.toFixed(1) || 0}MB)</span>
    </div>
    <div class="legend-item">
      <div class="color-box max-color"></div>
      <span>Max Heap Usage ({memory?.heap_used_mb?.toFixed(1) || 0}MB / {memory?.heap_max_mb?.toFixed(1) || 0}MB)</span>
    </div>
  </div>
</div>

<style>
  .memory-chart {
    padding: 1rem;
  }

  .chart-container {
    position: relative;
    height: 40px;
    background: #444444;
    border-radius: 4px;
    margin-bottom: 1rem;
    overflow: hidden;
  }

  .bar {
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    position: absolute;
    top: 0;
    left: 0;
    transition: width 0.3s ease;
  }

  .heap-bar {
    background: linear-gradient(90deg, #4caf50, #66bb6a);
    color: white;
    font-size: 12px;
    font-weight: bold;
    z-index: 2;
  }

  .max-bar {
    background: linear-gradient(90deg, #ff9800, #ffb74d);
    color: white;
    font-size: 12px;
    font-weight: bold;
    z-index: 1;
  }

  .label {
    white-space: nowrap;
    text-shadow: 1px 1px 2px rgba(0,0,0,0.3);
  }

  .chart-legend {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .legend-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 14px;
    color: #cccccc;
  }

  .legend-item span {
    color: #cccccc;
  }

  .color-box {
    width: 16px;
    height: 16px;
    border-radius: 2px;
  }

  .heap-color {
    background: linear-gradient(90deg, #4caf50, #66bb6a);
  }

  .max-color {
    background: linear-gradient(90deg, #ff9800, #ffb74d);
  }
</style>
