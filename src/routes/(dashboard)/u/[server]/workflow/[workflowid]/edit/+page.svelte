<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import type { Workflow, WorkflowExecutionTrace, WorkflowTracePreview } from '$lib/types/workflow';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Badge } from '$lib/components/ui/badge';
	import { Switch } from '$lib/components/ui/switch';
	import { Textarea } from '$lib/components/ui/textarea';
	import * as Tabs from '$lib/components/ui/tabs';
	import RoleMultiSelect from '$lib/components/ui/RoleMultiSelect.svelte';
	import * as Dialog from '$lib/components/ui/dialog';
	import { X, AlertTriangle, Clock, Check, AlertCircle, Loader2, Play, FileText, BookOpen, Shield, Eye, PencilLine } from 'lucide-svelte';
	import type { PageData } from './$types';
	import { toast } from '$lib/toast/toast.svelte';
	import { Page, PageState } from '$lib/components/page';
	import WorkflowResourcePicker from '$lib/workflow/components/WorkflowResourcePicker.svelte';
	import {
		type WorkflowResourceBundle,
		getResourceOptions,
		loadWorkflowResources
	} from '$lib/workflow/resources/workflowResourceService';

	let { data }: { data: PageData } = $props();

	const COMMAND_PERMISSION_PRESETS = [
		{ id: 'everyone', label: 'Everyone', permissions: [] },
		{ id: 'manage_messages', label: 'Moderators', permissions: ['MANAGE_MESSAGES'] },
		{ id: 'manage_channels', label: 'Channel Managers', permissions: ['MANAGE_CHANNEL'] },
		{ id: 'manage_guild', label: 'Server Managers', permissions: ['MANAGE_SERVER'] },
		{ id: 'custom', label: 'Custom', permissions: null }
	] as const;

	const COMMAND_PERMISSION_OPTIONS = [
		{ id: 'MANAGE_SERVER', label: 'Manage Server' },
		{ id: 'MANAGE_CHANNEL', label: 'Manage Channels' },
		{ id: 'MANAGE_MESSAGES', label: 'Manage Messages' },
		{ id: 'MANAGE_ROLES', label: 'Manage Roles' },
		{ id: 'MODERATE_MEMBERS', label: 'Moderate Members' },
		{ id: 'KICK_MEMBERS', label: 'Kick Members' },
		{ id: 'BAN_MEMBERS', label: 'Ban Members' },
		{ id: 'MANAGE_THREADS', label: 'Manage Threads' }
	] as const;

	type StarterKind = 'slash' | 'scheduled' | 'message' | 'join' | 'roster';
	type DryRunVariableKind = 'text' | 'number' | 'boolean' | 'json';
	type DryRunVariableDraft = {
		id: string;
		key: string;
		kind: DryRunVariableKind;
		value: string;
		booleanValue: boolean;
	};

	function generateNodeId(prefix: string): string {
		return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
	}

	function getCommandStartNode(workflow: Workflow | null): any | null {
		return workflow?.nodes?.find((node) => (node.type || node.blockType) === 'command_start') ?? null;
	}

	function extractDefaultMemberPermissions(workflow: Workflow | null): string[] {
		const node = getCommandStartNode(workflow);
		const permissions = node?.data?.default_member_permissions;
		return Array.isArray(permissions) ? permissions : [];
	}

	function syncCommandPermissions(workflow: Workflow): Workflow {
		const defaults = Array.isArray(workflow.default_member_permissions) ? workflow.default_member_permissions : [];
		return {
			...workflow,
			nodes: (workflow.nodes ?? []).map((node) => {
				if ((node.type || node.blockType) !== 'command_start') {
					return node;
				}
				return {
					...node,
					data: {
						...(node.data ?? {}),
						default_member_permissions: defaults
					}
				};
			})
		};
	}

	function buildStarterGraph(kind: StarterKind) {
		const startMap: Record<StarterKind, { type: Workflow['type']; nodeType: string; name: string; startData?: Record<string, any>; replyData?: Record<string, any> }> = {
			slash: {
				type: 'SLASH_COMMAND',
				nodeType: 'command_start',
				name: 'New Slash Command',
				startData: {
					name: 'new-command',
					description: 'Describe what this command does',
					options: [],
					deferredReply: false,
					default_member_permissions: []
				},
				replyData: {
					message: 'Your new command is alive. Replace this with the real response.'
				}
			},
			scheduled: {
				type: 'SCHEDULED',
				nodeType: 'scheduled_start',
				name: 'New Scheduled Workflow',
				startData: { cron_expression: '0 12 * * *' },
				replyData: { message: 'Scheduled workflow ran successfully.' }
			},
			message: {
				type: 'MESSAGE_CONTENT',
				nodeType: 'message_content_start',
				name: 'New Message Trigger',
				startData: { trigger_mode: 'any_message', trigger_strings: [] },
				replyData: { message: 'Message trigger fired.' }
			},
			roster: { type: 'ROSTER_EVENT', nodeType: 'roster_event_start', name: 'New Roster Workflow', startData: { event: 'starts_in', minutesBefore: 30, scope: 'guild' }, replyData: { channel_id: '{{ vars.event_roster.channel_id }}', message: '{{ vars.event_roster.name }} starts soon. {{ vars.event_roster.url }}' } },
			join: {
				type: 'GUILD_MEMBER_JOIN',
				nodeType: 'guild_join_start',
				name: 'New Member Join Workflow',
				startData: {},
				replyData: { message: 'Welcome to the server.' }
			}
		};

		const template = startMap[kind];
		const startId = generateNodeId('start');
		const replyId = generateNodeId('reply');
		return {
			name: template.name,
			type: template.type,
			nodes: [
				{ id: startId, type: template.nodeType, data: template.startData ?? {}, position: { x: 180, y: 220 } },
				{ id: replyId, type: kind === 'roster' ? 'send_message' : 'send_reply', data: template.replyData ?? {}, position: { x: 520, y: 220 } }
			],
			edges: [
				{ id: `${startId}_${replyId}`, source: startId, target: replyId, type: 'flow' as const }
			],
			default_member_permissions: kind === 'slash' ? [] : undefined,
			ignoreMemberPermissions: false
		};
	}

	function getPermissionPresetId(permissions: string[]): 'everyone' | 'manage_messages' | 'manage_channels' | 'manage_guild' | 'custom' {
		const normalized = [...permissions].sort().join(',');
		for (const preset of COMMAND_PERMISSION_PRESETS) {
			if (preset.permissions && [...preset.permissions].sort().join(',') === normalized) {
				return preset.id;
			}
		}
		return permissions.length === 0 ? 'everyone' : 'custom';
	}

	let workflow: Workflow | null = $state(null);
	let originalWorkflow: Workflow | null = $state(null); // Store original for comparison
	let loading = $state(true);
	let error: string | null = $state(null);
	let saving = $state(false);
	let showSettingsModal = $state(false);
	let roles = $state<Array<{ object_id: string; object_name: string }>>([]);
	let rolesLoading = $state(false);
	let modalName = $state('');
	let modalRequiredRoles = $state<string[]>([]);
	let modalIgnoreMemberPermissions = $state(false);
	let modalDefaultMemberPermissions = $state<string[]>([]);
	let modalPermissionPreset = $state<'everyone' | 'manage_messages' | 'manage_channels' | 'manage_guild' | 'custom'>('everyone');
	let settingsTab = $state<'general' | 'access' | 'command'>('general');
	let runningDryRun = $state(false);
	let showDryRunModal = $state(false);
	let dryRunTrace = $state<WorkflowExecutionTrace | null>(null);
	let dryRunResources = $state<WorkflowResourceBundle | null>(null);
	let dryRunResourcesLoading = $state(false);
	let dryRunResourcesError = $state<string | null>(null);
	let dryRunScenarioUserId = $state('');
	let dryRunScenarioChannelId = $state('');
	let dryRunScenarioMessageId = $state('');
	let dryRunScenarioMessageContent = $state('');
	let dryRunScenarioVariables = $state<DryRunVariableDraft[]>([]);
	let WorkflowEditorComponent = $state<any>(null);
	
	// Save status tracking (like compboards/components)
	let saveStatus: 'saved' | 'not-saved' | 'saving' = $state('saved');
	let lastSaveTime: Date | null = $state(null);
	let isInitialLoad = $state(true);
	
	// Check if workflow might be slow
	let mightBeSlow = $derived.by(() => {
		if (!workflow || !workflow.nodes || workflow.nodes.length === 0) return false;
		
		// Start nodes and reply nodes are fast operations - explicitly exclude them
		const fastNodeTypes = new Set([
			'command_start',
			'button_start',
			'modal_start',
			'select_start',
			'scheduled_start',
			'message_content_start',
			'guild_join_start',
			'roster_event_start',
			'send_reply',
			'send_message',
			'reply_modal',
			'send_dm'
		]);
		
		// Only flag blocks that are actually slow operations
		// Use exact matches to avoid false positives
		const slowBlockTypes = new Set([
			'api_request',
			'for_loop',
			'while',
			'http_request',
			'fetch',
			'api_call'
		]);
		
		// Check if any non-fast node is a slow block
		const hasSlowBlock = workflow.nodes.some(node => {
			// Check both type and blockType fields
			const nodeType = (node.type || node.blockType || '').toLowerCase().trim();
			
			// Explicitly skip fast nodes (start nodes, reply nodes, etc.)
			if (fastNodeTypes.has(nodeType)) {
				return false;
			}
			
			// Only match exact slow block type names
			return slowBlockTypes.has(nodeType);
		});
		
		return hasSlowBlock;
	});
	
	let isSlashCommand = $derived.by(() => workflow?.type === 'SLASH_COMMAND');
	let isInteractionWorkflow = $derived.by(() => {
		const workflowType = workflow?.type;
		return workflowType === 'SLASH_COMMAND'
			|| workflowType === 'BUTTON_HANDLER'
			|| workflowType === 'MODAL_HANDLER'
			|| workflowType === 'SELECT_HANDLER'
			|| workflowType === 'CONTEXT_MENU';
	});
	
	// Check if workflow has unsaved changes
	const hasChanges = $derived.by(() => {
		if (!workflow || !originalWorkflow || isInitialLoad) return false;
		
		// Deep comparison of workflow objects
		const current = JSON.stringify({
			name: workflow.name,
			description: workflow.description,
			type: workflow.type,
			nodes: workflow.nodes,
			edges: workflow.edges,
			requiredRoles: workflow.requiredRoles,
			ignoreMemberPermissions: workflow.ignoreMemberPermissions,
			default_member_permissions: workflow.default_member_permissions,
			isActive: workflow.isActive
		});
		
		const original = JSON.stringify({
			name: originalWorkflow.name,
			description: originalWorkflow.description,
			type: originalWorkflow.type,
			nodes: originalWorkflow.nodes,
			edges: originalWorkflow.edges,
			requiredRoles: originalWorkflow.requiredRoles,
			ignoreMemberPermissions: originalWorkflow.ignoreMemberPermissions,
			default_member_permissions: originalWorkflow.default_member_permissions,
			isActive: originalWorkflow.isActive
		});
		
		return current !== original;
	});
	
	// Format save status text
	let saveStatusText = $derived.by(() => {
		if (saveStatus === 'saving') {
			return 'Saving...';
		} else if (saveStatus === 'saved' && lastSaveTime) {
			return `Saved: ${lastSaveTime.toLocaleTimeString()}`;
		} else if (saveStatus === 'saved') {
			return 'No changes made';
		} else if (saveStatus === 'not-saved') {
			return 'Pending changes';
		} else {
			return 'No changes made';
		}
	});
	
	// Track changes and update save status
	$effect(() => {
		if (!workflow || !originalWorkflow || isInitialLoad) {
			return;
		}
		
		if (saving || saveStatus === 'saving') return; // Don't change status while saving
		
		if (hasChanges) {
			if (saveStatus === 'saved') {
				saveStatus = 'not-saved';
			}
		} else {
			if (saveStatus === 'not-saved') {
				saveStatus = 'saved';
			} else if (!hasChanges && saveStatus !== 'saved') {
				saveStatus = 'saved';
			}
		}
	});

	const serverId = $derived(page.url.pathname.split('/')[2]);
	const snowflakeID = $derived(page.url.pathname.split('/').slice(4, 5)[0]);
	const isNew = $derived(snowflakeID === 'new');
	const starterKind = $derived((page.url.searchParams.get('starter') || 'slash') as StarterKind);

	// Generate a unique ID for new workflows
	function generateId(): string {
		return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
	}

	function createDryRunVariableDraft(): DryRunVariableDraft {
		return {
			id: generateId(),
			key: '',
			kind: 'text',
			value: '',
			booleanValue: true
		};
	}

	function parseDryRunVariableValue(draft: DryRunVariableDraft) {
		switch (draft.kind) {
			case 'number': {
				const value = Number(draft.value);
				if (Number.isNaN(value)) {
					throw new Error(`Variable "${draft.key || 'unnamed'}" needs a valid number.`);
				}
				return value;
			}
			case 'boolean':
				return draft.booleanValue;
			case 'json':
				try {
					return draft.value.trim() ? JSON.parse(draft.value) : {};
				} catch (error) {
					throw new Error(
						error instanceof Error
							? `Variable "${draft.key || 'unnamed'}" has invalid JSON: ${error.message}`
							: `Variable "${draft.key || 'unnamed'}" has invalid JSON.`
					);
				}
			case 'text':
			default:
				return draft.value;
		}
	}

	function buildDryRunVariables(): Record<string, any> {
		const variables: Record<string, any> = {};
		for (const draft of dryRunScenarioVariables) {
			const key = draft.key.trim();
			if (!key) {
				continue;
			}
			variables[key] = parseDryRunVariableValue(draft);
		}
		return variables;
	}

	async function ensureDryRunResourcesLoaded() {
		if (!serverId || dryRunResources || dryRunResourcesLoading) {
			return;
		}

		dryRunResourcesLoading = true;
		dryRunResourcesError = null;
		try {
			dryRunResources = await loadWorkflowResources(serverId);
		} catch (error) {
			dryRunResourcesError = error instanceof Error ? error.message : 'Failed to load dry-run resources';
		} finally {
			dryRunResourcesLoading = false;
		}
	}

	async function openDryRunModal() {
		showDryRunModal = true;
		await ensureDryRunResourcesLoaded();
	}

	function getTraceItems(items: WorkflowTracePreview[] | undefined, fallback: WorkflowTracePreview[] | undefined = []) {
		return items && items.length > 0 ? items : fallback || [];
	}

	function getTraceItemTitle(item: WorkflowTracePreview, fallback: string) {
		return item.title || item.summary || item.description || item.type || item.kind || fallback;
	}

	function getTraceItemSummary(item: WorkflowTracePreview) {
		return item.summary || item.description || null;
	}

	onMount(async () => {
		try {
			const workflowEditorModule = await import('$lib/workflow/WorkflowEditor.svelte');
			WorkflowEditorComponent = workflowEditorModule.default;
		} catch (e) {
			const errorMessage = e instanceof Error ? e.message : 'Failed to load workflow editor';
			error = errorMessage;
			toast.error(errorMessage, { duration: 6000 });
			loading = false;
			return;
		}

		if (isNew) {
			const starter = buildStarterGraph(starterKind);
			workflow = syncCommandPermissions({
				snowflakeID: generateId(),
				guildId: serverId,
				name: starter.name,
				description: '',
				type: starter.type,
				nodes: starter.nodes,
				edges: starter.edges,
				requiredRoles: [],
				ignoreMemberPermissions: false,
				default_member_permissions: starter.default_member_permissions ?? [],
				createdBy: '',
				createdAt: Date.now(),
				updatedAt: Date.now(),
				isActive: true,
				version: 1
			});
			originalWorkflow = JSON.parse(JSON.stringify(workflow));
			isInitialLoad = false;
			saveStatus = 'saved';
			lastSaveTime = null;
			loading = false;
		} else {
			// Existing workflow - load it
			await loadWorkflow();
		}
	});

	async function loadWorkflow() {
		loading = true;
		error = null;
		try {
			const response = await fetch(`/api/workflows?path=/workflows/${snowflakeID}`);

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to load workflow' }));
				throw new Error(errorData.error || 'Failed to load workflow');
			}

			const data = await response.json();
			workflow = data.data || data;
			
			if (!workflow) {
				throw new Error('Workflow not found');
			}
			
			workflow = syncCommandPermissions({
				...workflow,
				ignoreMemberPermissions: workflow.ignoreMemberPermissions ?? false,
				default_member_permissions: extractDefaultMemberPermissions(workflow)
			});
			// Store original workflow for change detection
			originalWorkflow = JSON.parse(JSON.stringify(workflow));
			isInitialLoad = false;
			saveStatus = 'saved';
			lastSaveTime = null;
		} catch (e) {
			const errorMessage = e instanceof Error ? e.message : 'Failed to load workflow';
			error = errorMessage;
			toast.error(errorMessage, { duration: 6000 });
			console.error('[WorkflowEdit] Load error:', error);
		} finally {
			loading = false;
		}
	}

	async function handleSave(updatedWorkflow: Workflow) {
		updatedWorkflow = syncCommandPermissions(updatedWorkflow);
		saving = true;
		saveStatus = 'saving';
		error = null;
		try {
			if (!updatedWorkflow) {
				throw new Error('No workflow data to save');
			}
			
			const currentWorkflowId = workflow?.snowflakeID || updatedWorkflow.snowflakeID;
			const path = `/workflows/${currentWorkflowId}`;
			const method = 'POST';
			const wasNew = isNew;

			const response = await fetch('/api/workflows', {
				method,
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					path,
					...updatedWorkflow
				})
			});

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to save workflow' }));
				throw new Error(errorData.error || 'Failed to save workflow');
			}

			const result = await response.json();
			const savedWorkflow = result.data || result;
			
			if (savedWorkflow && savedWorkflow.snowflakeID) {
				workflow = syncCommandPermissions({
					...savedWorkflow,
					ignoreMemberPermissions: savedWorkflow.ignoreMemberPermissions ?? false,
					default_member_permissions: extractDefaultMemberPermissions(savedWorkflow)
				});
				// Update original workflow after successful save
				originalWorkflow = JSON.parse(JSON.stringify(workflow));
				saveStatus = 'saved';
				lastSaveTime = new Date();
				isInitialLoad = false;
				
				if (wasNew && savedWorkflow?.snowflakeID) {
					goto(`/u/${serverId}/workflow/${savedWorkflow.snowflakeID}/edit`);
				}
			}
		} catch (e) {
			const errorMessage = e instanceof Error ? e.message : 'Failed to save workflow';
			error = errorMessage;
			saveStatus = 'not-saved'; // Revert to not-saved on error
			toast.error(errorMessage + ' Your workflow configuration is preserved.', { duration: 6000 });
			console.error('[WorkflowEdit] Save error:', error);
		} finally {
			saving = false;
		}
	}

	async function ensureWorkflowReadyForDryRun(): Promise<Workflow | null> {
		if (!workflow) {
			return null;
		}

		if (hasChanges || isNew) {
			await handleSave(workflow);
		}

		return workflow;
	}

	async function runDryRun() {
		if (runningDryRun) return;

		runningDryRun = true;
		error = null;
		try {
			const readyWorkflow = await ensureWorkflowReadyForDryRun();
			if (!readyWorkflow?.snowflakeID) {
				throw new Error('Save the workflow before running a dry run.');
			}

			const payload: Record<string, any> = {
				path: `/workflows/${readyWorkflow.snowflakeID}/execute`
			};

			const scenario: Record<string, any> = {};
			if (dryRunScenarioChannelId.trim()) {
				payload.channelId = dryRunScenarioChannelId.trim();
				scenario.channelId = dryRunScenarioChannelId.trim();
			}
			if (dryRunScenarioUserId.trim()) {
				scenario.userId = dryRunScenarioUserId.trim();
			}
			if (dryRunScenarioMessageId.trim()) {
				scenario.messageId = dryRunScenarioMessageId.trim();
			}
			if (dryRunScenarioMessageContent.trim()) {
				scenario.messageContent = dryRunScenarioMessageContent.trim();
			}

			const variables = buildDryRunVariables();
			if (Object.keys(variables).length > 0) {
				payload.variables = variables;
				scenario.variables = variables;
			}

			if (Object.keys(scenario).length > 0) {
				payload.scenario = scenario;
			}

			const response = await fetch('/api/workflows', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify(payload)
			});

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to run dry run' }));
				throw new Error(errorData.error || 'Failed to run dry run');
			}

			const result = await response.json();
			dryRunTrace = result.data || result;
		} catch (e) {
			const errorMessage = e instanceof Error ? e.message : 'Failed to run dry run';
			error = errorMessage;
			toast.error(errorMessage, { duration: 6000 });
		} finally {
			runningDryRun = false;
		}
	}

	function goBack() {
		goto(`/u/${serverId}/workflow`);
	}

	function openSettingsModal() {
		if (!workflow) return;
		modalName = workflow.name || '';
		modalRequiredRoles = [...(workflow.requiredRoles || [])];
		modalIgnoreMemberPermissions = workflow.ignoreMemberPermissions ?? false;
		modalDefaultMemberPermissions = [...(workflow.default_member_permissions || [])];
		modalPermissionPreset = getPermissionPresetId(modalDefaultMemberPermissions);
		settingsTab = 'general';
		showSettingsModal = true;
		loadRoles();
	}

	async function loadRoles() {
		if (roles.length > 0) return;
		rolesLoading = true;
		try {
			const response = await fetch(`/api/guilds/roles?guild=${serverId}`, {
				method: 'POST'
			});
			if (!response.ok) throw new Error('Failed to load roles');
			const data = await response.json();
			const rawRoles = data.data?.members || data.members || (Array.isArray(data) ? data : []);
			roles = rawRoles.map((r: any) => ({
				object_id: r.object_id,
				object_name: r.object_name
			}));
		} catch (e) {
			console.error('Failed to load roles:', e);
		} finally {
			rolesLoading = false;
		}
	}

	function applyPermissionPreset(presetId: typeof modalPermissionPreset) {
		modalPermissionPreset = presetId;
		const preset = COMMAND_PERMISSION_PRESETS.find((entry) => entry.id === presetId);
		if (preset?.permissions) {
			modalDefaultMemberPermissions = [...preset.permissions];
		}
	}

	function toggleDefaultPermission(permission: string) {
		const set = new Set(modalDefaultMemberPermissions);
		if (set.has(permission)) {
			set.delete(permission);
		} else {
			set.add(permission);
		}
		modalDefaultMemberPermissions = Array.from(set);
		modalPermissionPreset = getPermissionPresetId(modalDefaultMemberPermissions);
	}

	let visibilityWarning = $derived.by(() => {
		if (!isSlashCommand || modalRequiredRoles.length === 0) return null;
		if (modalDefaultMemberPermissions.length === 0) {
			return 'This command will be visible to everyone, but only members with the runtime role gate will get past execution.';
		}
		return null;
	});

	let ignorePermissionWarning = $derived.by(() => {
		if (!isInteractionWorkflow || !modalIgnoreMemberPermissions) return null;
		if (modalRequiredRoles.length === 0) {
			return 'Add at least one runtime role when Skip permission checks is enabled.';
		}
		return null;
	});

	function saveSettings() {
		if (!workflow) return;
		if (isInteractionWorkflow && modalIgnoreMemberPermissions && modalRequiredRoles.length === 0) {
			toast.error('Add at least one runtime role when Skip permission checks is enabled.', { duration: 5000 });
			return;
		}
		workflow = syncCommandPermissions({
			...workflow,
			name: modalName || 'New Workflow',
			requiredRoles: [...modalRequiredRoles],
			ignoreMemberPermissions: modalIgnoreMemberPermissions,
			default_member_permissions: [...modalDefaultMemberPermissions]
		});
		showSettingsModal = false;
	}

	function closeSettingsModal() {
		showSettingsModal = false;
	}

	async function exportWorkflow() {
		if (!workflow || !workflow.snowflakeID) return;
		
		try {
			const response = await fetch(`/api/workflows?path=/workflows/${workflow.snowflakeID}/export`);
			
			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to export workflow' }));
				throw new Error(errorData.error || 'Failed to export workflow');
			}

			const data = await response.json();
			const exportData = data.data || data;
			
			// Create a download link
			const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `${workflow.name || 'workflow'}-${new Date().toISOString().split('T')[0]}.json`;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			URL.revokeObjectURL(url);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to export workflow';
			console.error('[WorkflowEdit] Export error:', error);
		}
	}

	function importWorkflow() {
		const input = document.createElement('input');
		input.type = 'file';
		input.accept = 'application/json,.json';
		input.onchange = async (e) => {
			const file = (e.target as HTMLInputElement).files?.[0];
			if (!file) return;

			try {
				const text = await file.text();
				const importData = JSON.parse(text);
				
				// Validate basic structure
				if (!importData.name || !importData.type || !importData.nodes || !importData.edges) {
					throw new Error('Invalid workflow file format');
				}

				// Clear snowflakeID and other server-specific fields to ensure new ID is generated
				const { snowflakeID: _, ...cleanImportData } = importData;
				delete cleanImportData.snowflakeID;
				delete cleanImportData.parentWorkflowId;
				delete cleanImportData.componentId;
				delete cleanImportData.componentType;

				// Import the workflow to the current guild
				const response = await fetch(`/api/workflows?path=/workflows/import`, {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json'
					},
					body: JSON.stringify({
						...cleanImportData,
						guildId: serverId
					})
				});

				if (!response.ok) {
					const errorData = await response.json().catch(() => ({ error: 'Failed to import workflow' }));
					throw new Error(errorData.error || 'Failed to import workflow');
				}

				const result = await response.json();
				const importedWorkflow = result.data || result;
				
				if (importedWorkflow && importedWorkflow.snowflakeID) {
					// Navigate to the imported workflow
					goto(`/u/${serverId}/workflow/${importedWorkflow.snowflakeID}/edit`);
				}
			} catch (e) {
				error = e instanceof Error ? e.message : 'Failed to import workflow';
				console.error('[WorkflowEdit] Import error:', error);
			}
		};
		input.click();
	}

	function openDocs() {
		goto(`/u/${serverId}/workflow/docs`);
	}

	function openExamples() {
		goto(`/u/${serverId}/workflow/examples`);
	}

	function openLogs() {
		if (!workflow?.snowflakeID) return;
		goto(`/u/${serverId}/workflow/${workflow.snowflakeID}/logs`);
	}
