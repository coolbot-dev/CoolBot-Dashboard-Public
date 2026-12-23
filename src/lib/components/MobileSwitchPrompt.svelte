<script lang="ts">
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';

  let showPrompt = $state(false);
  let dismissed = $state(false);

  type MobilePromptConfig = {
    mobileUrl: string | null;
    title: string;
    description: string;
  };

  function getMobilePromptConfig(pathname: string): MobilePromptConfig | null {
    if (pathname.includes('/u/roster/')) {
      const serverId = pathname.split('/u/roster/')[1]?.split('/')[0];
      if (!serverId) return null;

      if (pathname.includes('/archive/')) {
        const rosterId = pathname.split('/archive/')[1];
        return {
          mobileUrl: rosterId ? `/m/${serverId}/roster/archive/${rosterId}` : `/m/${serverId}/roster/archive`,
          title: 'Better Mobile Experience Available!',
          description: 'This roster page has a mobile-optimized version with faster touch controls and cleaner event navigation.'
        };
      }

      if (pathname.includes('/calendar')) {
        return {
          mobileUrl: `/m/${serverId}/roster/calendar`,
          title: 'Better Mobile Experience Available!',
          description: 'This roster page has a mobile-optimized version with faster touch controls and cleaner event navigation.'
        };
      }

      if (pathname.includes('/list')) {
        return {
          mobileUrl: `/m/${serverId}/roster/list`,
          title: 'Better Mobile Experience Available!',
          description: 'This roster page has a mobile-optimized version with faster touch controls and cleaner event navigation.'
        };
      }

      if (pathname.includes('/create')) {
        return {
          mobileUrl: `/m/${serverId}/roster/create`,
          title: 'Better Mobile Experience Available!',
          description: 'This roster page has a mobile-optimized version with faster touch controls and cleaner event navigation.'
        };
      }

      if (pathname.match(/\/u\/roster\/[^\/]+\/[^\/]+$/)) {
        const rosterId = pathname.split('/').pop();
        return {
          mobileUrl: rosterId ? `/m/${serverId}/roster/${rosterId}` : `/m/${serverId}/roster/list`,
          title: 'Better Mobile Experience Available!',
          description: 'This roster page has a mobile-optimized version with faster touch controls and cleaner event navigation.'
        };
      }

      return {
        mobileUrl: `/m/${serverId}/roster/list`,
        title: 'Better Mobile Experience Available!',
        description: 'This roster page has a mobile-optimized version with faster touch controls and cleaner event navigation.'
      };
    }

    return null;
  }

  // Check if we're on a desktop page that has a mobile equivalent
  const isMobileOptimizedPage = $derived.by(() => {
    return getMobilePromptConfig($page.url.pathname) !== null;
  });

  // Check if user is on mobile device
  const isMobileDevice = $derived.by(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth <= 768 || /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  });

  // Get mobile URL equivalent
  const mobileUrl = $derived.by(() => {
    return getMobilePromptConfig($page.url.pathname)?.mobileUrl ?? null;
  });

  const promptTitle = $derived.by(() => getMobilePromptConfig($page.url.pathname)?.title ?? 'Better Mobile Experience Available!');
  const promptDescription = $derived.by(() => getMobilePromptConfig($page.url.pathname)?.description ?? 'This page has a mobile-optimized version.');

  onMount(() => {
    // Check if user previously dismissed the prompt
    const dismissedKey = 'mobile-prompt-dismissed';
    const wasDismissed = localStorage.getItem(dismissedKey) === 'true';
    
    if (!wasDismissed && isMobileDevice && isMobileOptimizedPage && mobileUrl) {
      // Show prompt after a short delay
      setTimeout(() => {
        showPrompt = true;
      }, 1500);
    }
  });

  function switchToMobile() {
    if (mobileUrl) {
      goto(mobileUrl);
    }
  }

  function dismissPrompt() {
    showPrompt = false;
    dismissed = true;
    // Remember dismissal for this session
    localStorage.setItem('mobile-prompt-dismissed', 'true');
  }

  // Reset dismissal when navigating to different pages
  $effect(() => {
    if (!isMobileOptimizedPage) {
      localStorage.removeItem('mobile-prompt-dismissed');
    }
  });
