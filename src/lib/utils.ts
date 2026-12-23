import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format a number with K/M suffix for large values (e.g. 1.5K, 2.3M). */
export function formatNumber(num: number | null | undefined): string {
  if (num == null || Number.isNaN(num)) return '0';
  if (num >= 1000000) return (num / 1000000).toFixed(2) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(2) + 'K';
  return num.toString();
}

/** Format credits/cost to avoid floating point noise (e.g. 82.800000000001 → 82.8). */
export function formatCredits(num: number | null | undefined): string {
  if (num == null || Number.isNaN(num)) return '0';
  const r = Math.round(num * 1e4) / 1e4;
  return r % 1 === 0 ? r.toString() : r.toFixed(4).replace(/\.?0+$/, '');
}

/** For usage events: today → time only; older → full date and time. */
export function formatUsageDateTime(timestamp: number | null | undefined): string {
  if (timestamp == null) return '—';
  const d = new Date(timestamp);
  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  if (isToday) {
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  }
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    hour: 'numeric',
    minute: '2-digit'
  });
}
