/**
 * Block definition types that match the backend WorkflowBlockDefinition structure
 */

export interface BlockInput {
	name: string;
	type: string;
	label: string;
	description: string;
	required: boolean;
	readOnly?: boolean;
	default?: any;
	options?: BlockOption[];
	advanced?: boolean;
	audience?: 'basic' | 'advanced' | string;
	dependsOn?: string;
	guildOnly?: boolean;
	destructive?: boolean;
	editorKind?:
		| 'template'
		| 'text'
		| 'number'
		| 'toggle'
		| 'select'
		| 'multi_select'
		| 'chips'
		| 'entity_picker'
		| 'entity_multi_picker'
		| 'message_ref'
		| 'message_composer'
		| 'modal_editor'
		| 'poll_editor'
		| 'command_options'
		| string;
	resourceType?:
		| 'channel'
		| 'text_channel'
		| 'voice_channel'
		| 'category_channel'
		| 'role'
		| 'user'
		| 'member'
		| 'ticket_category'
		| 'workflow'
		| string;
	allowTemplate?: boolean;
	optionSource?: string;
	multiValue?: boolean;
	placeholder?: string;
	helpText?: string;
	emptyLabel?: string;
	requiredUserPermissions?: string[];
	requiredBotPermissions?: string[];
	featureDependencies?: string[];
}

export interface BlockOutput {
	name: string;
	type: string;
	label: string;
}

export interface BlockOption {
	label: string;
	value: any;
}

export interface BlockDefinition {
	id: string;
	name: string;
	label: string;
	category: string;
	description: string;
	color: string;
	inputs: BlockInput[];
	outputs: BlockOutput[];
	advanced?: boolean;
	audience?: 'basic' | 'advanced' | string;
	guildOnly?: boolean;
	destructive?: boolean;
	requiredUserPermissions?: string[];
	requiredBotPermissions?: string[];
	featureDependencies?: string[];
}
