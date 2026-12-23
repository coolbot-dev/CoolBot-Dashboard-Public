<script lang="ts">
  let { 
    label = "How to use",
    onclick
  }: {
    label?: string;
    onclick?: () => void;
  } = $props();
</script>

<button 
  class="guide-trigger-btn"
  {onclick}
  aria-label={label}
  data-guide="help-button"
>
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="10"></circle>
    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
    <path d="M12 17h.01"></path>
  </svg>
  <span>{label}</span>
</button>

<style>
  .guide-trigger-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 1rem;
    background: transparent;
    border: 1px solid #3f3f46;
    border-radius: 8px;
    color: #a1a1aa;
    font-size: 0.875rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }
  
  .guide-trigger-btn:hover {
    background: #27272a;
    border-color: #6366f1;
    color: #e4e4e7;
  }
  
  .guide-trigger-btn svg {
    flex-shrink: 0;
  }
</style>

