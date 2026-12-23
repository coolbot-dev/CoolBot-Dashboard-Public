const DISCORD_AVATAR_HOSTS = new Set([
  'cdn.discordapp.com',
  'media.discordapp.net',
  'images-ext-1.discordapp.net',
  'images-ext-2.discordapp.net'
]);

const MIN_DISCORD_AVATAR_SIZE = 16;
const MAX_DISCORD_AVATAR_SIZE = 4096;
const DEFAULT_DISCORD_AVATAR_SIZE = 128;

function hasDiscordAvatarHost(hostname: string): boolean {
  if (DISCORD_AVATAR_HOSTS.has(hostname)) {
    return true;
  }

  return hostname.endsWith('.discordapp.net');
}

export function isDiscordAvatarUrl(input: string): boolean {
  try {
    const parsed = new URL(input);
    if (parsed.protocol !== 'https:') {
      return false;
    }

    if (!hasDiscordAvatarHost(parsed.hostname)) {
      return false;
    }

    return (
      parsed.pathname.includes('/avatars/') ||
      parsed.pathname.includes('/embed/avatars/') ||
      parsed.pathname.includes('/icons/')
    );
  } catch {
    return false;
  }
}

function normalizeDiscordAvatarSize(size: number): number {
  const bounded = Math.min(MAX_DISCORD_AVATAR_SIZE, Math.max(MIN_DISCORD_AVATAR_SIZE, Math.round(size)));

  let powerOfTwo = MIN_DISCORD_AVATAR_SIZE;
  while (powerOfTwo < bounded) {
    powerOfTwo *= 2;
  }

  return powerOfTwo;
}

export function toBrowserCachedAvatarUrl(input: string, preferredSize: number = DEFAULT_DISCORD_AVATAR_SIZE): string {
  if (!isDiscordAvatarUrl(input)) {
    return input;
  }

  try {
    const parsed = new URL(input);
    parsed.searchParams.set('size', String(normalizeDiscordAvatarSize(preferredSize)));

    const path = parsed.pathname.toLowerCase();
    const isAnimated = path.includes('/a_') || path.endsWith('.gif');
    if (!isAnimated) {
      parsed.searchParams.set('format', 'webp');
    }

    return parsed.toString();
  } catch {
    return input;
  }
}
