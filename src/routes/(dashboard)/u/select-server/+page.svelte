<script lang="ts">
  import { page } from '$app/state';
  import { onMount } from 'svelte';

  let { data } = $props();

  let basePath = $derived((data && (data as any).basePath) ? (data as any).basePath : 'u')

  // Check for permission error parameters
  let permissionError = $state('');
  let errorServer = $state('');
  let errorPermission = $state('');

  onMount(() => {
    const url = new URL(window.location.href);
    const error = url.searchParams.get('error');
    const server = url.searchParams.get('server');
    const permission = url.searchParams.get('permission');

    if (error === 'permission_denied' && permission && server) {
      errorPermission = permission;
      errorServer = server;
      permissionError = `You don't have permission to access this feature. Required permission: ${permission}`;
    }
  });
</script>

<div class="select-server-page">
  <div class="welcome-content">
    <p class="welcome-subtitle">Select a server in the top left to get started</p>

    {#if permissionError}
      <div class="error-message">
        <p>{permissionError}</p>
        <p class="error-details">Server: {errorServer} | Permission: {errorPermission}</p>
      </div>
    {/if}

  </div>
</div>

<style>
  .select-server-page {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 70vh;
    width: 100%;
  }

  .welcome-content {
    text-align: center;
    max-width: 600px;
    margin: 0 auto;
  }

  .welcome-subtitle {
    color: #ccc;
    font-size: 1.2rem;
    margin-bottom: 1.5rem;
  }

  .error-message {
    background: rgba(255, 46, 0, 0.1);
    border: 1px solid rgba(255, 46, 0, 0.3);
    border-radius: 0.5rem;
    padding: 1rem 1.5rem;
    margin: 1.5rem 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
  }

  .error-message p {
    margin: 0;
    color: #ff6b6b;
    font-weight: 500;
  }

  .error-details {
    color: #ccc !important;
    font-size: 0.9rem !important;
    font-family: var(--font-sans);
  }

  @media (max-width: 768px) {
    .select-server-page {
      padding: 1rem;
    }
  }
</style>



