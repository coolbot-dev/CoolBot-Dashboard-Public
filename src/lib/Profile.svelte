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

<div class="profile-container">
  {#if url}
    <img class="profile-avatar" src={url} alt="Profile Avatar" />
  {:else if str2}
    <div class="profile-avatar-fallback">{getInitials(str2)}</div>
  {/if}
  <div class="profile-info">
    {#if str1}
      <div class="profile-str1">{str1}</div>
    {/if}
    {#if str2}
      <div class="profile-str2">{str2}</div>
    {/if}
  </div>
</div>

<style>
  .profile-container {
    display: flex;
    align-items: center;
    background: #666666;
    border: 0px solid #555;
    border-radius: 8px;
    color: #ffffff;
    padding: 10px 16px;
    font-family: inherit;
    gap: 16px;
    min-width: 0;
  }
  .profile-avatar, .profile-avatar-fallback {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: #353535;
    border: 0px solid #ffcc4d;
    box-shadow: 0 0 0 2px #353535;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .profile-avatar {
    object-fit: cover;
    display: block;
  }
  .profile-avatar-fallback {
    font-size: 1.1rem;
    font-weight: bold;
    color: #ffcc4d;
    text-transform: uppercase;
    letter-spacing: 1px;
    user-select: none;
  }
  .profile-info {
    flex: 1;
    min-width: 0;
  }
  .profile-str1 {
    color: #ffcc4d;
    font-size: 1rem;
    font-weight: 500;
    margin-bottom: 2px;
    font-family: inherit;
    word-break: break-word;
  }
  .profile-str2 {
    color: #ffffff;
    font-size: 1.1rem;
    font-weight: bold;
    font-family: inherit;
    word-break: break-word;
  }
</style>