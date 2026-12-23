/** CoolBot `ModerationTrustScoringService#toTier` slugs: green, blue, yellow, orange, red. */
export function trustTierDotClass(tier: unknown): string {
  switch (String(tier ?? '').trim().toLowerCase()) {
    case 'green':
      return 'bg-emerald-500 ring-1 ring-black/10 dark:ring-white/15';
    case 'blue':
      return 'bg-sky-500 ring-1 ring-black/10 dark:ring-white/15';
    case 'yellow':
      return 'bg-amber-400 ring-1 ring-black/10 dark:ring-white/15';
    case 'orange':
      return 'bg-orange-500 ring-1 ring-black/10 dark:ring-white/15';
    case 'red':
      return 'bg-red-500 ring-1 ring-black/10 dark:ring-white/15';
    default:
      return 'bg-muted-foreground/40 ring-1 ring-border';
  }
}

export function trustTierAriaLabel(tier: unknown): string {
  const t = String(tier ?? '').trim().toLowerCase();
  if (!t) return 'Trust tier unknown';
  return `Trust tier ${t}`;
}
