import { writable } from 'svelte/store';
import type { Workflow, GlobalVariable, WorkflowExecutionLog } from '$lib/types/workflow';

export const currentWorkflow = writable<Workflow | null>(null);
export const workflows = writable<Workflow[]>([]);
export const globalVariables = writable<GlobalVariable[]>([]);
export const executionLogs = writable<WorkflowExecutionLog[]>([]);

export async function fetchWorkflows(serverId: string, token: string): Promise<Workflow[]> {
	const response = await fetch(`/api/v2/workflows/byguild/${serverId}`, {
		headers: {
			'Authorization': `Bearer ${token}`
		}
	});

	if (!response.ok) {
		throw new Error('Failed to fetch workflows');
	}

	const data = await response.json();
	return data.data || [];
}

export async function fetchWorkflow(snowflakeID: string, token: string): Promise<Workflow> {
	const response = await fetch(`/api/v2/workflows/${snowflakeID}`, {
		headers: {
			'Authorization': `Bearer ${token}`
		}
	});

	if (!response.ok) {
		throw new Error('Failed to fetch workflow');
	}

	const data = await response.json();
	return data.data;
}

export async function saveWorkflow(workflow: Workflow, token: string): Promise<Workflow> {
	const url = workflow.snowflakeID
		? `/api/v2/workflows/${workflow.snowflakeID}`
		: '/api/v2/workflows';
	const method = workflow.snowflakeID ? 'POST' : 'POST';

	const response = await fetch(url, {
		method,
		headers: {
			'Content-Type': 'application/json',
			'Authorization': `Bearer ${token}`
		},
		body: JSON.stringify(workflow)
	});

	if (!response.ok) {
		const error = await response.json();
		throw new Error(error.message || 'Failed to save workflow');
	}

	const data = await response.json();
	return data.data;
}

export async function deleteWorkflow(snowflakeID: string, token: string): Promise<void> {
	const response = await fetch(`/api/v2/workflows/${snowflakeID}`, {
		method: 'DELETE',
		headers: {
			'Authorization': `Bearer ${token}`
		}
	});

	if (!response.ok) {
		throw new Error('Failed to delete workflow');
	}
}

export async function fetchGlobalVariables(serverId: string, token: string): Promise<GlobalVariable[]> {
	const response = await fetch(`/api/v2/variables/byguild/${serverId}`, {
		headers: {
			'Authorization': `Bearer ${token}`
		}
	});

	if (!response.ok) {
		throw new Error('Failed to fetch global variables');
	}

	const data = await response.json();
	return data.data || [];
}

export async function fetchExecutionLogs(snowflakeID: string, token: string): Promise<WorkflowExecutionLog[]> {
	const response = await fetch(`/api/v2/workflows/${snowflakeID}/logs`, {
		headers: {
			'Authorization': `Bearer ${token}`
		}
	});

	if (!response.ok) {
		throw new Error('Failed to fetch execution logs');
	}

	const data = await response.json();
	return data.data || [];
}

