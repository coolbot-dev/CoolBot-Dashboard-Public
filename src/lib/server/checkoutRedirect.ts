function normalizeOrigin(origin: string | null): string | null {
  if (!origin) {
    return null;
  }

  try {
    return new URL(origin).origin;
  } catch {
    return null;
  }
}

export function resolveSafeRedirectUrl(
  value: string | null | undefined,
  requestOrigin: string | null,
  fallbackPath: string
): string | null {
  const normalizedOrigin = normalizeOrigin(requestOrigin);
  if (!normalizedOrigin) {
    return null;
  }

  if (!value) {
    return new URL(fallbackPath, normalizedOrigin).toString();
  }

  try {
    const target = new URL(value, normalizedOrigin);
    if (target.origin !== normalizedOrigin) {
      return null;
    }

    return target.toString();
  } catch {
    return null;
  }
}
