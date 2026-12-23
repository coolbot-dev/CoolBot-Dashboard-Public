import type { BlockDefinition } from '$lib/types/blockDefinition';
import type { WorkflowNode } from '$lib/types/workflow';

let blocksCache: BlockDefinition[] | null = null;
let fetchPromise: Promise<BlockDefinition[]> | null = null;

export interface BlockFilterOptions {
	workflowType?: string;
	showAdvanced?: boolean;
	enabledFeatures?: string[];
}

export interface PaletteBlockStateOptions extends BlockFilterOptions {
	context?: 'workflow' | 'subgraph';
	nodes?: Array<Pick<WorkflowNode, 'type' | 'blockType'>>;
}

export interface PaletteBlockState {
	block: BlockDefinition;
	hidden: boolean;
	disabled: boolean;
	disabledReason?: string;
	legacy: boolean;
}

const hiddenBlockIds = new Set(['button_start', 'modal_start', 'select_start']);
const startBlockIds = new Set([
	'command_start',
	'button_start',
	'modal_start',
	'select_start',
	'scheduled_start',
	'message_content_start',
	'guild_join_start',
	'roster_event_start'
]);
const legacyAdvancedBlockIds = new Set([
	'api_request',
	'json_parse',
	'function',
	'update_message',
	'reply_modal',
	'add_reaction',
	'try',
	'catch',
	'while'
]);
const legacyReplacementBlockIds = new Set([
	'add_role',
	'remove_role',
	'kick_member',
	'ban_member',
	'timeout_member',
	'send_reply',
	'send_message',
	'send_dm'
]);
const legacyReplacementLabels: Record<string, string> = {
	add_role: 'Member Action',
	remove_role: 'Member Action',
	kick_member: 'Member Action',
	ban_member: 'Member Action',
	timeout_member: 'Member Action',
	send_reply: 'Send Message',
	send_message: 'Send Message',
	send_dm: 'Send Message'
};
const startBlockLabels: Record<string, string> = {
	command_start: 'Slash Command',
	button_start: 'Button Handler',
	modal_start: 'Modal Handler',
	select_start: 'Select Handler',
	scheduled_start: 'Scheduled',
	message_content_start: 'Message Trigger',
	guild_join_start: 'Member Join',
	roster_event_start: 'Roster Event'
};
const expectedStartBlockByWorkflowType: Record<string, string> = {
	SLASH_COMMAND: 'command_start',
	BUTTON_HANDLER: 'button_start',
	MODAL_HANDLER: 'modal_start',
	SELECT_HANDLER: 'select_start',
	SCHEDULED: 'scheduled_start',
	MESSAGE_CONTENT: 'message_content_start',
	GUILD_MEMBER_JOIN: 'guild_join_start',
	ROSTER_EVENT: 'roster_event_start'
};

/**
 * Fetches block definitions from the backend API.
 * Results are cached for the duration of the session.
 */
export async function fetchBlockDefinitions(): Promise<BlockDefinition[]> {
	if (blocksCache) {
		return blocksCache;
	}

	if (fetchPromise) {
		return fetchPromise ?? [];
	}

	fetchPromise = (async (): Promise<BlockDefinition[]> => {
		try {
			const response = await fetch(`/api/workflows?path=/workflows/blocks/types`, {
				credentials: 'include'
			});

			if (!response.ok) {
				throw new Error(`Failed to fetch block definitions: ${response.statusText}`);
			}

			const data = await response.json();
			if (Array.isArray(data)) {
				blocksCache = data;
				return data;
			}

			if (data.success && Array.isArray(data.data)) {
				blocksCache = data.data;
				return data.data;
			}

			throw new Error(`Invalid response format from block types API: ${JSON.stringify(data)}`);
		} catch (error) {
			console.error('Error fetching block definitions:', error);
			blocksCache = [];
			return [];
		} finally {
			fetchPromise = null;
		}
	})();

	return fetchPromise;
}

export async function getBlockDefinition(blockId: string): Promise<BlockDefinition | undefined> {
	if (!blockId || blockId.trim() === '') {
		console.warn('[blockService] Empty blockId provided');
		return undefined;
	}

	const blocks = await fetchBlockDefinitions();
	const found = blocks.find((b) => b.id === blockId);
	if (!found) {
		console.warn(`[blockService] Block not found: "${blockId}". Available:`, blocks.map((b) => b.id));
	}
	return found;
}

function isAdvancedBlock(block: BlockDefinition): boolean {
	return block.audience === 'advanced' || !!block.advanced || legacyAdvancedBlockIds.has(block.id);
}

function isLegacyReplacementBlock(blockId: string): boolean {
	return legacyReplacementBlockIds.has(blockId);
}

function isStartBlock(blockId: string): boolean {
	return startBlockIds.has(blockId);
}

