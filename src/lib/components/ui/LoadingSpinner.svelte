<script lang="ts">
  interface Props {
    size?: string;
    color?: string;
  }

  let { size = 'medium', color = '#007bff' }: Props = $props();
</script>

<div class="spinner-container">
  <div
    class="spinner"
    class:small={size === 'small'}
    class:large={size === 'large'}
    style="border-color: {color}; border-top-color: transparent;"
  ></div>
</div>

<style>
  .spinner-container {
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 2rem;
  }

  .spinner {
    width: 40px;
    height: 40px;
    border: 4px solid;
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  .spinner.small {
    width: 24px;
    height: 24px;
    border-width: 2px;
  }

  .spinner.large {
    width: 64px;
    height: 64px;
    border-width: 6px;
  }

  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
</style>





