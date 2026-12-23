import type { PageServerLoad } from './$types';
import type { CcuShipCatalogPayload } from '$lib/ccus/ccuTypes';

export const load: PageServerLoad = async ({ fetch }) => {
	const res = await fetch('/api/ccus/ship-catalog');
	if (!res.ok) {
		return {
			catalog: { ships: [], enforced: false } satisfies CcuShipCatalogPayload,
			catalogLoadError: 'Could not load ship catalog.'
		};
	}
	const raw = (await res.json()) as Partial<CcuShipCatalogPayload> | null;
	const catalog: CcuShipCatalogPayload = {
		ships: Array.isArray(raw?.ships) ? raw!.ships : [],
		enforced: Boolean(raw?.enforced)
	};
	return { catalog };
};
