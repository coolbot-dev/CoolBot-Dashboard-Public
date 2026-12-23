import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BlockDefinition } from '$lib/types/blockDefinition';
import {
	blockMatchesFilters,
	clearBlockCache,
	countHiddenAdvancedBlocks,
	fetchBlockDefinitions,
	getPaletteBlockState
} from './blockService';

function createBlock(overrides: Partial<BlockDefinition> = {}): BlockDefinition {
	return {
		id: 'send_message',
		name: 'send_message',
		label: 'Send Message',
		category: 'Discord',
		description: 'Test block',
		color: '#3B82F6',
		inputs: [],
		outputs: [],
		...overrides
	};
}

describe('blockService workflow filters', () => {
	beforeEach(() => {
		clearBlockCache();
		vi.restoreAllMocks();
	});

	it('always hides internal trigger blocks from the palette', () => {
		expect(blockMatchesFilters(createBlock({ id: 'button_start' }))).toBe(false);
		expect(blockMatchesFilters(createBlock({ id: 'modal_start' }))).toBe(false);
		expect(blockMatchesFilters(createBlock({ id: 'select_start' }))).toBe(false);
	});

	it('hides advanced blocks until advanced mode is enabled', () => {
		const advancedBlock = createBlock({ id: 'api_request', advanced: true, audience: 'advanced' });

		expect(blockMatchesFilters(advancedBlock, { showAdvanced: false })).toBe(false);
		expect(blockMatchesFilters(advancedBlock, { showAdvanced: true })).toBe(true);
	});

	it('hides legacy member and message blocks in basic mode', () => {
		const legacyMemberBlock = createBlock({ id: 'add_role', label: 'Add Role' });
		const legacyMessageBlock = createBlock({ id: 'send_reply', label: 'Send Reply' });

		expect(blockMatchesFilters(legacyMemberBlock, { showAdvanced: false })).toBe(false);
		expect(blockMatchesFilters(legacyMessageBlock, { showAdvanced: false })).toBe(false);
		expect(blockMatchesFilters(legacyMemberBlock, { showAdvanced: true })).toBe(true);
		expect(blockMatchesFilters(legacyMessageBlock, { showAdvanced: true })).toBe(true);
	});

	it('filters feature-gated blocks against enabled server features', () => {
		const gatedBlock = createBlock({ id: 'ticket_service', featureDependencies: ['TICKETS'] });

		expect(blockMatchesFilters(gatedBlock, { enabledFeatures: ['ROSTER'] })).toBe(false);
		expect(blockMatchesFilters(gatedBlock, { enabledFeatures: ['tickets'] })).toBe(true);
	});

	it('treats service blocks marked advanced as hidden in basic mode', () => {
		const serviceBlock = createBlock({ id: 'ticket_service', audience: 'advanced', advanced: true });

		expect(blockMatchesFilters(serviceBlock, { showAdvanced: false })).toBe(false);
		expect(blockMatchesFilters(serviceBlock, { showAdvanced: true })).toBe(true);
	});

	it('counts how many advanced blocks are hidden in basic mode', async () => {
		const fetchMock = vi.fn(async () => ({
			ok: true,
			json: async () => [
				createBlock({ id: 'send_message' }),
				createBlock({ id: 'api_request', advanced: true, audience: 'advanced' }),
				createBlock({ id: 'reply_modal', audience: 'advanced' }),
				createBlock({ id: 'add_role' })
			]
		}));
		vi.stubGlobal('fetch', fetchMock);

		await fetchBlockDefinitions();

		expect(await countHiddenAdvancedBlocks()).toBe(2);
	});

	it('keeps update_message scoped to interaction workflows', () => {
		const updateMessageBlock = createBlock({ id: 'update_message' });

		expect(blockMatchesFilters(updateMessageBlock, { workflowType: 'SLASH_COMMAND' })).toBe(false);
		expect(blockMatchesFilters(updateMessageBlock, { workflowType: 'BUTTON_HANDLER', showAdvanced: true })).toBe(true);
	});

	it('disables legacy blocks in all mode with a replacement hint', () => {
		const state = getPaletteBlockState(createBlock({ id: 'send_reply', label: 'Send Current Message' }), {
			showAdvanced: true,
			context: 'workflow'
		});

		expect(state.hidden).toBe(false);
		expect(state.disabled).toBe(true);
		expect(state.legacy).toBe(true);
		expect(state.disabledReason).toContain('Prefer Send Message');
	});

	it('disables all start blocks after one already exists', () => {
		const state = getPaletteBlockState(createBlock({ id: 'command_start', label: 'Slash Command' }), {
			workflowType: 'SLASH_COMMAND',
			showAdvanced: false,
			context: 'workflow',
			nodes: [{ type: 'scheduled_start' }]
		});

		expect(state.hidden).toBe(false);
		expect(state.disabled).toBe(true);
		expect(state.disabledReason).toContain('Only one start block is allowed');
		expect(state.disabledReason).toContain('Scheduled');
	});

	it('disables non-matching start blocks for the workflow type', () => {
		const state = getPaletteBlockState(createBlock({ id: 'scheduled_start', label: 'Scheduled' }), {
			workflowType: 'SLASH_COMMAND',
			showAdvanced: false,
			context: 'workflow',
			nodes: []
		});

		expect(state.hidden).toBe(false);
		expect(state.disabled).toBe(true);
		expect(state.disabledReason).toContain('Slash Command');
	});

	it('disables start blocks inside subgraphs', () => {
		const state = getPaletteBlockState(createBlock({ id: 'command_start', label: 'Slash Command' }), {
			showAdvanced: false,
			context: 'subgraph'
		});

		expect(state.hidden).toBe(false);
		expect(state.disabled).toBe(true);
		expect(state.disabledReason).toBe('Subgraphs inherit the parent trigger.');
	});
});