</script>

<svelte:head>
	<title>{workflow?.name || 'Edit Workflow'} - Workflows</title>
</svelte:head>

<Page class="workflow-edit-page overflow-hidden">
	{#if loading}
		<PageState variant="loading" skeleton="cards" />
	{:else if workflow}
		<!-- Slow Workflow Warning - Show as toast when workflow changes -->
		{(() => {
			let lastWarningHash = '';
			$effect(() => {
				if (mightBeSlow && isSlashCommand && workflow) {
					// Create a hash of only slow node types to detect changes
					const slowNodeTypes = (workflow.nodes || [])
						.map(n => {
							const nodeType = (n.type || n.blockType || '').toLowerCase().trim();
							const slowBlockTypes = new Set(['api_request', 'for_loop', 'while', 'http_request', 'fetch', 'api_call']);
							const startNodeTypes = new Set(['command_start', 'button_start', 'modal_start', 'select_start', 'scheduled_start', 'message_content_start', 'guild_join_start', 'roster_event_start']);
							// Only include slow blocks, not start nodes
							if (!startNodeTypes.has(nodeType) && slowBlockTypes.has(nodeType)) {
								return nodeType;
							}
							return null;
						})
						.filter(Boolean)
						.sort()
						.join(',');
					
					if (slowNodeTypes && slowNodeTypes !== lastWarningHash) {
						lastWarningHash = slowNodeTypes;
						// Small delay to avoid showing immediately on load
						setTimeout(() => {
							toast.warning('This workflow may take longer than 3 seconds to execute. Consider enabling deferred reply in the command_start node settings.', { duration: 8000 });
						}, 500);
					}
				} else if (!mightBeSlow) {
					// Reset hash when workflow is no longer slow
					lastWarningHash = '';
				}
			});
		})()}
		{#if WorkflowEditorComponent}
			<div class="flex-1 min-h-0 relative">
				<WorkflowEditorComponent
					bind:workflow
					onSave={handleSave}
					onGoBack={goBack}
					onOpenSettings={openSettingsModal}
					onExport={exportWorkflow}
					onImport={importWorkflow}
					onVersionHistory={() => goto(`/u/${serverId}/workflow/${snowflakeID}/versions`)}
					onRunTest={openDryRunModal}
					onOpenDocs={openDocs}
					onOpenExamples={openExamples}
					onViewLogs={openLogs}
					{saving}
					runningTest={runningDryRun}
					{saveStatus}
					{saveStatusText}
					aiDisabled={data.aiGloballyDisabled === true}
					aiDisabledReason={data.aiDisabledReason}
				/>
			</div>
		{:else}
			<PageState variant="loading" skeleton="cards" />
		{/if}
	{:else if error}
		<!-- Only show error-only view if there's no workflow at all (initial load failed) -->
		<PageState variant="error" title="Failed to load workflow" message={`${error} Please refresh the page or go back to the workflow list.`} />
	{/if}

	<!-- Settings Modal -->
	<Dialog.Root bind:open={showSettingsModal}>
		<Dialog.Content class="!max-w-3xl">
			<Dialog.Header>
				<Dialog.Title>Workflow Settings</Dialog.Title>
				<Dialog.Description>
					Keep workflow metadata, runtime access, and slash-command visibility in one place.
				</Dialog.Description>
			</Dialog.Header>

			<Tabs.Root bind:value={settingsTab} class="py-4">
				<Tabs.List class="grid w-full grid-cols-2 md:grid-cols-3">
					<Tabs.Trigger value="general">General</Tabs.Trigger>
					<Tabs.Trigger value="access">Access</Tabs.Trigger>
					{#if isSlashCommand}
						<Tabs.Trigger value="command">Command</Tabs.Trigger>
					{/if}
				</Tabs.List>

				<Tabs.Content value="general" class="mt-4 space-y-4">
					<div class="space-y-2">
						<Label for="workflow-name">Name</Label>
						<Input id="workflow-name" bind:value={modalName} placeholder="Workflow Name" />
						<p class="text-xs text-muted-foreground">This is what shows up in the dashboard, version history, and logs.</p>
					</div>
					<div class="rounded-xl border border-border bg-muted/20 p-4 text-sm">
						<div class="flex items-center gap-2 font-medium"><PencilLine class="h-4 w-4" /> Can edit workflow</div>
						<p class="mt-2 text-muted-foreground">Editing access comes from dashboard and manage-server permissions. This modal does not change who can edit.</p>
					</div>
				</Tabs.Content>

				<Tabs.Content value="access" class="mt-4 space-y-4">
					<div class="rounded-xl border border-border bg-muted/20 p-4">
						<div class="flex items-center gap-2 font-medium"><Shield class="h-4 w-4" /> Can actually run</div>
						<p class="mt-2 text-sm text-muted-foreground">This is an extra runtime role gate on top of the command being visible in Discord.</p>
					</div>
					<div class="space-y-2">
						<Label for="required-roles">Extra Runtime Role Gate</Label>
						{#if rolesLoading}
							<div class="text-sm text-muted-foreground">Loading roles...</div>
						{:else}
							<RoleMultiSelect
								options={roles}
								bind:selectedValues={modalRequiredRoles}
								placeholder="Select runtime roles..."
								itemLabel="roles"
								searchPlaceholder="Search roles..."
							/>
						{/if}
						<p class="text-xs text-muted-foreground">Use this when the slash command can be visible to a wider audience but only some roles should succeed.</p>
					</div>
					{#if isInteractionWorkflow}
						<div class="rounded-xl border border-border p-4">
							<div class="flex items-center justify-between gap-4">
								<div>
									<div class="font-medium">Skip permission checks</div>
									<p class="mt-1 text-xs text-muted-foreground">Skip user Discord permission checks at runtime. Runtime role gate still applies.</p>
								</div>
								<Switch checked={modalIgnoreMemberPermissions} onCheckedChange={(checked) => (modalIgnoreMemberPermissions = checked ?? false)} />
							</div>
						</div>
					{/if}
					{#if ignorePermissionWarning}
						<div class="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
							{ignorePermissionWarning}
						</div>
					{/if}
				</Tabs.Content>

				{#if isSlashCommand}
					<Tabs.Content value="command" class="mt-4 space-y-4">
						<div class="rounded-xl border border-border bg-muted/20 p-4">
							<div class="flex items-center gap-2 font-medium"><Eye class="h-4 w-4" /> Can see command</div>
							<p class="mt-2 text-sm text-muted-foreground">These are the Discord default member permissions used for slash command visibility.</p>
						</div>

						<div class="space-y-3">
							<Label>Who can see this command</Label>
							<div class="grid gap-2 md:grid-cols-2">
								{#each COMMAND_PERMISSION_PRESETS as preset}
									<button
										type="button"
										class={`rounded-xl border px-4 py-3 text-left transition-colors ${modalPermissionPreset === preset.id ? 'border-primary bg-primary/5' : 'border-border bg-background hover:bg-accent'}`}
										onclick={() => applyPermissionPreset(preset.id)}
									>
										<div class="font-medium">{preset.label}</div>
										<p class="mt-1 text-xs text-muted-foreground">
											{preset.id === 'everyone'
												? 'Anyone who can use app commands in the server.'
												: preset.id === 'custom'
													? 'Mix and match Discord permissions below.'
													: `Requires ${preset.label.toLowerCase()}.`}
										</p>
									</button>
								{/each}
							</div>
						</div>

						<div class="rounded-xl border border-border p-4 space-y-3">
							<div>
								<div class="font-medium">Advanced permissions</div>
								<p class="text-xs text-muted-foreground mt-1">Use custom permissions when the preset is close but not quite right.</p>
							</div>
							<div class="grid gap-2 md:grid-cols-2">
								{#each COMMAND_PERMISSION_OPTIONS as permission}
									<label class="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
										<input
											type="checkbox"
											checked={modalDefaultMemberPermissions.includes(permission.id)}
											onchange={() => toggleDefaultPermission(permission.id)}
										/>
										<span>{permission.label}</span>
									</label>
								{/each}
							</div>
						</div>

						{#if visibilityWarning}
							<div class="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
								{visibilityWarning}
							</div>
						{/if}
					</Tabs.Content>
				{/if}
			</Tabs.Root>

			<Dialog.Footer>
				<Button variant="outline" onclick={closeSettingsModal}>
					Cancel
				</Button>
				<Button onclick={saveSettings}>
					Save
				</Button>
			</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Root>

	<Dialog.Root bind:open={showDryRunModal}>
		<Dialog.Content class="!max-w-4xl max-h-[85vh] overflow-y-auto">
			<Dialog.Header>
				<Dialog.Title class="flex items-center gap-2">
					<Play class="h-5 w-5" />
					Workflow Dry Run
				</Dialog.Title>
				<Dialog.Description>
					Run a non-destructive workflow execution and inspect validation, trace output, and side-effect previews.
				</Dialog.Description>
			</Dialog.Header>

			<div class="space-y-6 py-4">
				<div class="grid gap-4 lg:grid-cols-[1.4fr,0.9fr]">
					<div class="space-y-4 rounded-xl border border-border p-4">
						<div>
							<h3 class="font-semibold">Scenario Builder</h3>
							<p class="mt-1 text-sm text-muted-foreground">Choose who triggers the workflow, where it runs, and which message context should be available during the dry run.</p>
						</div>

						<div class="grid gap-4 md:grid-cols-2">
							<div class="space-y-2">
								<Label for="dry-run-member">Triggering Member</Label>
								<WorkflowResourcePicker
									options={getResourceOptions(dryRunResources, 'member')}
									value={dryRunScenarioUserId}
									placeholder={dryRunResourcesLoading ? 'Loading members...' : 'Use yourself by default'}
									emptyLabel={dryRunResourcesError || 'No members available'}
									searchPlaceholder="Search members..."
									onchange={(value) => (dryRunScenarioUserId = value)}
								/>
								<p class="text-xs text-muted-foreground">Leave this blank to run as your current dashboard user.</p>
							</div>

							<div class="space-y-2">
								<Label for="dry-run-channel">Channel</Label>
								<WorkflowResourcePicker
									options={getResourceOptions(dryRunResources, 'text_channel')}
									value={dryRunScenarioChannelId}
									placeholder={dryRunResourcesLoading ? 'Loading channels...' : 'Pick a channel'}
									emptyLabel={dryRunResourcesError || 'No channels available'}
									searchPlaceholder="Search channels..."
									onchange={(value) => (dryRunScenarioChannelId = value)}
								/>
								<p class="text-xs text-muted-foreground">This becomes the current channel for lookups and message actions.</p>
							</div>
						</div>

						<div class="grid gap-4 md:grid-cols-2">
							<div class="space-y-2">
								<Label for="dry-run-message-id">Scenario Message ID</Label>
								<Input
									id="dry-run-message-id"
									bind:value={dryRunScenarioMessageId}
									placeholder="Optional message ID"
								/>
								<p class="text-xs text-muted-foreground">Useful when a block expects `message_id` or uses the current workflow message.</p>
							</div>

							<div class="space-y-2">
								<Label for="dry-run-message-content">Scenario Message Content</Label>
								<Input
									id="dry-run-message-content"
									bind:value={dryRunScenarioMessageContent}
									placeholder="Optional message content"
								/>
								<p class="text-xs text-muted-foreground">Helpful for message-trigger workflows or template previews.</p>
							</div>
						</div>

						<div class="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
							<div class="flex items-center justify-between gap-3">
								<div>
									<div class="font-medium">Scenario Variables</div>
									<p class="text-xs text-muted-foreground mt-1">Add a few named values without writing a raw JSON object.</p>
								</div>
								<Button
									type="button"
									variant="outline"
									size="sm"
									onclick={() => {
										dryRunScenarioVariables = [...dryRunScenarioVariables, createDryRunVariableDraft()];
									}}
								>
									Add Variable
								</Button>
							</div>

							{#if dryRunScenarioVariables.length === 0}
								<p class="text-sm text-muted-foreground">No custom variables yet. Add one if your workflow expects values like ticket IDs, subjects, or flags.</p>
							{:else}
								<div class="space-y-3">
									{#each dryRunScenarioVariables as draft, index (draft.id)}
										<div class="rounded-lg border border-border bg-background p-3 space-y-3">
											<div class="grid gap-3 md:grid-cols-[1.2fr,0.8fr,auto]">
												<Input
													value={draft.key}
													placeholder="variableName"
													oninput={(event) => {
														dryRunScenarioVariables = dryRunScenarioVariables.map((entry) =>
															entry.id === draft.id ? { ...entry, key: event.currentTarget.value } : entry
														);
													}}
												/>
												<select
													class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
													value={draft.kind}
													onchange={(event) => {
														const nextKind = event.currentTarget.value as DryRunVariableKind;
														dryRunScenarioVariables = dryRunScenarioVariables.map((entry) =>
															entry.id === draft.id ? { ...entry, kind: nextKind } : entry
														);
													}}
												>
													<option value="text">Text</option>
													<option value="number">Number</option>
													<option value="boolean">Boolean</option>
													<option value="json">JSON</option>
												</select>
												<Button
													type="button"
													variant="ghost"
													size="icon"
													onclick={() => {
														dryRunScenarioVariables = dryRunScenarioVariables.filter((entry) => entry.id !== draft.id);
													}}
													aria-label={`Remove variable ${index + 1}`}
												>
													<X class="h-4 w-4" />
												</Button>
											</div>

											{#if draft.kind === 'boolean'}
												<div class="flex items-center justify-between rounded-lg border border-border px-3 py-2">
													<div>
														<div class="font-medium">Boolean Value</div>
														<p class="text-xs text-muted-foreground">Turn this on for `true` or off for `false`.</p>
													</div>
													<Switch
														checked={draft.booleanValue}
														onCheckedChange={(checked) => {
															dryRunScenarioVariables = dryRunScenarioVariables.map((entry) =>
																entry.id === draft.id ? { ...entry, booleanValue: checked ?? false } : entry
															);
														}}
													/>
												</div>
											{:else if draft.kind === 'json'}
												<Textarea
													value={draft.value}
													rows={4}
													placeholder={'{"count": 3}'}
													class="font-mono text-sm"
													oninput={(event) => {
														dryRunScenarioVariables = dryRunScenarioVariables.map((entry) =>
															entry.id === draft.id ? { ...entry, value: event.currentTarget.value } : entry
														);
													}}
												/>
											{:else}
												<Input
													value={draft.value}
													type={draft.kind === 'number' ? 'number' : 'text'}
													placeholder={draft.kind === 'number' ? '42' : 'Value'}
													oninput={(event) => {
														dryRunScenarioVariables = dryRunScenarioVariables.map((entry) =>
															entry.id === draft.id ? { ...entry, value: event.currentTarget.value } : entry
														);
													}}
												/>
											{/if}
										</div>
									{/each}
								</div>
							{/if}
						</div>
					</div>

					<div class="space-y-4">
						<div class="rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
							<div class="font-medium text-foreground">Quick Links</div>
							<div class="mt-3 flex flex-wrap gap-2">
								<Button variant="outline" size="sm" onclick={openDocs}>
									<FileText class="mr-2 h-4 w-4" />
									Docs
								</Button>
								<Button variant="outline" size="sm" onclick={openExamples}>
									<BookOpen class="mr-2 h-4 w-4" />
									Examples
								</Button>
								{#if workflow?.snowflakeID}
									<Button variant="outline" size="sm" onclick={openLogs}>
										<FileText class="mr-2 h-4 w-4" />
										Logs
									</Button>
								{/if}
							</div>
						</div>

						<div class="rounded-xl border border-border bg-muted/20 p-4 text-sm">
							<div class="font-medium">What gets simulated</div>
							<p class="mt-2 text-muted-foreground">The dry run validates the workflow, reads live Discord data when needed, and previews side effects without sending or mutating anything.</p>
						</div>
					</div>
				</div>

				<div class="flex justify-end gap-2">
					<Button onclick={runDryRun} disabled={runningDryRun}>
						{#if runningDryRun}
							<Loader2 class="mr-2 h-4 w-4 animate-spin" />
						{:else}
							<Play class="mr-2 h-4 w-4" />
						{/if}
						{runningDryRun ? 'Running...' : 'Run Dry Run'}
					</Button>
				</div>

				{#if dryRunTrace}
					{@const simulatedSideEffects = getTraceItems(dryRunTrace.simulatedSideEffects, dryRunTrace.sideEffectPreviews)}
					{@const liveReads = getTraceItems(dryRunTrace.liveReads)}
					<div class="grid gap-4 md:grid-cols-4">
						<div class="rounded-lg border border-border p-4">
							<div class="text-sm text-muted-foreground">Validation</div>
							<div class="mt-1 text-lg font-semibold {dryRunTrace.valid ? 'text-success' : 'text-danger'}">
								{dryRunTrace.valid ? 'Valid' : 'Needs fixes'}
							</div>
						</div>
						<div class="rounded-lg border border-border p-4">
							<div class="text-sm text-muted-foreground">Executed Nodes</div>
							<div class="mt-1 text-lg font-semibold">{dryRunTrace.executedNodeIds.length}</div>
						</div>
						<div class="rounded-lg border border-border p-4">
							<div class="text-sm text-muted-foreground">Blocking Issues</div>
							<div class="mt-1 text-lg font-semibold">{dryRunTrace.blockingIssues.length}</div>
						</div>
						<div class="rounded-lg border border-border p-4">
							<div class="text-sm text-muted-foreground">Simulated Side Effects</div>
							<div class="mt-1 text-lg font-semibold">{simulatedSideEffects.length}</div>
						</div>
					</div>

					{#if dryRunTrace.validationErrors.length > 0}
						<div class="rounded-lg border border-destructive/40 bg-destructive/5 p-4">
							<h3 class="font-semibold text-destructive">Validation Errors</h3>
							<ul class="mt-2 list-disc space-y-1 pl-5 text-sm">
								{#each dryRunTrace.validationErrors as item}
									<li>{item}</li>
								{/each}
							</ul>
						</div>
					{/if}

					{#if dryRunTrace.validationWarnings.length > 0 || dryRunTrace.warnings.length > 0}
						<div class="rounded-lg border border-warning/30 bg-warning/10 p-4">
							<h3 class="font-semibold text-warning">Warnings</h3>
							<ul class="mt-2 list-disc space-y-1 pl-5 text-sm">
								{#each dryRunTrace.validationWarnings as item}
									<li>{item}</li>
								{/each}
								{#each dryRunTrace.warnings as item}
									<li>{item}</li>
								{/each}
							</ul>
						</div>
					{/if}

					{#if dryRunTrace.blockingIssues.length > 0}
						<div class="space-y-2">
							<h3 class="font-semibold">Blocking Issues</h3>
							<div class="grid gap-3">
								{#each dryRunTrace.blockingIssues as issue}
									<div class="rounded-xl border border-warning/30 bg-warning/10 p-4">
										<div class="flex items-start gap-3">
											<AlertTriangle class="mt-0.5 h-4 w-4 text-warning" />
											<p class="text-sm">{issue}</p>
										</div>
									</div>
								{/each}
							</div>
						</div>
					{/if}

					{#if simulatedSideEffects.length > 0}
						<div class="space-y-2">
							<h3 class="font-semibold">Simulated Side Effects</h3>
							<div class="grid gap-3 md:grid-cols-2">
								{#each simulatedSideEffects as preview}
									<div class="rounded-xl border border-border p-4">
										<div class="flex items-start justify-between gap-3">
											<div>
												<div class="font-medium">{getTraceItemTitle(preview, 'Preview')}</div>
												{#if getTraceItemSummary(preview)}
													<p class="mt-1 text-sm text-muted-foreground">{getTraceItemSummary(preview)}</p>
												{/if}
											</div>
											{#if preview.kind || preview.type}
												<Badge variant="outline">{preview.kind || preview.type}</Badge>
											{/if}
										</div>
										<pre class="mt-3 overflow-x-auto rounded-lg bg-muted p-3 text-xs">{JSON.stringify(preview, null, 2)}</pre>
									</div>
								{/each}
							</div>
						</div>
					{/if}

					{#if liveReads.length > 0}
						<div class="space-y-2">
							<h3 class="font-semibold">Live Reads</h3>
							<div class="grid gap-3 md:grid-cols-2">
								{#each liveReads as item}
									<div class="rounded-xl border border-border p-4">
										<div class="flex items-start justify-between gap-3">
											<div>
												<div class="font-medium">{getTraceItemTitle(item, 'Live read')}</div>
												{#if getTraceItemSummary(item)}
													<p class="mt-1 text-sm text-muted-foreground">{getTraceItemSummary(item)}</p>
												{/if}
											</div>
											<Badge variant="secondary">Read</Badge>
										</div>
										<pre class="mt-3 overflow-x-auto rounded-lg bg-muted p-3 text-xs">{JSON.stringify(item, null, 2)}</pre>
									</div>
								{/each}
							</div>
						</div>
					{/if}

					{#if dryRunTrace.executedNodeIds.length > 0}
						<div class="space-y-2">
							<h3 class="font-semibold">Executed Node Order</h3>
							<div class="flex flex-wrap gap-2">
								{#each dryRunTrace.executedNodeIds as nodeId}
									<span class="rounded-full border border-border px-3 py-1 text-xs font-mono">{nodeId}</span>
								{/each}
							</div>
						</div>
					{/if}

					{#if dryRunTrace.nodeOutputs || dryRunTrace.workflowVariables || dryRunTrace.globalVariables || dryRunTrace.error}
						<div class="grid gap-4 md:grid-cols-2">
							<div>
								<h3 class="mb-2 font-semibold">Node Outputs</h3>
								<pre class="overflow-x-auto rounded bg-muted p-3 text-xs">{JSON.stringify(dryRunTrace.nodeOutputs || {}, null, 2)}</pre>
							</div>
							<div>
								<h3 class="mb-2 font-semibold">Workflow Variables</h3>
								<pre class="overflow-x-auto rounded bg-muted p-3 text-xs">{JSON.stringify(dryRunTrace.workflowVariables || {}, null, 2)}</pre>
							</div>
							<div>
								<h3 class="mb-2 font-semibold">Global Variables</h3>
								<pre class="overflow-x-auto rounded bg-muted p-3 text-xs">{JSON.stringify(dryRunTrace.globalVariables || {}, null, 2)}</pre>
							</div>
							<div>
								<h3 class="mb-2 font-semibold">Execution Error</h3>
								<pre class="overflow-x-auto rounded bg-muted p-3 text-xs">{JSON.stringify(dryRunTrace.error || {}, null, 2)}</pre>
							</div>
						</div>
					{/if}
				{/if}
			</div>

			<Dialog.Footer>
				<Button variant="outline" onclick={() => (showDryRunModal = false)}>
					Close
				</Button>
			</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Root>
</Page>
