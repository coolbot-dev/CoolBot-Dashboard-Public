<script lang="ts">
	import { untrack } from 'svelte';
	import type { Node, Edge } from '@xyflow/svelte';
	import type { BlockInput } from '$lib/types/blockDefinition';
	import { getBlockDefinition } from '../blocks/blockService';
	import { getNodeDisplayLabel, getNodeTemplateId } from '../utils/nodeDisplayNames';
	import { getAllPreviousNodeIds } from '../utils/getPreviousNodes';
	import TemplateEditor from './TemplateEditor.svelte';
	import CommandOptionsEditor from './CommandOptionsEditor.svelte';
	import ButtonsEditor, { type ButtonDefinition } from './ButtonsEditor.svelte';
	import SelectMenuEditor, { type SelectMenuDefinition } from './SelectMenuEditor.svelte';
	import ModalEditor, { type ModalDefinition } from './ModalEditor.svelte';
	import MessageEditor from './MessageEditor.svelte';
	import PollEditor from './PollEditor.svelte';
	import JsonParseConfig from './JsonParseConfig.svelte';
	import ApiRequestConfig from './ApiRequestConfig.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Badge } from '$lib/components/ui/badge';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Switch } from '$lib/components/ui/switch';
	import RoleMultiSelect from '$lib/components/ui/RoleMultiSelect.svelte';
	import { Textarea } from '$lib/components/ui/textarea';
	import { X, Search, Edit, Shield, Bot, TriangleAlert, Sparkles } from 'lucide-svelte';
	import LiquidVariablePicker from './LiquidVariablePicker.svelte';
	import ChannelRolePicker from './ChannelRolePicker.svelte';
	import { insertIntoFocusedField, setFocusedField } from './variablePickerContext.svelte';
	import * as Dialog from '$lib/components/ui/dialog';
	import EmbedPreview from '$lib/components/previews/EmbedPreview.svelte';
	import { Hash } from 'lucide-svelte';
	import WorkflowResourcePicker from './WorkflowResourcePicker.svelte';
	import {
		createEmptyMessageTemplate,
		normalizeMessageTemplate,
		serializeMessageTemplate,
		type MessageTemplate
	} from '$lib/message-template';
	import {
		type WorkflowResourceBundle,
		type WorkflowResourceOption,
		getResourceOptions,
		loadWorkflowResources,
		resourceTypeLabel
	} from '../resources/workflowResourceService';

	let { 
		node,
		allNodes,
		allEdges,
		snowflakeID,
		guildId,
		inLoop = false,
		showAdvancedBlocks = false,
		onclose, 
		onupdate, 
		ondelete 
	}: { 
		node: Node;
		allNodes: Node[];
		allEdges: Edge[];
		snowflakeID?: string;
		guildId?: string;
		inLoop?: boolean;
		showAdvancedBlocks?: boolean;
		onclose: () => void;
		onupdate: (config: Record<string, any>) => void;
		ondelete: () => void;
	} = $props();

	let blockDef = $state<Awaited<ReturnType<typeof getBlockDefinition>>>(undefined);
	// Initialize config with defaults for arrays/objects that need to be defined
	// Use $derived to reactively sync config when node changes
	let config = $state({ ...(node.data?.config || {}) } as Record<string, any>);
	
	// Track the last node ID and config JSON to detect when we switch nodes
	let lastNodeId = $state<string | undefined>(undefined);
	let lastNodeConfigJson = $state<string>('');
	
	// Sync config when node changes (e.g., when opening a different node or reopening)
	$effect(() => {
		const currentNodeId = node.id;
		const nodeConfig = node.data?.config || {};
		const nodeConfigJson = JSON.stringify(nodeConfig);
		
		// If this is a different node, reset config completely
		if (currentNodeId !== lastNodeId) {
			config = { ...nodeConfig };
			lastNodeId = currentNodeId;
			lastNodeConfigJson = nodeConfigJson;
			return;
		}
		
		// For the same node, only update if the node's config changed externally (not from our own updates)
		// Compare against the last known node config, not the current config state
		if (nodeConfigJson !== lastNodeConfigJson) {
			config = { ...nodeConfig };
			lastNodeConfigJson = nodeConfigJson;
		}
	});
	let availableOutputs = $state<{ label: string; value: string }[]>([]);
	let availableWorkflows = $state<Array<{ id: string; name: string; type?: string }>>([]);
	let workflowResources = $state<WorkflowResourceBundle | null>(null);
	let workflowResourcesLoading = $state(false);
	let workflowResourcesError = $state<string | null>(null);
	let templateModeOverrides = $state<Record<string, boolean>>({});
	let showVariablePicker = $state(false);
	let showChannelRolePicker = $state(false);
	let showEmbedModal = $state(false);
	let showModalEditor = $state(false);
	let showPollEditor = $state(false);
	
	// Embed object for send_message, send_reply, and send_dm blocks - use $state for reactivity
	const isEmbedBlock = $derived(
		node.data?.blockType === 'send_message' ||
			node.data?.blockType === 'send_reply' ||
			node.data?.blockType === 'send_dm' ||
			node.data?.blockType === 'message_delivery' ||
			node.data?.blockType === 'update_message'
	);
	const isMessageTemplateBlock = $derived(isEmbedBlock || node.data?.blockType === 'create_ticket');
	const supportsContextReply = $derived(
		node.data?.blockType === 'send_reply' || node.data?.blockType === 'message_delivery'
	);
	const isReplyModalBlock = $derived(node.data?.blockType === 'reply_modal');
	const isPollBlock = $derived(node.data?.blockType === 'send_poll');
	
	let messageTemplateData = $state<MessageTemplate>(createEmptyMessageTemplate());
	let messageLibraryItems = $state<any[]>([]);
	
	// Modal data for reply_modal blocks - transform from config structure
	let modalData = $state<ModalDefinition | null>(null);
	
	// Poll data for send_poll blocks
	let pollData = $state({
		channel_id: '',
		question: '',
		answers: ['', ''],
		duration: 24,
		allow_multiselect: false
	});
	let lastPollDataJson = $state('');
	
	$effect(() => {
		if (isMessageTemplateBlock) {
			if (node.data?.blockType === 'create_ticket') {
				messageTemplateData = normalizeMessageTemplate(
					config.messageTemplate ?? { content: config.openMessageOverride || '' }
				);
			} else {
				messageTemplateData = normalizeMessageTemplate(config.messageTemplate ?? config);
			}
		}
	});

	// Sync messageTemplateData → config only when serialized form would change config (prevents
	// infinite loop: config → normalize → messageTemplateData → sync → config).
	let lastSyncedMessageJson = $state('');
	$effect(() => {
		if (!isMessageTemplateBlock) return;
		const serialized = serializeMessageTemplate(messageTemplateData);
		const nextJson = JSON.stringify(serialized);
		if (nextJson === lastSyncedMessageJson) return;
		lastSyncedMessageJson = nextJson;
		syncMessageTemplateConfig(messageTemplateData);
	});
	
	// Sync config to modalData for reply_modal blocks (one-way sync on mount)
	let lastModalDataJson = $state('');
	$effect(() => {
		if (isReplyModalBlock) {
			// Auto-generate modal_id if not present
			if (!config.modal_id) {
				config.modal_id = `modal_${snowflakeID || 'unknown'}_${node.id}`;
				updateConfigValue('modal_id', config.modal_id);
			}
			
			// Transform config structure (modal_id, title, fields) to ModalDefinition
			// Don't include modal_id in modalData since it's auto-generated
			// Use untrack to prevent infinite loop - only sync FROM config TO modalData initially
			const newModalData = {
				title: config.title || '',
				fields: Array.isArray(config.fields) ? config.fields : [],
				workflow_id: config.workflow_id || undefined
			};
			
			const newModalDataJson = JSON.stringify(newModalData);
			// Only update if different to prevent infinite loop
			if (newModalDataJson !== lastModalDataJson) {
				modalData = newModalData;
				lastModalDataJson = newModalDataJson;
			}
		}
	});
	
	// Sync modalData changes back to config (from ModalEditor)
	$effect(() => {
		if (isReplyModalBlock && modalData) {
			const currentModalDataJson = JSON.stringify(modalData);
			// Only update config if modalData actually changed (not from our own update above)
			if (currentModalDataJson !== lastModalDataJson) {
				// Update config without calling updateConfigValue to avoid triggering saves
				if (modalData.title !== undefined) {
					config.title = modalData.title;
				}
				if (modalData.fields !== undefined) {
					config.fields = modalData.fields;
				}
				if (modalData.workflow_id !== undefined) {
					config.workflow_id = modalData.workflow_id;
				}
				lastModalDataJson = currentModalDataJson;
			}
		}
	});
	
	// Sync config to pollData for send_poll blocks
	$effect(() => {
		if (isPollBlock) {
			const nextPollData = {
				channel_id: config.channel_id || '',
				question: config.poll_title || '',
				answers: Array.isArray(config.poll_answers) ? config.poll_answers.map((a: any) => typeof a === 'string' ? a : (a?.text ?? '')) : ['', ''],
				duration: config.duration_hours === undefined ? 24 : config.duration_hours,
				allow_multiselect: config.multi_answer === undefined ? false : !!config.multi_answer
			};

			const nextJson = JSON.stringify(nextPollData);
			if (nextJson !== lastPollDataJson) {
				pollData = nextPollData;
				lastPollDataJson = nextJson;
			}
		}
	});
	
	// Sync pollData back to config when it changes
	$effect(() => {
		if (isPollBlock) {
			const currentJson = JSON.stringify(pollData);
			if (currentJson !== lastPollDataJson) {
				updatePollData(pollData);
				lastPollDataJson = currentJson;
			}
		}
	});
	
	function syncMessageTemplateConfig(message: MessageTemplate) {
		if (!message) return;
		const serialized = serializeMessageTemplate(message);
		config.messageTemplate = serialized;

		if (node.data?.blockType === 'create_ticket') {
			config.openMessageOverride = serialized.content || '';
			return;
		}

		const embed = serialized.embed;
		config.message = serialized.content || '';
		config.use_embed = !!embed;
		config.embed_title = embed?.title || '';
		config.embed_description = embed?.description || '';
		config.embed_url = embed?.url || '';
		config.embed_color = embed?.color ?? '#5865F2';
		config.embed_timestamp = !!embed?.timestamp;
		config.embed_author_name = embed?.author?.name || '';
		config.embed_author_url = embed?.author?.url || '';
		config.embed_author_icon_url = embed?.author?.iconUrl || '';
		config.embed_footer = embed?.footer?.text || '';
		config.embed_footer_icon_url = embed?.footer?.iconUrl || '';
		config.embed_thumbnail = embed?.thumbnailUrl || '';
		config.embed_image = embed?.imageUrl || '';
		config.embed_fields = embed?.fields || [];
	}
	
	function updatePollData(poll: any) {
		if (!poll) return;
		config.channel_id = poll.channel_id || '';
		config.poll_title = poll.question || '';
		config.poll_answers = Array.isArray(poll.answers) ? poll.answers.map((a: any) => a || '') : [];
		config.duration_hours = poll.duration || 24;
		config.multi_answer = !!poll.allow_multiselect;
	}
	
	// Ensure options is always an array for command_start
	$effect(() => {
		if (node.data?.blockType === 'command_start' && !Array.isArray(config.options)) {
			config.options = [];
		}
	});

	const resolvedServerId = $derived(
		String(guildId || node.data?.guildId || (typeof window !== 'undefined' ? window.location.pathname.split('/')[2] : '') || '')
	);

	$effect(() => {
		const currentNodeId = node.id;
		void currentNodeId;
		templateModeOverrides = {};
	});

	$effect(() => {
		const serverId = resolvedServerId;
		if (!serverId) {
			workflowResources = null;
			workflowResourcesError = null;
			workflowResourcesLoading = false;
			return;
		}

		let cancelled = false;
		workflowResourcesLoading = true;
		workflowResourcesError = null;

		loadWorkflowResources(serverId)
			.then((bundle) => {
				if (cancelled) return;
				workflowResources = bundle;
			})
			.catch((error) => {
				if (cancelled) return;
				workflowResourcesError = error instanceof Error ? error.message : 'Failed to load workflow resources';
			})
			.finally(() => {
				if (!cancelled) {
					workflowResourcesLoading = false;
				}
			});

		return () => {
			cancelled = true;
		};
	});

	$effect(() => {
		const serverId = resolvedServerId;
		if (!serverId || !isMessageTemplateBlock) {
			messageLibraryItems = [];
			return;
		}

		let cancelled = false;
		fetch(`/api/embeds?path=/embeds/byguild/${serverId}`)
			.then((response) => (response.ok ? response.json() : { items: [] }))
			.then((result) => {
				if (!cancelled) {
					messageLibraryItems = result?.items || [];
				}
			})
			.catch(() => {
				if (!cancelled) {
					messageLibraryItems = [];
				}
			});

		return () => {
			cancelled = true;
		};
	});

	function isAdvancedInput(input: BlockInput): boolean {
		return input.audience === 'advanced' || !!input.advanced;
	}

	function isTemplateLike(value: unknown): boolean {
		return typeof value === 'string' && value.includes('{{') && value.includes('}}');
	}

	function getWorkflowOptions(): WorkflowResourceOption[] {
		return availableWorkflows.map((workflow) => ({
			object_id: workflow.id,
			object_name: workflow.name,
			description: workflow.type
		}));
	}

	function getInputOptions(input: BlockInput): WorkflowResourceOption[] {
		if (input.resourceType === 'workflow') {
			return getWorkflowOptions();
		}
		return getResourceOptions(workflowResources, input.resourceType);
	}

	function isKnownInputOption(input: BlockInput, value: string): boolean {
		if (!value.trim()) {
			return false;
		}
		return getInputOptions(input).some((option) => option.object_id === value);
	}

	function inferTemplateMode(input: BlockInput): boolean {
		if (!input.allowTemplate) {
			return false;
		}

		const currentValue = config[input.name];
		if (input.editorKind === 'entity_multi_picker' || input.multiValue) {
			if (!Array.isArray(currentValue) || currentValue.length === 0) {
				return false;
			}
			return currentValue.some((entry) => {
				const stringValue = String(entry ?? '').trim();
				return isTemplateLike(stringValue) || (!!stringValue && getInputOptions(input).length > 0 && !isKnownInputOption(input, stringValue));
			});
		}

		const stringValue = String(currentValue ?? '').trim();
		if (!stringValue) {
			return false;
		}
		if (isTemplateLike(stringValue)) {
			return true;
		}
		return getInputOptions(input).length > 0 && !isKnownInputOption(input, stringValue);
	}

	function getTemplateMode(input: BlockInput): boolean {
		if (!input.allowTemplate) {
			return false;
		}
		return templateModeOverrides[input.name] ?? inferTemplateMode(input);
	}

	function setTemplateMode(inputName: string, enabled: boolean) {
		templateModeOverrides = { ...templateModeOverrides, [inputName]: enabled };
	}

	function parseMultiValueText(value: string): string[] {
		return value
			.split(/\r?\n|,/)
			.map((entry) => entry.trim())
			.filter(Boolean);
	}

	function getMultiValueText(value: unknown): string {
		if (!Array.isArray(value)) {
			return '';
		}
		return value.map((entry) => String(entry ?? '')).filter(Boolean).join('\n');
	}

	function getInputPlaceholder(input: BlockInput): string {
		return input.placeholder || getTemplatePlaceholder(input) || `Enter ${input.label.toLowerCase()}`;
	}

	function getUnknownSelectionLabel(input: BlockInput): string | null {
		if (getTemplateMode(input)) {
			return null;
		}

		if (input.editorKind === 'entity_multi_picker' || input.multiValue) {
			const values = Array.isArray(config[input.name]) ? config[input.name] : [];
			const unknownValues = values
				.map((entry: unknown) => String(entry ?? '').trim())
				.filter((entry: string) => entry && !isKnownInputOption(input, entry));
			return unknownValues.length > 0 ? unknownValues.join(', ') : null;
		}

		const value = String(config[input.name] ?? '').trim();
		if (!value) {
			return null;
		}
		return isKnownInputOption(input, value) ? null : value;
	}

	function getPickerPlaceholder(input: BlockInput): string {
		const unknownValue = getUnknownSelectionLabel(input);
		if (unknownValue) {
			return `Saved value: ${unknownValue}`;
		}
		return input.placeholder || `Select ${input.label.toLowerCase()}`;
	}

	function isInputVisible(input: BlockInput): boolean {
		if (!showAdvancedBlocks && isAdvancedInput(input)) {
			return false;
		}

		if (input.dependsOn) {
			const [field, expected] = String(input.dependsOn).split('=', 2);
			const dependency = config[field];
			if (expected !== undefined) {
				if (String(dependency ?? '').trim().toLowerCase() !== expected.trim().toLowerCase()) {
					return false;
				}
			} else if (!dependency || dependency === 'false') {
				return false;
			}
		}

		if (isMessageTemplateBlock) {
			return ![
				'message',
				'use_embed',
				'openMessageOverride',
				'embed_title',
				'embed_description',
				'embed_color',
				'embed_footer',
				'embed_thumbnail',
				'embed_image',
				'embed_url',
				'embed_timestamp',
				'embed_author_name',
				'embed_author_url',
				'embed_author_icon_url',
				'embed_fields'
			].includes(input.name);
		}

		if (isReplyModalBlock) {
			return !['modal_id', 'title', 'fields'].includes(input.name);
		}

		if (!supportsContextReply && input.name === 'ephemeral') {
			return false;
		}

		if (node.data?.blockType === 'command_start' && input.name === 'default_member_permissions') {
			return false;
		}

		return true;
	}

	function getTemplatePlaceholder(input: any): string {
		switch (input.name) {
			case 'member_id':
				return 'Member ID or {{member_id}}';
			case 'user_id':
				return 'User ID or {{user_id}}';
			case 'role_id':
				return 'Role ID or {{role_id}}';
			case 'channel_id':
				return 'Channel ID or {{channel_id}}';
			case 'source_channel_id':
				return 'Channel ID or leave blank for current channel';
			case 'message_id':
				return 'Message ID or {{message_id}}';
			case 'target_channel_id':
				return 'Target channel ID';
			case 'thread_parent_channel_id':
				return 'Parent channel ID or leave blank for current channel';
			default:
				return '';
		}
	}

	function getInputHint(input: any): string | null {
		switch (input.name) {
			case 'member_id':
			case 'user_id':
				return 'Use a Discord snowflake or a variable from an earlier block.';
			case 'role_id':
				return 'You can copy a role ID from Discord developer mode or insert one from the picker.';
			case 'channel_id':
			case 'source_channel_id':
			case 'target_channel_id':
			case 'thread_parent_channel_id':
			case 'category_id':
			case 'archive_channel_id':
				return 'Use the Channels & Roles picker on the right to grab a channel ID.';
			case 'message_id':
				return 'Use {{message_id}} for the current message, or provide a specific Discord message ID.';
			default:
				return null;
		}
	}

	let blockCapabilitySummary = $derived.by(() => {
		if (!blockDef) return [];
		const items: Array<{ label: string; tone: 'default' | 'secondary' | 'outline'; icon: string }> = [];
		if (blockDef.destructive) items.push({ label: 'Destructive', tone: 'outline', icon: 'warning' });
		for (const permission of blockDef.requiredUserPermissions ?? []) items.push({ label: `User: ${permission}`, tone: 'secondary', icon: 'shield' });
		for (const permission of blockDef.requiredBotPermissions ?? []) items.push({ label: `Bot: ${permission}`, tone: 'secondary', icon: 'bot' });
		for (const feature of blockDef.featureDependencies ?? []) items.push({ label: `Feature: ${feature}`, tone: 'outline', icon: 'feature' });
		if (blockDef.advanced) items.push({ label: 'Advanced', tone: 'outline', icon: 'feature' });
		return items;
	});
	
	// Load block definition and available outputs
	$effect(() => {
		const blockType = String(node.data?.blockType || '');
		let cancelled = false;

		// Load current node's block definition — use untrack in async callbacks to avoid
		// reactive loops (e.g. config mutation → message-template effects → config write → loop).
		getBlockDefinition(blockType).then((def) => {
			if (cancelled) return;
			untrack(() => {
				if (def) {
					blockDef = def;
					// Initialize arrays/objects for component inputs immediately
					for (const input of def.inputs) {
						if (input.name === 'buttons' && input.type === 'array' && config[input.name] === undefined) {
							config[input.name] = [];
						}
						if (input.name === 'trigger_strings' && input.type === 'array') {
							if (!Array.isArray(config[input.name])) {
								config[input.name] = [];
							}
						}
						if ((input.editorKind === 'entity_multi_picker' || input.multiValue) && !Array.isArray(config[input.name])) {
							config[input.name] = [];
						}
						if (input.name === 'select_menu' && input.type === 'object' && config[input.name] === undefined) {
							config[input.name] = null;
						}
						if (input.name === 'modal' && input.type === 'object' && config[input.name] === undefined) {
							config[input.name] = null;
						}
					}
				} else {
					console.warn(`[NodeConfigSidebar] Block definition not found for: "${blockType}"`);
					blockDef = undefined;
				}
			});
		}).catch((err) => {
			if (cancelled) return;
			untrack(() => {
				console.error(`[NodeConfigSidebar] Error loading block definition for "${blockType}":`, err);
				blockDef = undefined;
			});
		});

		// Load available outputs from ALL previous nodes (not just directly connected)
		(async () => {
			const previousNodeIds = getAllPreviousNodeIds(node.id, allNodes, allEdges);
			const prevNodes = allNodes.filter((n) => previousNodeIds.includes(n.id));
			const outputs: { label: string; value: string }[] = [];
			for (const prevNode of prevNodes) {
				const prevBlockType = String(prevNode.data?.blockType || '');
				const prevBlockDef = await getBlockDefinition(prevBlockType);
				if (cancelled) return;
				if (prevBlockDef) {
					const displayLabel = getNodeDisplayLabel(prevNode.id, prevBlockDef.label, prevBlockType, allNodes);
					const templateId = getNodeTemplateId(prevNode.id, prevBlockType, allNodes);
					for (const output of prevBlockDef.outputs.filter((o) => o.type !== 'flow')) {
						outputs.push({
							label: `${displayLabel} → ${output.label}`,
							value: `{{${templateId}.${output.name}}}`
						});
					}
					if (prevBlockType === 'command_start') {
						const prevConfig = (prevNode.data?.config || {}) as Record<string, any>;
						const options = Array.isArray(prevConfig.options) ? prevConfig.options : [];
						for (const option of options) {
							if (option.name) {
								outputs.push({
									label: `${displayLabel} → ${option.name}`,
									value: `{{${templateId}.${option.name}}}`
								});
							}
						}
					}
				}
			}
			if (!cancelled) {
				untrack(() => {
					availableOutputs = outputs;
				});
			}
		})();

		// Load available workflows — assign in untrack to avoid re-triggering this effect
		loadAvailableWorkflows().then((workflows) => {
			if (!cancelled) {
				untrack(() => {
					availableWorkflows = workflows;
				});
			}
		});

		return () => {
			cancelled = true;
		};
	});

	function handleSave() {
		// Create a copy of config - Object.assign preserves false values
		const configToSave = Object.assign({}, config);
		onupdate(configToSave);
	}

	function handleDelete() {
		if (confirm('Are you sure you want to delete this node?')) {
			ondelete();
		}
	}

	function updateConfigValue(key: string, value: any) {
		// Use object spread to ensure reactivity in Svelte 5
		config = { ...config, [key]: value };
	}
	
	async function loadAvailableWorkflows(): Promise<Array<{ id: string; name: string; type?: string }>> {
		try {
			const serverId = resolvedServerId;
			if (!serverId) {
				return [];
			}
			const response = await fetch(`/api/workflows?path=/workflows/byguild/${serverId}`);
			if (response.ok) {
				const data = await response.json();
				let workflowsArray: any[] = [];
				if (Array.isArray(data)) {
					workflowsArray = data;
				} else if (data.success && Array.isArray(data.data)) {
					workflowsArray = data.data;
				} else if (data.data && Array.isArray(data.data)) {
					workflowsArray = data.data;
				}
				return workflowsArray.map((w: any) => ({
					id: w.snowflakeID,
					name: w.name,
					type: w.type
				}));
			} else {
				console.error('[NodeConfigSidebar] Failed to load workflows:', response.status, response.statusText);
				return [];
			}
		} catch (e) {
			console.error('Failed to load available workflows:', e);
			return [];
		}
	}
	
	async function createChildWorkflow(componentType: 'button' | 'select_menu' | 'modal', componentId?: string, buttonIndex?: number, componentMetadata?: Record<string, any>) {
		try {
			// Get current workflow ID from props or node data
			// For new workflows, this will be a temporary ID generated on the frontend
			const parentWorkflowId = snowflakeID || node.data?.snowflakeID;
			if (!parentWorkflowId || parentWorkflowId === '') {
				console.error('No parent workflow ID available');
				alert('Cannot create child workflow: No parent workflow ID available.');
				return null;
			}
			
			// Get guild ID from props or node data
			const finalGuildId = guildId || node.data?.guildId || '';
			
			const requestBody: any = {
				path: `/workflows/${parentWorkflowId}/child`,
				componentId: componentId || `${componentType}_${node.id}_${Date.now()}`,
				componentType,
				guildId: finalGuildId
			};
			
			if (componentMetadata) {
				requestBody.componentMetadata = componentMetadata;
			}
			
			const response = await fetch(`/api/workflows`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(requestBody)
			});
			
			if (!response.ok) {
				const errorText = await response.text();
				console.error('[NodeConfigSidebar] Failed to create child workflow:', response.status, errorText);
				throw new Error(`Failed to create child workflow: ${response.status} ${errorText}`);
			}
			
			const result = await response.json();

			// Handle both wrapped and unwrapped responses
			let workflowData = null;
			if (result.success && result.data) {
				workflowData = result.data;
			} else if (result.snowflakeID) {
				// Direct workflow object
				workflowData = result;
			} else if (result.data && result.data.snowflakeID) {
				workflowData = result.data;
			}
			
			if (workflowData && workflowData.snowflakeID) {
				// Reload available workflows
				const workflows = await loadAvailableWorkflows();
				availableWorkflows = workflows;
				return workflowData.snowflakeID;
			}
			
			console.error('[NodeConfigSidebar] No workflow ID in response:', result);
			return null;
		} catch (e) {
			console.error('Failed to create child workflow:', e);
			alert('Failed to create child workflow: ' + (e instanceof Error ? e.message : 'Unknown error'));
			return null;
		}
	}
