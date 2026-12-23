<script lang="ts">
  interface Props {
    title: string;
    children?: import('svelte').Snippet;
  }

  let { title, children }: Props = $props();
</script>

<div class="metric-card">
  <div class="metric-header">
    <h3>{title}</h3>
  </div>
  <div class="metric-content">
    {@render children?.()}
  </div>
</div>

<style>
  .metric-card {
    background: #2a2a2a;
    border-radius: 8px;
    padding: 1.5rem;
    box-shadow: 0 2px 4px rgba(0,0,0,0.3);
    border: 1px solid #444444;
    transition: box-shadow 0.2s ease;
  }

  .metric-card:hover {
    box-shadow: 0 4px 8px rgba(0,0,0,0.4);
  }

  .metric-header {
    margin-bottom: 1rem;
  }

  .metric-header h3 {
    margin: 0;
    font-size: 1.2rem;
    font-weight: 600;
    color: #ffffff;
  }

  .metric-content {
    color: #cccccc;
  }
</style>