</script>

{#if showPrompt && !dismissed && isMobileDevice && isMobileOptimizedPage && mobileUrl}
  <div
    class="mobile-prompt-overlay"
    role="button"
    tabindex="0"
    onclick={dismissPrompt}
    onkeydown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        dismissPrompt();
      }
    }}>
    <div
      class="mobile-prompt"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      onclick={(e) => e.stopPropagation()}
      onkeydown={(e) => {
        if (e.key === 'Escape') {
          dismissPrompt();
        }
      }}>
      <div class="prompt-header">
        <h3>{promptTitle}</h3>
        <button class="close-btn" onclick={dismissPrompt} aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
      
      <div class="prompt-content">
        <p>{promptDescription}</p>
      </div>
      
      <div class="prompt-actions">
        <button class="switch-btn" onclick={switchToMobile}>
          Switch to Mobile View
        </button>
        <button class="stay-btn" onclick={dismissPrompt}>
          Stay on Desktop
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .mobile-prompt-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.7);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 10000;
    padding: 1rem;
    animation: fadeIn 0.3s ease-out;
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  .mobile-prompt {
    background: #2a2a2a;
    border: 1px solid #444;
    border-radius: 16px;
    max-width: 400px;
    width: 100%;
    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
    animation: slideUp 0.3s ease-out;
    overflow: hidden;
  }

  @keyframes slideUp {
    from {
      transform: translateY(20px);
      opacity: 0;
    }
    to {
      transform: translateY(0);
      opacity: 1;
    }
  }

  .prompt-header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 1.5rem 1.5rem 1rem 1.5rem;
    position: relative;
  }

  .prompt-header h3 {
    flex: 1;
    margin: 0;
    color: #ffcc4d;
    font-size: 1.25rem;
    font-weight: 600;
  }

  .close-btn {
    position: absolute;
    top: 1rem;
    right: 1rem;
    background: none;
    border: none;
    color: #999;
    cursor: pointer;
    padding: 0.5rem;
    border-radius: 6px;
    transition: all 0.2s ease;
  }

  .close-btn:hover {
    color: #ecf0f1;
    background: #404040;
  }

  .prompt-content {
    padding: 0 1.5rem 1rem 1.5rem;
  }

  .prompt-content p {
    color: #ecf0f1;
    margin: 0 0 0.75rem 0;
    font-size: 0.95rem;
  }

  .prompt-actions {
    display: flex;
    gap: 0.75rem;
    padding: 1rem 1.5rem 1.5rem 1.5rem;
  }

  .switch-btn {
    flex: 1;
    background: #ffcc4d;
    color: #222;
    border: none;
    padding: 0.875rem 1.5rem;
    border-radius: 8px;
    font-weight: 600;
    font-size: 0.95rem;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .switch-btn:hover {
    background: #ffd700;
    transform: translateY(-1px);
  }

  .switch-btn:active {
    transform: translateY(0);
  }

  .stay-btn {
    background: transparent;
    color: #999;
    border: 1px solid #555;
    padding: 0.875rem 1.5rem;
    border-radius: 8px;
    font-weight: 500;
    font-size: 0.95rem;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .stay-btn:hover {
    color: #ecf0f1;
    border-color: #777;
    background: #404040;
  }

  /* Mobile adjustments */
  @media (max-width: 480px) {
    .mobile-prompt {
      margin: 1rem;
      max-width: none;
    }
    
    .prompt-actions {
      flex-direction: column;
    }
    
    .switch-btn,
    .stay-btn {
      width: 100%;
    }
  }
</style>
