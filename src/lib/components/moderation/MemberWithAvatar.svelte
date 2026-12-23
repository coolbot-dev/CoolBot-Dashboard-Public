<script lang="ts">
  import * as Avatar from '$lib/components/ui/avatar';
  import { cn } from '$lib/utils.js';

  type Props = {
    userId?: string | null;
    /** Resolved row from `memberMap[userId]` (pass so updates stay reactive). */
    member?: any | null;
    /** Stale Discord display name from the server when the member map row is missing. */
    fallbackDisplay?: string | null;
    /** When there is no user id and no `fallbackDisplay` (e.g. report with no target member). */
    whenEmpty?: string;
    size?: 'sm' | 'md';
    /** Optional image URL not from member map (e.g. message author snapshot). */
    imageUrlOverride?: string | null;
    /** Small secondary line (e.g. snowflake id). */
    subtitle?: string | null;
    class?: string;
  };

  let {
    userId = null,
    member = null,
    fallbackDisplay = null,
    whenEmpty = 'Unknown user',
    size = 'sm',
    imageUrlOverride = null,
    subtitle = null,
    class: className
  }: Props = $props();

  const hasUserId = $derived(Boolean(userId && String(userId).trim()));
  const fallbackTrimmed = $derived(fallbackDisplay?.trim() || '');

  /** Server nickname / display name only (no @handle in UI). */
  const label = $derived.by(() => {
    if (!hasUserId) {
      if (fallbackTrimmed) return fallbackTrimmed;
      return whenEmpty;
    }
    const m = member;
    if (!m) return fallbackTrimmed || whenEmpty;
    const displayName = m.displayName ?? m.object_name ?? m.global_name ?? m.objectName;
    const username = m.username ?? m.user_name ?? m.userName;
    const resolved = String(displayName || username || '').trim();
    if (resolved) return resolved;
    return fallbackTrimmed || whenEmpty;
  });

  const displayImageUrl = $derived.by(() => {
    const o = imageUrlOverride?.trim();
    if (o) return o;
    if (!hasUserId || !member) return null;
    const url =
      member.avatar_url ??
      member.avatarUrl ??
      member.effectiveAvatarUrl ??
      member.effective_avatar_url;
    return url ? String(url) : null;
  });

  const sizeClasses = $derived(size === 'md' ? 'h-9 w-9' : 'h-7 w-7');

  const initials = $derived.by(() => {
    const t = label.trim();
    if (!t || t === whenEmpty) return '?';
    const m = t.match(/[\p{L}\p{N}]/gu);
    if (!m?.length) return t.slice(0, 2).toUpperCase();
    return (m[0] + (m[1] ?? m[0])).toUpperCase();
  });
</script>

<div class={cn('flex min-w-0 items-start gap-2', className)}>
  {#if hasUserId}
    <Avatar.Root class={cn('shrink-0 rounded-full', sizeClasses)}>
      {#if displayImageUrl}
        <Avatar.Image src={displayImageUrl} alt="" class="object-cover" />
      {/if}
      <Avatar.Fallback class="bg-muted text-[10px] font-medium text-muted-foreground">{initials}</Avatar.Fallback>
    </Avatar.Root>
  {:else}
    <div
      class={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground',
        size === 'md' ? 'text-xs' : 'text-[10px]',
        sizeClasses
      )}
      aria-hidden="true"
    >
      —
    </div>
  {/if}
  <div class="min-w-0 flex-1">
    <div class="truncate text-sm leading-tight">{label}</div>
    {#if subtitle}
      <div class="truncate font-mono text-[11px] text-muted-foreground">{subtitle}</div>
    {/if}
  </div>
</div>
