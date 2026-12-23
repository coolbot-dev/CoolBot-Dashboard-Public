import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

/** Same keys as GlobalAiPromptDefaults in the bot – ensures we always show all prompts even if API fails. */
const KNOWN_PROMPT_KEYS = [
	'analytics',
	'kb_draft',
	'kb_summarize',
	'kb_suggested_tags',
	'kb_article_title',
	'summarize_conversation',
	'legacy_chat',
	'legacy_answer',
	'legacy_code',
	'mention_reply',
	'default_fallback',
	'admin_channel_agent',
	'rag_query_rewrite'
];

export const load: PageServerLoad = async ({ fetch, locals, cookies }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		return { prompts: buildPromptsMap({}), ragRewriteModel: '' };
	}

	try {
		const [promptsRes, configRes] = await Promise.all([
			apiFetch(fetch, '/owner/ai-prompts', session, { method: 'GET' }, cookies),
			apiFetch(fetch, '/owner/ai-config/rag-rewrite-model', session, { method: 'GET' }, cookies)
		]);
		const promptsData = await ApiResponseHandler.handleResponse(promptsRes);
		const apiPrompts = (promptsData as { prompts?: Record<string, string> })?.prompts ?? {};
		let ragRewriteModel = '';
		try {
			const configData = await ApiResponseHandler.handleResponse(configRes);
			ragRewriteModel = (configData as { modelId?: string })?.modelId ?? '';
		} catch {
			// optional; default shown in UI
		}
		return { prompts: buildPromptsMap(apiPrompts), ragRewriteModel };
	} catch (e) {
		console.error('Failed to load global AI prompts:', e);
		return { prompts: buildPromptsMap({}), ragRewriteModel: '', loadError: e instanceof Error ? e.message : 'Failed to load' };
	}
};

/** Merge API response with known keys so we always have every default prompt (editable); missing = use empty. */
function buildPromptsMap(apiPrompts: Record<string, string>): Record<string, string> {
	const out: Record<string, string> = {};
	for (const key of KNOWN_PROMPT_KEYS) {
		out[key] = apiPrompts[key] ?? '';
	}
	for (const [k, v] of Object.entries(apiPrompts)) {
		if (!(k in out)) out[k] = v;
	}
	return out;
}

export const actions: Actions = {
	updatePrompt: async ({ request, fetch, locals, cookies }) => {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return fail(401, { error: 'Unauthorized' });
		}

		const formData = await request.formData();
		const key = (formData.get('key') as string)?.trim();
		const content = (formData.get('content') as string) ?? '';

		if (!key) {
			return fail(400, { error: 'Prompt key required' });
		}

		try {
			const response = await apiFetch(
				fetch,
				`/owner/ai-prompts/${encodeURIComponent(key)}`,
				session,
				{
					method: 'PUT',
					body: JSON.stringify({ content })
				},
				cookies
			);
			await ApiResponseHandler.handleResponse(response);
			return { success: true, message: 'Prompt updated' };
		} catch (e) {
			return fail(400, {
				error: e instanceof Error ? e.message : 'Failed to update prompt'
			});
		}
	},

	resetPrompt: async ({ request, fetch, locals, cookies }) => {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return fail(401, { error: 'Unauthorized' });
		}

		const formData = await request.formData();
		const key = (formData.get('key') as string)?.trim();

		if (!key) {
			return fail(400, { error: 'Prompt key required' });
		}

		try {
			const response = await apiFetch(
				fetch,
				`/owner/ai-prompts/${encodeURIComponent(key)}`,
				session,
				{ method: 'DELETE' },
				cookies
			);
			await ApiResponseHandler.handleResponse(response);
			return { success: true, message: 'Prompt reset to default' };
		} catch (e) {
			return fail(400, {
				error: e instanceof Error ? e.message : 'Failed to reset prompt'
			});
		}
	},

	updateRagRewriteModel: async ({ request, fetch, locals, cookies }) => {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return fail(401, { error: 'Unauthorized' });
		}

		const formData = await request.formData();
		const modelId = (formData.get('modelId') as string)?.trim() ?? '';

		try {
			await apiFetch(
				fetch,
				'/owner/ai-config/rag-rewrite-model',
				session,
				{
					method: 'PUT',
					body: JSON.stringify({ modelId })
				},
				cookies
			);
			return { success: true, message: 'RAG rewrite model updated' };
		} catch (e) {
			return fail(400, {
				error: e instanceof Error ? e.message : 'Failed to update RAG rewrite model'
			});
		}
	}
};
