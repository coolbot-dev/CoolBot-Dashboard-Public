/** Mirrors CoolBot `LifecycleStageSchema` / `GuildLifecycleMember.LifecycleStage` when API omits schema. */

export type StageSchemaEntry = {
	id: string;
	defaultLabel: string;
	category: string;
	requiredInGraph: boolean;
	allowDelete: boolean;
	allowSlugRename: boolean;
	activityMonitorSink: boolean;
	/** When true, this stock stage can be disabled/hidden from the graph (server-driven). */
	disablable?: boolean;
};

export const FALLBACK_STAGE_SCHEMA: StageSchemaEntry[] = [
	{
		id: 'new',
		defaultLabel: 'New',
		category: 'onboarding',
		requiredInGraph: true,
		allowDelete: false,
		allowSlugRename: false,
		activityMonitorSink: false,
		disablable: true
	},
	{
		id: 'pending_review',
		defaultLabel: 'Pending review',
		category: 'onboarding',
		requiredInGraph: true,
		allowDelete: false,
		allowSlugRename: false,
		activityMonitorSink: false,
		disablable: true
	},
	{
		id: 'probation',
		defaultLabel: 'Probation',
		category: 'active',
		requiredInGraph: true,
		allowDelete: false,
		allowSlugRename: false,
		activityMonitorSink: false
	},
	{
		id: 'member',
		defaultLabel: 'Member',
		category: 'active',
		requiredInGraph: true,
		allowDelete: false,
		allowSlugRename: false,
		activityMonitorSink: false
	},
	{
		id: 'inactive',
		defaultLabel: 'Inactive',
		category: 'inactive',
		requiredInGraph: true,
		allowDelete: false,
		allowSlugRename: false,
		activityMonitorSink: true
	},
	{
		id: 'rejected',
		defaultLabel: 'Rejected',
		category: 'terminal',
		requiredInGraph: true,
		allowDelete: false,
		allowSlugRename: false,
		activityMonitorSink: false,
		disablable: true
	},
	{
		id: 'alumni',
		defaultLabel: 'Alumni',
		category: 'terminal',
		requiredInGraph: true,
		allowDelete: false,
		allowSlugRename: false,
		activityMonitorSink: false
	}
];

export type StageGraphRow = {
	id: string;
	label: string;
	allowedNextStageIds: string[];
	positionX?: number | null;
	positionY?: number | null;
};

export function defaultStageGraphRows(): StageGraphRow[] {
	const base: Omit<StageGraphRow, 'positionX' | 'positionY'>[] = [
		{ id: 'new', label: 'New', allowedNextStageIds: ['pending_review'] },
		{ id: 'pending_review', label: 'Pending review', allowedNextStageIds: ['probation', 'rejected'] },
		{ id: 'probation', label: 'Probation', allowedNextStageIds: ['member', 'inactive'] },
		{ id: 'member', label: 'Member', allowedNextStageIds: ['inactive'] },
		{ id: 'inactive', label: 'Inactive', allowedNextStageIds: ['probation', 'member'] },
		{ id: 'rejected', label: 'Rejected', allowedNextStageIds: [] }
	];
	return base.map((d, i) => ({
		...d,
		positionX: 80 + (i % 3) * 220,
		positionY: 80 + Math.floor(i / 3) * 120
	}));
}

function isStageSchemaEntry(x: unknown): x is StageSchemaEntry {
	if (!x || typeof x !== 'object') return false;
	const o = x as Record<string, unknown>;
	return (
		typeof o.id === 'string' &&
		typeof o.defaultLabel === 'string' &&
		typeof o.category === 'string' &&
		typeof o.requiredInGraph === 'boolean' &&
		typeof o.allowDelete === 'boolean' &&
		typeof o.allowSlugRename === 'boolean' &&
		typeof o.activityMonitorSink === 'boolean' &&
		(o.disablable === undefined || typeof o.disablable === 'boolean')
	);
}

export function normalizeStageSchema(raw: unknown): StageSchemaEntry[] {
	if (!Array.isArray(raw) || raw.length === 0) return FALLBACK_STAGE_SCHEMA;
	const parsed = raw.filter(isStageSchemaEntry);
	return parsed.length > 0 ? parsed : FALLBACK_STAGE_SCHEMA;
}

export function schemaEntryFor(schema: StageSchemaEntry[], stageId: string): StageSchemaEntry | undefined {
	const id = stageId.trim().toLowerCase();
	return schema.find((s) => s.id === id);
}

export function isSystemStageId(schema: StageSchemaEntry[], stageId: string): boolean {
	return schemaEntryFor(schema, stageId) != null;
}

const CATEGORY_LABELS: Record<string, string> = {
	onboarding: 'Onboarding',
	active: 'Active',
	inactive: 'Inactive & restore',
	terminal: 'Terminal',
	custom: 'Custom stages'
};

export function categoryTitle(category: string): string {
	return CATEGORY_LABELS[category] ?? category;
}

export type StageDefLike = { id: string; label: string };

export function stageOptionsFromSchema(schema: StageSchemaEntry[]): { value: string; label: string }[] {
	return schema.map((s) => ({ value: s.id, label: s.defaultLabel }));
}

/** System stages plus any custom ids from the current graph (for track target dropdowns). */
export function stageSelectOptions(
	schema: StageSchemaEntry[],
	extraStageIds: string[]
): { value: string; label: string }[] {
	const out = stageOptionsFromSchema(schema);
	const known = new Set(out.map((o) => o.value));
	for (const raw of extraStageIds) {
		const id = String(raw ?? '')
			.trim()
			.toLowerCase();
		if (!id || known.has(id)) continue;
		out.push({ value: id, label: id });
		known.add(id);
	}
	return out;
}

export function groupStagesForSidebar(
	schema: StageSchemaEntry[],
	definitions: StageDefLike[],
	search: string
): { title: string; category: string; stages: StageDefLike[] }[] {
	const q = search.trim().toLowerCase();
	const match = (d: StageDefLike) =>
		!q || d.id.toLowerCase().includes(q) || d.label.toLowerCase().includes(q);

	const systemIds = new Set(schema.map((s) => s.id));
	const systemDefs = definitions.filter((d) => systemIds.has(d.id.trim().toLowerCase()));
	const customDefs = definitions.filter((d) => !systemIds.has(d.id.trim().toLowerCase()));

	const categoryOrder = ['onboarding', 'active', 'inactive', 'terminal'];
	const groups: { title: string; category: string; stages: StageDefLike[] }[] = [];

	for (const cat of categoryOrder) {
		const stages = systemDefs.filter((d) => schemaEntryFor(schema, d.id)?.category === cat).filter(match);
		if (stages.length > 0) {
			groups.push({ category: cat, title: categoryTitle(cat), stages });
		}
	}

	const customMatched = customDefs.filter(match);
	if (customMatched.length > 0) {
		groups.push({
			category: 'custom',
			title: CATEGORY_LABELS.custom,
			stages: customMatched
		});
	}

	return groups;
}