function getExpectedStartBlockId(workflowType?: string): string | undefined {
	return workflowType ? expectedStartBlockByWorkflowType[workflowType] : undefined;
}

function getStartBlockLabel(blockId?: string): string {
	return startBlockLabels[blockId ?? ''] ?? blockId ?? 'this start block';
}

function getExistingStartBlockId(nodes: PaletteBlockStateOptions['nodes'] = []): string | undefined {
	for (const node of nodes ?? []) {
		const blockId = String(node?.blockType || node?.type || '');
		if (isStartBlock(blockId)) {
			return blockId;
		}
	}
	return undefined;
}

export function blockMatchesFilters(block: BlockDefinition, options: BlockFilterOptions = {}): boolean {
	if (hiddenBlockIds.has(block.id)) {
		return false;
	}

	if (!options.showAdvanced && isAdvancedBlock(block)) {
		return false;
	}

	if (!options.showAdvanced && isLegacyReplacementBlock(block.id)) {
		return false;
	}

	if (options.workflowType !== 'BUTTON_HANDLER' && options.workflowType !== 'SELECT_HANDLER' && block.id === 'update_message') {
		return false;
	}

	const enabledFeatures = new Set((options.enabledFeatures ?? []).map((feature) => feature.toUpperCase()));
	if ((block.featureDependencies ?? []).length > 0 && enabledFeatures.size > 0) {
		const hasFeature = block.featureDependencies!.some((feature) => enabledFeatures.has(String(feature).toUpperCase()));
		if (!hasFeature) {
			return false;
		}
	}

	return true;
}

export function getPaletteBlockState(block: BlockDefinition, options: PaletteBlockStateOptions = {}): PaletteBlockState {
	if (!blockMatchesFilters(block, options)) {
		return {
			block,
			hidden: true,
			disabled: false,
			legacy: false
		};
	}

	const legacy = !!options.showAdvanced && isLegacyReplacementBlock(block.id);
	if (options.context === 'subgraph' && isStartBlock(block.id)) {
		return {
			block,
			hidden: false,
			disabled: true,
			disabledReason: 'Subgraphs inherit the parent trigger.',
			legacy
		};
	}

	if (isStartBlock(block.id)) {
		const existingStart = getExistingStartBlockId(options.nodes);
		if (existingStart) {
			return {
				block,
				hidden: false,
				disabled: true,
				disabledReason: `Only one start block is allowed. This workflow already has ${getStartBlockLabel(existingStart)}.`,
				legacy
			};
		}

		const expectedStart = getExpectedStartBlockId(options.workflowType);
		if (expectedStart && block.id !== expectedStart) {
			return {
				block,
				hidden: false,
				disabled: true,
				disabledReason: `This workflow type uses ${getStartBlockLabel(expectedStart)} as its start block.`,
				legacy
			};
		}
	}

	if (legacy) {
		const replacement = legacyReplacementLabels[block.id] ?? 'the grouped replacement';
		return {
			block,
			hidden: false,
			disabled: true,
			disabledReason: `Legacy block. Prefer ${replacement}.`,
			legacy: true
		};
	}

	return {
		block,
		hidden: false,
		disabled: false,
		legacy: false
	};
}

/**
 * Gets block definitions grouped by category.
 */
export async function getBlocksByCategory(
	workflowTypeOrOptions?: string | BlockFilterOptions,
	legacyShowAdvanced = false,
	legacyEnabledFeatures: string[] = []
): Promise<Record<string, BlockDefinition[]>> {
	const options: BlockFilterOptions =
		typeof workflowTypeOrOptions === 'string'
			? {
				workflowType: workflowTypeOrOptions,
				showAdvanced: legacyShowAdvanced,
				enabledFeatures: legacyEnabledFeatures
			}
			: workflowTypeOrOptions ?? {};

	const blocks = await fetchBlockDefinitions();
	const categories: Record<string, BlockDefinition[]> = {};
	const visibleBlocks = blocks.filter((block) => blockMatchesFilters(block, options));

	for (const block of visibleBlocks) {
		if (!categories[block.category]) {
			categories[block.category] = [];
		}
		categories[block.category].push(block);
	}

	for (const category of Object.keys(categories)) {
		categories[category] = categories[category].sort((a, b) => a.label.localeCompare(b.label));
	}

	return categories;
}

export async function countHiddenAdvancedBlocks(options: Omit<BlockFilterOptions, 'showAdvanced'> = {}) {
	const blocks = await fetchBlockDefinitions();
	return blocks.filter((block) => !isLegacyReplacementBlock(block.id) && !blockMatchesFilters(block, { ...options, showAdvanced: false }) && blockMatchesFilters(block, { ...options, showAdvanced: true })).length;
}

export function clearBlockCache() {
	blocksCache = null;
	fetchPromise = null;
}