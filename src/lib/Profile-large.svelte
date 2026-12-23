<script lang="ts">
  interface Props {
    url: any;
    str1?: string;
    str2?: string;
  }

  let { url, str1 = '', str2 = '' }: Props = $props();
  function getInitials(name) {
    if (!name) return '';
    const words = name.trim().split(/\s+/);
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }
</script>

<div class="profile-large-container">
  {#if url}
    <img class="profile-large-avatar" src={url} alt="Profile Avatar" />
  {:else if str2}
    <div class="profile-large-avatar-fallback">{getInitials(str2)}</div>
  {/if}
  <div class="profile-large-info">
    {#if str1}
      <div class="profile-large-str1">{str1}</div>
    {/if}
    {#if str2}
      <div class="profile-large-str2">{str2}</div>
    {/if}
  </div>
</div>

<style>
  .profile-large-container {
    display: flex;
    align-items: center;
    background: #404040;
    border: 1px solid #555;
    border-radius: 8px;
    color: #f0f0f0;
    padding: 18px 28px;
    font-family: inherit;
    gap: 24px;
    min-width: 0;
  }
  .profile-large-avatar, .profile-large-avatar-fallback {
    width: 80px;
    height: 80px;
    border-radius: 50%;
    background: #353535;
    border: 3px solid #ffcc4d;
    box-shadow: 0 0 0 2px #353535;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .profile-large-avatar {
    object-fit: cover;
    display: block;
  }
  .profile-large-avatar-fallback {
    font-size: 2.2rem;
    font-weight: bold;
    color: #ffcc4d;
    text-transform: uppercase;
    letter-spacing: 1px;
    user-select: none;
  }
  .profile-large-info {
    flex: 1;
    min-width: 0;
  }
  .profile-large-str1 {
    color: #ffcc4d;
    font-size: 1.2rem;
    font-weight: 500;
    margin-bottom: 4px;
    font-family: inherit;
    word-break: break-word;
  }
  .profile-large-str2 {
    color: #f0f0f0;
    font-size: 1.4rem;
    font-weight: bold;
    font-family: inherit;
    word-break: break-word;
  }
</style>