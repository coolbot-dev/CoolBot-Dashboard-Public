import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendMock = vi.fn();
const apiFetchMock = vi.fn();

vi.mock('@openrouter/sdk', () => ({
	OpenRouter: class OpenRouterMock {
		chat = { send: sendMock };
	}
}));

vi.mock('$lib/server/apiClient', () => ({
	apiFetch: apiFetchMock
}));

vi.mock('$lib/workflow/ai/workflowAgentPrompt', () => ({
	buildSystemPrompt: vi.fn(() => 'system prompt')
}));

vi.mock('$lib/workflow/ai/functionSchemas', () => ({
	getWorkflowFunctionSchemas: vi.fn(() => [])
}));

vi.mock('$lib/workflow/ai/functionExecutor', () => ({
	executeFunctionCall: vi.fn(),
	validateWorkflow: vi.fn(() => ({ valid: true, errors: [] }))
}));

async function loadRoute() {
	vi.resetModules();
	const route = await import('./+server');
	return route.POST;
}

describe('/api/workflows/ai', () => {
	beforeEach(() => {
		sendMock.mockReset();
		apiFetchMock.mockReset();
		vi.restoreAllMocks();
		vi.stubEnv('OPENROUTER_API_KEY', 'or-key');
		apiFetchMock
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ data: { aiFeatureEnabled: true, useCustomApiKey: false } })
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ ok: true })
			});
		sendMock.mockResolvedValue({
			id: 'resp_123',
			usage: { prompt_tokens: 100, completion_tokens: 25, total_tokens: 125 },
			choices: [
				{
					message: {
						content: 'Workflow created',
						toolCalls: []
					}
				}
			]
		});
	});

	it('does not log the full provider response on success', async () => {
		const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
		const POST = await loadRoute();

		const response = await POST({
			request: new Request('https://dashboard.test/api/workflows/ai', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					guildId: 'guild-1',
					messages: [{ role: 'user', content: 'Create a welcome workflow' }],
					currentWorkflow: null,
					blockDefinitions: [],
					stream: false
				})
			}),
			locals: {
				getSession: vi.fn().mockResolvedValue({ user: { id: 'user-1' } })
			},
			cookies: {}
		} as never);

		expect(response.status).toBe(200);
		expect(
			consoleLogSpy.mock.calls.some(
				(call) => typeof call[0] === 'string' && call[0].includes('[WorkflowAI] OpenRouter response:')
			)
		).toBe(false);
	});
});
