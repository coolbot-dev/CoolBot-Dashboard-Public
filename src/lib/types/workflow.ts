export interface Workflow {
	snowflakeID: string;
	guildId: string;
	name: string;
	description: string;
	type: 'SLASH_COMMAND' | 'BUTTON_HANDLER' | 'MODAL_HANDLER' | 'SELECT_HANDLER' | 'CONTEXT_MENU' | 'SCHEDULED' | 'MESSAGE_CONTENT' | 'GUILD_MEMBER_JOIN' | 'ROSTER_EVENT';
	nodes: WorkflowNode[];
	edges: WorkflowEdge[];
	requiredRoles: string[];
	ignoreMemberPermissions?: boolean;
	default_member_permissions?: string[];
	createdBy: string;
	createdAt: number;
	updatedAt: number;
	isActive: boolean;
	version: number;
	parentWorkflowId?: string;
	componentId?: string;
	componentType?: string;
}

export interface WorkflowCommandChoice {
	label: string;
	value: string | number;
}

export interface WorkflowCommandOption {
	name: string;
	type: string;
	description: string;
	required?: boolean;
	choices?: WorkflowCommandChoice[];
	min?: number | null;
	max?: number | null;
	channel_types?: string[];
}

export interface WorkflowNode {
	id: string;
	type: string;
	blockType?: string;
	data: Record<string, any>;
	position?: { x: number; y: number };
	subgraph?: WorkflowGraph;
}

export interface WorkflowEdge {
	id: string;
	source: string;
	target: string;
	sourceHandle?: string;
	targetHandle?: string;
	type: 'flow' | 'data';
}

export interface WorkflowGraph {
	nodes: WorkflowNode[];
	edges: WorkflowEdge[];
}

export interface GlobalVariable {
	variableId: string;
	guildId: string;
	name: string;
	value: any;
	createdBy: string;
	createdAt: number;
	updatedAt: number;
}

export interface WorkflowExecutionLog {
	executionId: string;
	snowflakeID: string;
	guildId: string;
	triggeredBy: string;
	triggeredAt: number;
	status: 'SUCCESS' | 'ERROR' | 'TIMEOUT';
	executionTimeMs: number;
	blockLogs: BlockExecutionLog[];
	error?: ErrorDetails;
}

export interface BlockExecutionLog {
	blockId: string;
	blockType: string;
	inputs: Record<string, any>;
	outputs: Record<string, any>;
	templateRenderings?: Record<string, TemplateRendering>;
	executionContext?: ExecutionContext;
	executionTimeMs: number;
	error?: string;
}

export interface TemplateRendering {
	raw: string;
	rendered: string;
}

export interface ExecutionContext {
	user?: Record<string, any>;
	guild?: Record<string, any>;
	channel?: Record<string, any>;
	workflowVariables?: Record<string, any>;
	globalVariables?: Record<string, any>;
	nodeOutputs?: Record<string, any>;
	loopState?: Record<string, any>;
}

export interface ErrorDetails {
	message: string;
	stackTrace?: string;
	blockId?: string;
	blockType?: string;
}

export interface WorkflowVersion {
	versionId: string;
	snowflakeID: string;
	version: number;
	workflowData: Workflow;
	createdAt: number;
	createdBy: string;
}

export interface WorkflowTracePreview {
	kind?: string;
	type?: string;
	title?: string;
	summary?: string;
	details?: Record<string, any>;
	description?: string;
	[key: string]: any;
}

export interface WorkflowExecutionTrace {
	dryRun: boolean;
	valid: boolean;
	validationErrors: string[];
	validationWarnings: string[];
	blockingIssues: string[];
	executedNodeIds: string[];
	workflowVariables?: Record<string, any>;
	globalVariables?: Record<string, any>;
	nodeOutputs?: Record<string, any>;
	sideEffectPreviews: WorkflowTracePreview[];
	simulatedSideEffects?: WorkflowTracePreview[];
	liveReads?: WorkflowTracePreview[];
	warnings: string[];
	stopped: boolean;
	stopMessage?: string | null;
	executionLog?: WorkflowExecutionLog;
	error?: ErrorDetails;
}
