/**
 * `roster_showcase` option — **config.features only** (same visibility as full guild config).
 * Do not infer showcase from guild context root; voting uses separate rules elsewhere.
 */
export function parseRosterShowcaseEnabledFromConfig(config: unknown): boolean {
  const cfg = config as { features?: unknown[] } | null | undefined;
  if (!cfg?.features || !Array.isArray(cfg.features)) {
    return false;
  }

  const rosterFeature = cfg.features.find(
    (f: { type?: string; name?: string }) =>
      (f?.type ?? f?.name ?? '') === 'ROSTER' || (f?.type ?? f?.name ?? '') === 'Roster'
  ) as { options?: Array<{ name?: string; id?: string; values?: unknown[] }> } | undefined;

  if (!rosterFeature?.options) {
    return false;
  }

  const showcaseOpt = rosterFeature.options.find(
    (o) => (o?.name ?? o?.id ?? '') === 'roster_showcase'
  );

  return showcaseOpt?.values?.[0] === true || showcaseOpt?.values?.[0] === 'true';
}