</script>

<div class="h-full flex flex-col relative">
	<!-- Variable Picker Panel (persistent, to the left) -->
	{#if showVariablePicker}
		<div 
			class="fixed top-0 bottom-0 w-96 bg-background border-r border-border shadow-xl z-[102] flex flex-col"
			style="right: {showChannelRolePicker ? '880px' : '480px'};"
		>
			<div class="p-4 border-b border-border flex justify-between items-center">
				<h3 class="text-sm font-semibold">Variables</h3>
				<Button variant="ghost" size="icon" onclick={() => showVariablePicker = false}>
					<X class="h-4 w-4" />
				</Button>
			</div>
			<div class="flex-1 overflow-y-auto p-4">
				<LiquidVariablePicker 
					{availableOutputs}
					{inLoop}
					onInsert={(variable) => {
						if (insertIntoFocusedField(variable)) {
							// Variable was inserted successfully
						}
					}}
					persistent={true}
				/>
			</div>
		</div>
	{/if}

	<!-- Channel/Role Picker Panel (persistent, to the left) -->
	{#if showChannelRolePicker}
		<div class="fixed right-[480px] top-0 bottom-0 w-96 bg-background border-r border-border shadow-xl z-[102] flex flex-col">
			<div class="p-4 border-b border-border flex justify-between items-center">
				<h3 class="text-sm font-semibold">Channels & Roles</h3>
				<Button variant="ghost" size="icon" onclick={() => showChannelRolePicker = false}>
					<X class="h-4 w-4" />
				</Button>
			</div>
			<div class="flex-1 overflow-y-auto p-4">
				<ChannelRolePicker 
					serverId={resolvedServerId}
					persistent={true}
				/>
			</div>
		</div>
	{/if}

	<!-- Header -->
	<div class="p-4 border-b border-border flex justify-between items-center">
		<h2 class="text-lg font-semibold">
			{blockDef?.label || 'Node Configuration'}
		</h2>
		<div class="flex items-center gap-2">
			<Button 
				variant="ghost" 
				size="icon" 
				onclick={() => showVariablePicker = !showVariablePicker}
				title="Variables"
			>
				<Search class="h-4 w-4" />
			</Button>
			<Button 
				variant="ghost" 
				size="icon" 
				onclick={() => showChannelRolePicker = !showChannelRolePicker}
				title="Channels & Roles"
			>
				<Hash class="h-4 w-4" />
			</Button>
			<Button variant="ghost" size="icon" onclick={onclose}>
				<X class="h-4 w-4" />
			</Button>
		</div>
	</div>

	<!-- Content -->
	<div class="flex-1 overflow-y-auto p-4 space-y-4">
		{#if blockDef}
			<div class="mb-4 space-y-3">
				<p class="text-sm text-muted-foreground">
					{blockDef.description}
				</p>
				{#if blockCapabilitySummary.length > 0}
					<div class="rounded-xl border border-border bg-muted/20 p-3">
						<div class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Before this runs</div>
						<div class="mt-2 flex flex-wrap gap-2">
							{#each blockCapabilitySummary as item}
								<Badge variant={item.tone}>
									{#if item.icon === 'shield'}
										<Shield class="mr-1 h-3 w-3" />
									{:else if item.icon === 'bot'}
										<Bot class="mr-1 h-3 w-3" />
									{:else if item.icon === 'warning'}
										<TriangleAlert class="mr-1 h-3 w-3" />
									{:else}
										<Sparkles class="mr-1 h-3 w-3" />
									{/if}
									{item.label}
								</Badge>
							{/each}
						</div>
						{#if node.data?.blockType === 'command_start'}
							<p class="mt-3 text-xs text-muted-foreground">Command visibility lives in Workflow Settings -> Command so the role gate and Discord permissions stay easy to reason about.</p>
						{/if}
					</div>
				{/if}
			</div>

			{#if node.data?.blockType === 'json_parse'}
				<!-- Custom JSON Parse Configuration -->
				<JsonParseConfig
					{config}
					{availableOutputs}
					onUpdate={(updates) => {
						Object.assign(config, updates);
					}}
				/>
			{:else if node.data?.blockType === 'api_request'}
				<!-- Custom API Request Configuration -->
				<ApiRequestConfig
					{config}
					{availableOutputs}
					onUpdate={(updates) => {
						Object.assign(config, updates);
					}}
				/>
			{:else if node.data?.blockType === 'send_poll'}
				<!-- Custom Send Poll Configuration -->
				<div class="space-y-4">
					<div class="space-y-2">
						<Label class="text-sm font-medium">Target Channel <span class="text-red-500">*</span></Label>
						<TemplateEditor
							value={config.channel_id || ''}
							onchange={(value) => updateConfigValue('channel_id', value)}
							placeholder="Channel ID or Liquid template"
							{availableOutputs}
						/>
						<p class="text-xs text-muted-foreground">Channel where the poll will be sent</p>
					</div>

					<div class="p-4 border rounded-lg bg-muted/30 space-y-3">
						<div class="flex items-center justify-between">
							<Label class="text-sm font-medium">Poll Preview</Label>
							<Button variant="outline" size="sm" onclick={() => showPollEditor = true}>
								<Edit class="h-3 w-3 mr-1" />
								Edit
							</Button>
						</div>
						<div class="border rounded bg-background p-3 space-y-2">
							<div class="text-sm font-semibold">{pollData.question || 'Poll question not set'}</div>
							<div class="text-xs text-muted-foreground">
								{pollData.answers?.length || 0} answer{(pollData.answers?.length || 0) !== 1 ? 's' : ''} • 
								{pollData.duration || 24}h • 
								{pollData.allow_multiselect ? 'Multi-select' : 'Single choice'}
							</div>
						</div>
					</div>
				</div>
			{:else if node.data?.blockType === 'reply_modal'}
				<!-- Custom Reply Modal Configuration -->
				<div class="space-y-4">
					<div class="p-4 border rounded-lg bg-muted/30 space-y-3">
						<div class="flex items-center justify-between">
							<Label class="text-sm font-medium">Modal Preview</Label>
							<Button variant="outline" size="sm" onclick={() => showModalEditor = true}>
								<Edit class="h-3 w-3 mr-1" />
								Edit
							</Button>
						</div>
						{#if modalData}
							<div class="border rounded bg-background p-3 space-y-2">
								<div class="text-sm font-semibold">{modalData.title || 'Untitled Modal'}</div>
								{#if modalData.fields && modalData.fields.length > 0}
									<div class="space-y-2">
										{#each modalData.fields as field}
											<div class="space-y-1">
												<div class="text-xs font-medium text-muted-foreground">
													{field.label || 'Untitled Field'}
													{#if field.required}
														<span class="text-red-500">*</span>
													{/if}
												</div>
												<div class="bg-muted rounded px-2 py-1 text-xs text-muted-foreground min-h-[24px]">
													{field.placeholder || (field.default_value ? field.default_value : '') || 'Enter text...'}
												</div>
											</div>
										{/each}
									</div>
								{:else}
									<p class="text-xs text-muted-foreground">No fields configured</p>
								{/if}
								{#if modalData.workflow_id}
									<div class="text-xs text-muted-foreground pt-2">
										✓ Linked to workflow
									</div>
								{/if}
							</div>
						{:else}
							<p class="text-xs text-muted-foreground">No modal configured</p>
						{/if}
					</div>
				</div>
			{:else}
				<!-- Standard Input Rendering -->
				{#if isMessageTemplateBlock}
					<div class="space-y-4 rounded-lg border bg-muted/20 p-4">
						<div class="flex items-center justify-between gap-3">
							<div>
								<Label class="text-sm font-medium">
									{node.data?.blockType === 'create_ticket' ? 'Ticket opener override' : 'Message template'}
								</Label>
								<p class="text-xs text-muted-foreground">
									{node.data?.blockType === 'create_ticket'
										? 'This optional override is copied inline into the ticket creation block.'
										: 'Edit content, one embed, and URL buttons together in the shared message format.'}
								</p>
							</div>
							<Button variant="outline" size="sm" onclick={() => showEmbedModal = true}>
								<Edit class="mr-1 h-3 w-3" />
								Edit
							</Button>
						</div>
						<div class="rounded border bg-background p-3">
							<EmbedPreview
								serverId={resolvedServerId}
								messageContent={messageTemplateData.content || ''}
								title={messageTemplateData.embed?.title || ''}
								description={messageTemplateData.embed?.description || ''}
								url={messageTemplateData.embed?.url || ''}
								color={messageTemplateData.embed?.color || '#5865F2'}
								authorName={messageTemplateData.embed?.author?.name || ''}
								authorUrl={messageTemplateData.embed?.author?.url || ''}
								authorIconUrl={messageTemplateData.embed?.author?.iconUrl || ''}
								thumbnailUrl={messageTemplateData.embed?.thumbnailUrl || ''}
								imageUrl={messageTemplateData.embed?.imageUrl || ''}
								footerText={messageTemplateData.embed?.footer?.text || ''}
								footerIconUrl={messageTemplateData.embed?.footer?.iconUrl || ''}
								timestamp={messageTemplateData.embed?.timestamp || false}
								fields={messageTemplateData.embed?.fields || []}
								linkButtons={messageTemplateData.linkButtons || []}
							/>
						</div>
					</div>
				{/if}
				{#each blockDef.inputs.filter(isInputVisible) as input}
				<div class="space-y-2">
					{#if input.type === 'block_output'}
						<Label for={input.name}>
							{input.label}
							{#if input.required}
								<span class="text-red-500">*</span>
							{/if}
							{#if input.readOnly}
								<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
							{/if}
						</Label>
						
						{#if input.description}
							<p class="text-xs text-muted-foreground">
								{input.description}
							</p>
						{/if}
						<select
							id={input.name}
							value={config[input.name] || input.default || ''}
							onchange={(e) => !input.readOnly && updateConfigValue(input.name, e.currentTarget.value)}
							disabled={input.readOnly}
							class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
						>
							{#if availableOutputs.length === 0}
								<option value="" disabled>No previous blocks connected</option>
							{:else}
								<option value="">Select output from previous block</option>
								{#each availableOutputs as output}
									<option value={output.value}>
										{output.label}
									</option>
								{/each}
							{/if}
						</select>
					{:else if input.name === 'trigger_strings' && (node.data?.blockType === 'message_content_start' || node.type === 'message_content_start')}
						<Label for={input.name}>
							{input.label}
							{#if input.required}
								<span class="text-red-500">*</span>
							{/if}
							{#if input.readOnly}
								<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
							{/if}
						</Label>
						{#if input.description}
							<p class="text-xs text-muted-foreground">
								{input.description}
							</p>
						{/if}
						{@const triggerStrings = Array.isArray(config[input.name]) ? config[input.name] : []}
						<div class="space-y-2">
							{#each triggerStrings as _, i}
								<div class="flex gap-2 items-center">
									<Input
										id="{input.name}-{i}"
										type="text"
										placeholder="Trigger string (case-insensitive)"
										value={triggerStrings[i] ?? ''}
										oninput={(e) => {
											const arr = [...(config[input.name] || [])];
											arr[i] = (e.target as HTMLInputElement).value;
											config[input.name] = arr;
											updateConfigValue(input.name, arr);
										}}
										class="flex-1"
									/>
									<Button
										type="button"
										variant="ghost"
										size="icon"
										class="h-9 w-9 shrink-0"
										onclick={() => {
											const arr = (config[input.name] || []).filter((_: unknown, j: number) => j !== i);
											config[input.name] = arr;
											updateConfigValue(input.name, arr);
										}}
										title="Remove"
									>
										<X class="h-4 w-4" />
									</Button>
								</div>
							{/each}
							<Button
								type="button"
								variant="outline"
								size="sm"
								onclick={() => {
									const arr = [...(Array.isArray(config[input.name]) ? config[input.name] : []), ''];
									config[input.name] = arr;
									updateConfigValue(input.name, arr);
								}}
							>
								Add trigger string
							</Button>
						</div>
					{:else if input.name === 'options' && node.data?.blockType === 'command_start'}
						<Label for={input.name}>
							{input.label}
							{#if input.required}
								<span class="text-red-500">*</span>
							{/if}
							{#if input.readOnly}
								<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
							{/if}
						</Label>
						
						{#if input.description}
							<p class="text-xs text-muted-foreground">
								{input.description}
							</p>
						{/if}
						<CommandOptionsEditor
							options={config[input.name] || []}
							onchange={(newOptions) => {
								config[input.name] = newOptions;
								updateConfigValue(input.name, newOptions);
							}}
						/>
					{:else if input.name === 'buttons' && input.type === 'array'}
						<Label for={input.name}>
							{input.label}
							{#if input.required}
								<span class="text-red-500">*</span>
							{/if}
							{#if input.readOnly}
								<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
							{/if}
						</Label>
						
						{#if input.description}
							<p class="text-xs text-muted-foreground">
								{input.description}
							</p>
						{/if}
						{#if Array.isArray(config[input.name])}
							<ButtonsEditor
								bind:buttons={config[input.name]}
								bind:availableWorkflows={availableWorkflows}
								onCreateWorkflow={async (buttonIndex) => {
									const button = config[input.name][buttonIndex];
									const componentMetadata = button ? { label: button.label || `Button ${buttonIndex + 1}` } : undefined;
									const snowflakeID = await createChildWorkflow('button', `button_${node.id}_${buttonIndex}`, buttonIndex, componentMetadata);
									if (snowflakeID && config[input.name] && config[input.name][buttonIndex]) {
										// Create a new array with updated button to ensure reactivity
										const updatedButtons = [...config[input.name]];
										updatedButtons[buttonIndex] = { ...updatedButtons[buttonIndex], workflow_id: snowflakeID };
										config[input.name] = updatedButtons;
										updateConfigValue(input.name, updatedButtons);
										// Force a small delay to ensure workflows list is updated
										await new Promise(resolve => setTimeout(resolve, 100));
									} else {
										console.error('[NodeConfigSidebar] Failed to create or set workflow ID:', { snowflakeID, buttonIndex, config: config[input.name] });
									}
								}}
							/>
						{/if}
					{:else if input.name === 'select_menu' && input.type === 'object'}
						<Label for={input.name}>
							{input.label}
							{#if input.required}
								<span class="text-red-500">*</span>
							{/if}
							{#if input.readOnly}
								<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
							{/if}
						</Label>
						
						{#if input.description}
							<p class="text-xs text-muted-foreground">
								{input.description}
							</p>
						{/if}
						{#if config[input.name] !== undefined}
							<SelectMenuEditor
								bind:selectMenu={config[input.name]}
								bind:availableWorkflows={availableWorkflows}
								onCreateWorkflow={async () => {
									const selectMenu = config[input.name];
									const componentMetadata = selectMenu ? { placeholder: selectMenu.placeholder || 'Select an option...' } : undefined;
									const snowflakeID = await createChildWorkflow('select_menu', `select_${node.id}`, undefined, componentMetadata);
									if (snowflakeID && config[input.name]) {
										// Create a new object to ensure reactivity
										config[input.name] = { ...config[input.name], workflow_id: snowflakeID };
										updateConfigValue(input.name, config[input.name]);
									}
								}}
							/>
						{/if}
					{:else if input.name === 'modal' && input.type === 'object'}
						<Label for={input.name}>
							{input.label}
							{#if input.required}
								<span class="text-red-500">*</span>
							{/if}
							{#if input.readOnly}
								<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
							{/if}
						</Label>
						
						{#if input.description}
							<p class="text-xs text-muted-foreground">
								{input.description}
							</p>
						{/if}
						{#if config[input.name] !== undefined}
							<ModalEditor
								bind:modal={config[input.name]}
								bind:availableWorkflows={availableWorkflows}
								bind:availableOutputs={availableOutputs}
								onCreateWorkflow={async () => {
									const modal = config[input.name];
									const componentMetadata = modal ? { title: modal.title || 'Modal' } : undefined;
									const snowflakeID = await createChildWorkflow('modal', `modal_${node.id}`, undefined, componentMetadata);
									if (snowflakeID && config[input.name]) {
										// Create a new object to ensure reactivity
										config[input.name] = { ...config[input.name], workflow_id: snowflakeID };
										updateConfigValue(input.name, config[input.name]);
									}
								}}
							/>
						{/if}
					{:else if input.editorKind === 'entity_picker'}
						<Label for={input.name}>
							{input.label}
							{#if input.required}
								<span class="text-red-500">*</span>
							{/if}
							{#if input.readOnly}
								<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
							{/if}
						</Label>

						{#if input.description}
							<p class="text-xs text-muted-foreground">
								{input.description}
							</p>
						{/if}

						{#if input.allowTemplate}
							<div class="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2">
								<div>
									<p class="text-sm font-medium">Use variable/template instead</p>
									<p class="text-xs text-muted-foreground">Switch to a raw value when this should come from an earlier block.</p>
								</div>
								<Switch
									checked={getTemplateMode(input)}
									disabled={input.readOnly}
									onCheckedChange={(checked) => {
										if (!input.readOnly) {
											setTemplateMode(input.name, checked ?? false);
										}
									}}
								/>
							</div>
						{/if}

						{#if getTemplateMode(input)}
							<TemplateEditor
								value={String(config[input.name] ?? input.default ?? '')}
								onchange={(value) => !input.readOnly && updateConfigValue(input.name, value)}
								readonly={input.readOnly}
								placeholder={getInputPlaceholder(input)}
								{availableOutputs}
							/>
						{:else}
							<WorkflowResourcePicker
								options={getInputOptions(input)}
								value={String(config[input.name] ?? '')}
								disabled={!!input.readOnly}
								placeholder={getPickerPlaceholder(input)}
								emptyLabel={
									workflowResourcesLoading
										? `Loading ${resourceTypeLabel(input.resourceType)}...`
										: input.emptyLabel || `No ${resourceTypeLabel(input.resourceType)} available`
								}
								searchPlaceholder={`Search ${resourceTypeLabel(input.resourceType)}...`}
								onchange={(value) => !input.readOnly && updateConfigValue(input.name, value)}
							/>
							{#if workflowResourcesError}
								<p class="text-xs text-destructive">{workflowResourcesError}</p>
							{:else if getUnknownSelectionLabel(input)}
								<p class="text-xs text-muted-foreground">
									This saved value is not in the live picker list. Switch to variable/template mode to edit it directly.
								</p>
							{/if}
						{/if}

						{#if input.helpText}
							<p class="text-xs text-muted-foreground">
								{input.helpText}
							</p>
						{:else if getInputHint(input)}
							<p class="text-xs text-muted-foreground">
								{getInputHint(input)}
							</p>
						{/if}
					{:else if input.editorKind === 'entity_multi_picker'}
						<Label for={input.name}>
							{input.label}
							{#if input.required}
								<span class="text-red-500">*</span>
							{/if}
							{#if input.readOnly}
								<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
							{/if}
						</Label>

						{#if input.description}
							<p class="text-xs text-muted-foreground">
								{input.description}
							</p>
						{/if}

						{#if input.allowTemplate}
							<div class="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2">
								<div>
									<p class="text-sm font-medium">Use variable/template instead</p>
									<p class="text-xs text-muted-foreground">Use one ID or template per line when this list should be dynamic.</p>
								</div>
								<Switch
									checked={getTemplateMode(input)}
									disabled={input.readOnly}
									onCheckedChange={(checked) => {
										if (!input.readOnly) {
											setTemplateMode(input.name, checked ?? false);
										}
									}}
								/>
							</div>
						{/if}

						{#if getTemplateMode(input)}
							<Textarea
								value={getMultiValueText(config[input.name])}
								disabled={input.readOnly}
								rows={5}
								placeholder="One value per line"
								oninput={(event) => {
									if (!input.readOnly) {
										updateConfigValue(input.name, parseMultiValueText(event.currentTarget.value));
									}
								}}
							/>
							<p class="text-xs text-muted-foreground">
								Example: one member ID per line, or a template like {'{{some_list_item}}'} from an earlier block.
							</p>
						{:else}
							<RoleMultiSelect
								options={getInputOptions(input)}
								bind:selectedValues={config[input.name]}
								disabled={!!input.readOnly}
								placeholder={input.placeholder || `Select ${resourceTypeLabel(input.resourceType)}...`}
								itemLabel={resourceTypeLabel(input.resourceType)}
								searchPlaceholder={`Search ${resourceTypeLabel(input.resourceType)}...`}
								hideSelectedBadges={false}
							/>
							{#if workflowResourcesError}
								<p class="text-xs text-destructive">{workflowResourcesError}</p>
							{:else if getUnknownSelectionLabel(input)}
								<p class="text-xs text-muted-foreground">
									Some saved values are not in the live picker list. Switch to variable/template mode to edit them directly.
								</p>
							{/if}
						{/if}
					{:else if input.editorKind === 'message_ref'}
						<Label for={input.name}>
							{input.label}
							{#if input.required}
								<span class="text-red-500">*</span>
							{/if}
							{#if input.readOnly}
								<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
							{/if}
						</Label>

						{#if input.description}
							<p class="text-xs text-muted-foreground">
								{input.description}
							</p>
						{/if}

						{#if input.allowTemplate}
							<div class="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2">
								<div>
									<p class="text-sm font-medium">Use variable/template instead</p>
									<p class="text-xs text-muted-foreground">Turn this on when the message should come from a previous block.</p>
								</div>
								<Switch
									checked={getTemplateMode(input)}
									disabled={input.readOnly}
									onCheckedChange={(checked) => {
										if (!input.readOnly) {
											setTemplateMode(input.name, checked ?? false);
										}
									}}
								/>
							</div>
						{/if}

						{#if getTemplateMode(input)}
							<TemplateEditor
								value={String(config[input.name] ?? input.default ?? '')}
								onchange={(value) => !input.readOnly && updateConfigValue(input.name, value)}
								readonly={input.readOnly}
								placeholder={getInputPlaceholder(input)}
								{availableOutputs}
							/>
						{:else}
							<Input
								id={input.name}
								type="text"
								value={String(config[input.name] ?? input.default ?? '')}
								placeholder={getInputPlaceholder(input)}
								disabled={input.readOnly}
								oninput={(event) => !input.readOnly && updateConfigValue(input.name, event.currentTarget.value)}
							/>
							<div class="rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
								Paste a Discord message link or message ID. If you leave this blank and the block is using the current workflow message, the dry run will use the scenario message you choose.
							</div>
						{/if}

						{#if getInputHint(input)}
							<p class="text-xs text-muted-foreground">
								{getInputHint(input)}
							</p>
						{/if}
					{:else if input.options}
						<Label for={input.name}>
							{input.label}
							{#if input.required}
								<span class="text-red-500">*</span>
							{/if}
							{#if input.readOnly}
								<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
							{/if}
						</Label>
						
						{#if input.description}
							<p class="text-xs text-muted-foreground">
								{input.description}
							</p>
						{/if}
						<select
							id={input.name}
							value={config[input.name] || input.default || ''}
							onchange={(e) => !input.readOnly && updateConfigValue(input.name, e.currentTarget.value)}
							disabled={input.readOnly}
							class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
						>
							<option value="">Select {input.label}</option>
							{#each input.options as option}
								<option value={String(option.value)}>
									{option.label}
								</option>
							{/each}
						</select>
					{:else if input.type === 'template'}
						<Label for={input.name}>
							{input.label}
							{#if input.required}
								<span class="text-red-500">*</span>
							{/if}
							{#if input.readOnly}
								<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
							{/if}
						</Label>
						
						{#if input.description}
							<p class="text-xs text-muted-foreground">
								{input.description}
							</p>
						{/if}
						
						{#if node.data?.blockType === 'for_loop' && input.name === 'collection'}
							<div class="text-xs text-muted-foreground bg-muted/50 border border-border rounded p-2 mb-2">
								<p class="font-medium mb-1">Inside the loop subgraph, use:</p>
								<ul class="list-disc list-inside space-y-0.5">
									<li><code class="bg-background px-1 rounded">loop.item</code> - Current item</li>
									<li><code class="bg-background px-1 rounded">loop.index</code> - Position (1-based)</li>
									<li><code class="bg-background px-1 rounded">loop.index0</code> - Position (0-based)</li>
									<li><code class="bg-background px-1 rounded">loop.first</code> / <code class="bg-background px-1 rounded">loop.last</code> - Position flags</li>
									<li><code class="bg-background px-1 rounded">loop.length</code> - Total count</li>
								</ul>
							</div>
						{/if}
						
						<TemplateEditor
							value={config[input.name] || input.default || ''}
							onchange={(value) => !input.readOnly && updateConfigValue(input.name, value)}
							readonly={input.readOnly}
							placeholder={getTemplatePlaceholder(input)}
							{availableOutputs}
						/>
						{#if getInputHint(input)}
							<p class="text-xs text-muted-foreground">
								{getInputHint(input)}
							</p>
						{/if}
					{:else if input.type === 'string' || input.type === 'number'}
						<Label for={input.name}>
							{input.label}
							{#if input.required}
								<span class="text-red-500">*</span>
							{/if}
							{#if input.readOnly}
								<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
							{/if}
						</Label>
						
						{#if input.description}
							<p class="text-xs text-muted-foreground">
								{input.description}
							</p>
						{/if}
						<Input
							id={input.name}
							type={input.type === 'number' ? 'number' : 'text'}
							value={config[input.name] || input.default || ''}
							oninput={(e) => !input.readOnly && updateConfigValue(input.name, e.currentTarget.value)}
							disabled={input.readOnly}
							class={input.readOnly ? 'bg-muted cursor-not-allowed' : ''}
							onfocus={(e) => {
								if (!input.readOnly) {
									setFocusedField({
										element: e.currentTarget,
										insert: (variable: string) => {
											const start = e.currentTarget.selectionStart || 0;
											const end = e.currentTarget.selectionEnd || 0;
											const current = e.currentTarget.value;
											const newValue = current.substring(0, start) + variable + current.substring(end);
											updateConfigValue(input.name, newValue);
											setTimeout(() => {
												e.currentTarget.focus();
												e.currentTarget.setSelectionRange(start + variable.length, start + variable.length);
											}, 0);
										}
									});
								}
							}}
							onblur={() => {
								setTimeout(() => setFocusedField(null), 200);
							}}
						/>
					{:else if input.type === 'boolean'}
						<div class="flex items-center justify-between space-x-2">
							<div class="space-y-0.5 flex-1">
								<Label for={input.name} class="cursor-pointer">
									{input.label}
									{#if input.required}
										<span class="text-red-500">*</span>
									{/if}
									{#if input.readOnly}
										<span class="text-xs text-muted-foreground ml-2">(read-only)</span>
									{/if}
								</Label>
								{#if input.description}
									<p class="text-xs text-muted-foreground">
										{input.description}
									</p>
								{/if}
							</div>
							{#key config[input.name]}
								<Switch
									id={input.name}
									checked={config[input.name] ?? input.default ?? false}
									disabled={input.readOnly}
									onCheckedChange={(checked) => {
										if (!input.readOnly) {
											updateConfigValue(input.name, checked ?? false);
										}
									}}
								/>
							{/key}
						</div>
					{:else}
						<Input
							id={input.name}
							value={config[input.name] || input.default || ''}
							oninput={(e) => !input.readOnly && updateConfigValue(input.name, e.currentTarget.value)}
							disabled={input.readOnly}
							class={input.readOnly ? 'bg-muted cursor-not-allowed' : ''}
							onfocus={(e) => {
								if (!input.readOnly) {
									setFocusedField({
										element: e.currentTarget,
										insert: (variable: string) => {
											const start = e.currentTarget.selectionStart || 0;
											const end = e.currentTarget.selectionEnd || 0;
											const current = e.currentTarget.value;
											const newValue = current.substring(0, start) + variable + current.substring(end);
											updateConfigValue(input.name, newValue);
											setTimeout(() => {
												e.currentTarget.focus();
												e.currentTarget.setSelectionRange(start + variable.length, start + variable.length);
											}, 0);
										}
									});
								}
							}}
							onblur={() => {
								setTimeout(() => setFocusedField(null), 200);
							}}
						/>
					{/if}
				</div>
			{/each}
			{/if}
		{:else}
			<p class="text-red-500">Unknown block type: {node.data?.blockType}</p>
		{/if}
	</div>

	<!-- Footer -->
	<div class="p-4 border-t border-border flex gap-2">
		<Button onclick={handleSave} class="flex-1">
			Save
		</Button>
		<Button
			variant="destructive"
			onclick={handleDelete}
		>
			Delete
		</Button>
	</div>
</div>

<!-- Message Template Modal -->
{#if isMessageTemplateBlock}
	<Dialog.Root bind:open={showEmbedModal}>
		<Dialog.Content class="!max-w-6xl !max-h-[90vh] overflow-y-auto">
			<Dialog.Header>
				<Dialog.Title>{node.data?.blockType === 'create_ticket' ? 'Edit Ticket Opener Override' : 'Edit Message Template'}</Dialog.Title>
			</Dialog.Header>
			
			<div class="py-4">
				<MessageEditor
					bind:message={messageTemplateData}
					{availableOutputs}
					serverId={resolvedServerId}
					showLibraryInsert={true}
					libraryItems={messageLibraryItems}
					onInsertLibrary={(item) => {
						messageTemplateData = normalizeMessageTemplate(item);
					}}
				/>
			</div>
			
			<Dialog.Footer>
				<Button onclick={() => showEmbedModal = false}>
					Done
				</Button>
			</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Root>
{/if}

<!-- Modal Editor Dialog -->
{#if isReplyModalBlock}
	<Dialog.Root bind:open={showModalEditor}>
		<Dialog.Content class="!max-w-6xl !max-h-[90vh] overflow-y-auto">
			<Dialog.Header>
				<Dialog.Title>Edit Modal</Dialog.Title>
			</Dialog.Header>
			
			<div class="py-4">
				<ModalEditor
					bind:modal={modalData}
					bind:availableWorkflows={availableWorkflows}
					bind:availableOutputs={availableOutputs}
					onCreateWorkflow={async () => {
						if (modalData) {
							const componentMetadata = { title: modalData.title || 'Modal' };
							const childWorkflowId = await createChildWorkflow('modal', `modal_${node.id}`, undefined, componentMetadata);
							if (childWorkflowId && modalData) {
								modalData = { ...modalData, workflow_id: childWorkflowId };
							}
						}
					}}
				/>
			</div>
			
			<Dialog.Footer>
				<Button onclick={() => showModalEditor = false}>
					Done
				</Button>
			</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Root>
{/if}
<!-- Poll Editor Dialog -->
{#if isPollBlock}
	<Dialog.Root bind:open={showPollEditor}>
		<Dialog.Content class="!max-w-6xl !max-h-[90vh] overflow-y-auto">
			<Dialog.Header>
				<Dialog.Title>Edit Poll</Dialog.Title>
			</Dialog.Header>
			
			<div class="py-4">
				<PollEditor
					bind:poll={pollData}
					{availableOutputs}
				/>
			</div>
			
			<Dialog.Footer>
				<Button onclick={() => showPollEditor = false}>
					Done
				</Button>
			</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Root>
{/if}
