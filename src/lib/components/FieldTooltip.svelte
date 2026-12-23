<script lang="ts">
  import * as Popover from '$lib/components/ui/popover';
  
  let { content }: { content: string } = $props();
  
  let open = $state(false);
</script>

<Popover.Root bind:open>
  <Popover.Trigger asChild>
    {#snippet child({ props })}
      <button
        {...props}
        type="button"
        class="tooltip-trigger"
        aria-label="Toggle help"
        onclick={(e) => {
          e.stopPropagation();
          open = !open;
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
          <path d="M12 17h.01"></path>
        </svg>
      </button>
    {/snippet}
  </Popover.Trigger>
  <Popover.Content 
    class="tooltip-content"
    side="bottom"
    align="center"
    sideOffset={8}
  >
    {content}
  </Popover.Content>
</Popover.Root>

<style>
  .tooltip-trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: 1px solid #3f3f46;
    border-radius: 4px;
    color: #a1a1aa;
    cursor: pointer;
    padding: 0;
    width: 20px;
    height: 20px;
    margin-left: 0.5rem;
    transition: all 0.2s;
    flex-shrink: 0;
  }
  
  .tooltip-trigger:hover {
    background: #27272a;
    border-color: #ffcc4d;
    color: #ffcc4d;
  }
  
  .tooltip-trigger svg {
    display: block;
    width: 14px;
    height: 14px;
  }
  
  :global(.tooltip-content) {
    width: 300px;
    max-width: 90vw;
    color: #d1d5db;
    font-size: 0.875rem;
    line-height: 1.5;
    font-weight: normal;
    border-color: #ffcc4d !important;
  }
</style>
