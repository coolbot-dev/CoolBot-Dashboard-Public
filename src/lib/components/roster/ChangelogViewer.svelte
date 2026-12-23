<script lang="ts">
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import { getRosterChangelog } from '$lib/client/rosterRealtime';

  interface Props {
    rosterId: string;
    serverId?: string;
  }

  let { rosterId, serverId }: Props = $props();

  let loading = $state(true);
  let changelog = $state<any[]>([]);
  let error = $state('');
  let expanded = $state(false);

  async function fetchChangelog() {
    if (!rosterId || rosterId === '') {
      loading = false;
      return;
    }

    loading = true;
    error = '';

    try {
      changelog = await getRosterChangelog(rosterId, serverId);
    } catch (e) {
      console.error('Error fetching changelog:', e);
      error = 'Failed to load changelog';
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    if (rosterId && rosterId !== '') {
      fetchChangelog();
    }
  });

  function formatRelativeTime(timestamp: number): string {
    const now = Date.now();
    const diff = now - timestamp;
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days} day${days > 1 ? 's' : ''} ago`;
    if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    if (minutes > 0) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
    return 'Just now';
  }

  function getFieldLabel(field: string): string {
    const labels: Record<string, string> = {
      name: 'Name',
      description: 'Description',
      location: 'Location',
      startTime: 'Start Time',
      readyTimeOffset: 'Ready Time',
      roles: 'Roles',
      tags: 'Tags'
    };
    return labels[field] || field;
  }
</script>

<div class="changelog-container">
  <button class="changelog-header" onclick={() => expanded = !expanded}>
    <h3>Edit History</h3>
    <svg 
      width="20" 
      height="20" 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      stroke-width="2"
      class:rotated={expanded}
    >
      <polyline points="6 9 12 15 18 9"></polyline>
    </svg>
  </button>

  {#if expanded}
    <div class="changelog-content">
      {#if loading}
        <div class="loading-state">
          <LoadingSpinner size="small" />
          <p>Loading changelog...</p>
        </div>
      {:else if error}
        <div class="error-state">
          <p>{error}</p>
        </div>
      {:else if changelog.length === 0}
        <div class="empty-state">
          <p>No edit history available</p>
        </div>
      {:else}
        <div class="changelog-timeline">
          {#each changelog as entry}
            <div class="changelog-entry">
              <div class="entry-header">
                <div class="entry-avatar">
                  {#if entry.editor?.avatar_url}
                    <img src={entry.editor.avatar_url} alt="" />
                  {:else}
                    <div class="avatar-placeholder">
                      {entry.editor?.object_name?.[0]?.toUpperCase() || '?'}
                    </div>
                  {/if}
                </div>
                <div class="entry-meta">
                  <div class="entry-author">
                    {entry.editor?.object_name || entry.editor?.user_name || 'Unknown User'}
                  </div>
                  <div class="entry-time">{formatRelativeTime(entry.timestamp)}</div>
                </div>
              </div>
              <div class="entry-changes">
                {#each (entry.changes || entry.changedFields || []) as change}
                  {#if typeof change === 'string'}
                    <!-- Old format: just field names -->
                    <span class="change-badge">{getFieldLabel(change)}</span>
                  {:else}
                    <!-- New format: field with old/new values -->
                    <div class="change-item">
                      <div class="change-field-name">{getFieldLabel(change.fieldName)}</div>
                      <div class="change-values">
                        <div class="old-value">
                          <span class="value-label">From:</span>
                          <span class="value-text">{change.oldValue || '(empty)'}</span>
                        </div>
                        <div class="arrow">→</div>
                        <div class="new-value">
                          <span class="value-label">To:</span>
                          <span class="value-text">{change.newValue || '(empty)'}</span>
                        </div>
                      </div>
                    </div>
                  {/if}
                {/each}
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .changelog-container {
    background: #2a2a2a;
    border-radius: 8px;
    border: 1px solid #454545;
    overflow: hidden;
  }

  .changelog-header {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem;
    background: transparent;
    border: none;
    cursor: pointer;
    transition: background 0.2s;
  }

  .changelog-header:hover {
    background: rgba(255, 255, 255, 0.05);
  }

  .changelog-header h3 {
    color: #ffcc4d;
    font-size: 1rem;
    margin: 0;
  }

  .changelog-header svg {
    color: #ffcc4d;
    transition: transform 0.3s;
  }

  .changelog-header svg.rotated {
    transform: rotate(180deg);
  }

  .changelog-content {
    padding: 0 1rem 1rem 1rem;
    border-top: 1px solid #454545;
  }

  .loading-state,
  .error-state,
  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    padding: 2rem;
    color: #999;
    font-size: 0.9rem;
  }

  .changelog-timeline {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    padding: 1rem 0;
  }

  .changelog-entry {
    padding: 1rem;
    background: #1a1a1a;
    border-radius: 6px;
    border-left: 3px solid #ffcc4d;
  }

  .entry-header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.75rem;
  }

  .entry-avatar {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    overflow: hidden;
    flex-shrink: 0;
  }

  .entry-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .avatar-placeholder {
    width: 100%;
    height: 100%;
    background: #4caf50;
    color: white;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: bold;
    font-size: 0.9rem;
  }

  .entry-meta {
    flex: 1;
  }

  .entry-author {
    color: #f0f0f0;
    font-weight: 600;
    font-size: 0.9rem;
  }

  .entry-time {
    color: #999;
    font-size: 0.75rem;
  }

  .entry-changes {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .change-badge {
    background: #353535;
    color: #ffcc4d;
    padding: 0.25rem 0.6rem;
    border-radius: 4px;
    font-size: 0.75rem;
    font-weight: 500;
    border: 1px solid #454545;
  }

  .change-item {
    width: 100%;
    margin-top: 0.5rem;
    padding: 0.75rem;
    background: #0f0f0f;
    border-radius: 4px;
    border-left: 2px solid #ffcc4d;
  }

  .change-field-name {
    font-weight: 600;
    color: #ffcc4d;
    font-size: 0.85rem;
    margin-bottom: 0.5rem;
  }

  .change-values {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .old-value, .new-value {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .value-label {
    font-size: 0.7rem;
    color: #999;
    font-weight: 500;
    text-transform: uppercase;
  }

  .value-text {
    font-size: 0.8rem;
    color: #f0f0f0;
    padding: 0.4rem 0.6rem;
    background: #1a1a1a;
    border-radius: 3px;
    border: 1px solid #353535;
    word-break: break-word;
    overflow-wrap: break-word;
    max-height: 100px;
    overflow-y: auto;
    width: 100%;
  }

  .old-value .value-text {
    border-color: rgba(244, 67, 54, 0.3);
    background: rgba(244, 67, 54, 0.05);
  }

  .new-value .value-text {
    border-color: rgba(76, 175, 80, 0.3);
    background: rgba(76, 175, 80, 0.05);
  }

  .arrow {
    color: #ffcc4d;
    font-size: 1.2rem;
    font-weight: bold;
    flex-shrink: 0;
  }
</style>
