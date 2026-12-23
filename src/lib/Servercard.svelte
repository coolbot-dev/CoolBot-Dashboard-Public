<script lang="ts">
  import Profile from "$lib/Profile.svelte"
  import ServerProfile from "$lib/Profile-large.svelte"
  import {onNavigate} from '$app/navigation'
  import type { SanitizedServer, UserPermissions } from '$lib/types.js';

  interface Props {
    server: SanitizedServer;
    link: string;
    rosterLink: string;
    timelineLink: string;
    activityLink: string;
    aiLink?: string;
    showButtons?: boolean;
    currentPage?: 'edit' | 'roster' | 'timeline' | 'timeline-detail' | 'activity' | 'ai' | null;
    permissions?: UserPermissions | null;
  }

  let {
    server,
    link,
    rosterLink,
    timelineLink,
    activityLink,
    aiLink = '',
    showButtons = true,
    currentPage = null,
    permissions = null
  }: Props = $props();

  
  function getInitials(name: string) {
    if (!name) return '';
    const words = name.trim().split(/\s+/);
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  onNavigate((navigation) => {
    if(!document.startViewTransition) return

    return new Promise(resolve => {
      document.startViewTransition(async () => {
        resolve()
        await navigation.complete
      })
    })
  })
  
</script>

{#if link && !showButtons}
  <a href={link} class="servercard-container servercard-clickable">
    {#if server.icon_url}
      <img class="servercard-avatar" src={server.icon_url} alt="Server Icon" />
    {:else}
      <div class="servercard-avatar-fallback">{getInitials(server.object_name)}</div>
    {/if}
    <div class="servercard-info">
      <div class="servercard-title">{server.object_name}</div>
      <div class="servercard-id">ID: {server.object_id}</div>
      <div class="servercard-meta">Members: {server.member_count} | Channels: {server.channel_count} | Roles: {server.role_count}</div>
    </div>
  </a>
{:else}
  <div class="servercard-container">
    {#if server.icon_url}
      <img class="servercard-avatar" src={server.icon_url} alt="Server Icon" />
    {:else}
      <div class="servercard-avatar-fallback">{getInitials(server.object_name)}</div>
    {/if}
    <div class="servercard-info">
      <div class="servercard-title">{server.object_name}</div>
      <div class="servercard-id">ID: {server.object_id}</div>
      <div class="servercard-meta">Members: {server.member_count} | Channels: {server.channel_count} | Roles: {server.role_count}</div>
    </div>
    {#if showButtons}
      <div class="servercard-actions">
        {#if link && (!permissions || permissions.manage)}
          {#if currentPage === 'edit'}
            <span class="btn current-page disabled">Edit Config</span>
          {:else}
            <a class="btn btn-primary" href={link}>Edit Config</a>
          {/if}
        {/if}
        {#if rosterLink && (!permissions || permissions.rosters)}
          {#if currentPage === 'roster'}
            <span class="btn current-page disabled">View Rosters</span>
          {:else}
            <a class="btn btn-primary" href={rosterLink}>View Rosters</a>
          {/if}
        {/if}
        {#if timelineLink && (!permissions || permissions.timelines)}
          {#if currentPage === 'timeline'}
            <span class="btn current-page disabled">View Timelines</span>
          {:else}
            <a class="btn btn-primary" href={timelineLink}>View Timelines</a>
          {/if}
        {/if}
        {#if activityLink && (!permissions || permissions.manage)}
          {#if currentPage === 'activity'}
            <span class="btn current-page disabled">View Activity</span>
          {:else}
            <a class="btn btn-primary" href={activityLink}>View Activity</a>
          {/if}
        {/if}
        {#if aiLink && (!permissions || permissions.ai)}
          {#if currentPage === 'ai'}
            <span class="btn current-page disabled">AI Management</span>
          {:else}
            <a class="btn btn-primary" href={aiLink}>AI Management</a>
          {/if}
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .servercard-container {
    background: #404040;
    border: 1px solid #555;
    border-radius: 8px;
    color: #f0f0f0;
    padding: 20px;
    display: flex;
    align-items: center;
    gap: 20px;
    box-shadow: none;
    font-family: inherit;
    transition: box-shadow 0.15s, border-color 0.15s;
  }
  .servercard-container:hover {
    box-shadow: 0 2px 12px 0 rgba(255, 204, 77, 0.10);
    border-color: #ffcc4d;
  }
  .servercard-clickable {
    text-decoration: none;
    cursor: pointer;
  }
  .servercard-clickable:hover {
    box-shadow: 0 2px 12px 0 rgba(255, 204, 77, 0.10);
    border-color: #ffcc4d;
  }
  .servercard-avatar, .servercard-avatar-fallback {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: #353535;
    border: 3px solid #ffcc4d;
    box-shadow: 0 0 0 2px #353535;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .servercard-avatar {
    object-fit: cover;
    display: block;
  }
  .servercard-avatar-fallback {
    font-size: 2rem;
    font-weight: bold;
    color: #ffcc4d;
    text-transform: uppercase;
    letter-spacing: 1px;
    user-select: none;
  }
  .servercard-info {
    flex: 1;
  }
  .servercard-title {
    color: #ffcc4d;
    font-size: 1.5rem;
    font-weight: bold;
    margin: 0 0 6px 0;
    font-family: inherit;
  }
  .servercard-id {
    color: #aaa;
    font-size: 0.95rem;
    margin-bottom: 4px;
    font-family: inherit;
  }
  .servercard-meta {
    color: #ccc;
    font-size: 1rem;
    margin-top: 2px;
    font-family: inherit;
  }
  .servercard-actions {
    display: flex;
    flex-direction: row;
    gap: 8px;
    min-width: 120px;
    flex-wrap: wrap;
  }
  
  @media (max-width: 768px) {
    .servercard-actions {
      flex-direction: column;
      min-width: 100px;
    }
  }

</style>
