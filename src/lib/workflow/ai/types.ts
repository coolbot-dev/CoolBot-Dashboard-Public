import type { Workflow, WorkflowNode, WorkflowEdge } from '$lib/types/workflow';
import type { BlockDefinition } from '$lib/types/blockDefinition';

export interface AIMessage {
	role: 'system' | 'user' | 'assistant' | 'tool';
	content: string;
	tool_call_id?: string; // Used internally, converted to toolCallId for OpenRouter
	name?: string;
	// Store tool calls for assistant messages (needed for Claude format)
	toolCalls?: Array<{
		id: string;
		type: string;
		function: {
			name: string;
			arguments: string;
		};
	}>;
}

export interface FunctionCall {
	name: string;
	arguments: string; // JSON string
}

export interface FunctionResult {
	success: boolean;
	result?: any;
	error?: string;
}

export interface WorkflowAgentRequest {
	guildId: string;
	messages: AIMessage[];
	currentWorkflow?: Workflow;
	blockDefinitions: BlockDefinition[];
	stream?: boolean; // Request streaming response
}

export interface WorkflowAgentResponse {
	success: boolean;
	workflow?: Workflow;
	message?: string;
	error?: string;
	functionCalls?: Array<{
		name: string;
		args: any;
		result: FunctionResult;
	}>;
}

export interface ValidationResult {
	valid: boolean;
	errors: string[];
}
