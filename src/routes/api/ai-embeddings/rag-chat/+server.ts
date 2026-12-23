import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { guildOpenRouter } from '$lib/server/guildOpenRouter';
import { apiFetch } from '$lib/server/apiClient';
import { aiDisabledResponse, areAiFeaturesEnabled, backendAiDisabledResponse } from '$lib/server/aiKillSwitch';

const FALLBACK_MODEL = 'google/gemini-3-flash-preview';

function resolveOpenRouterModel(aiConfig: any): string {
	const defaultId = aiConfig?.defaultModel;
	const available = aiConfig?.availableModels;
	if (!defaultId || !available) return FALLBACK_MODEL;
	const entry = available[defaultId] ?? Object.values(available as Record<string, { id?: string; openRouterId?: string }>).find((m: any) => m.id === defaultId);
	return (entry as any)?.openRouterId ?? (entry as any)?.id ?? FALLBACK_MODEL;
}

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const body = await request.json();
		const { guildId, messages } = body as { guildId: string; messages: Array<{ role: string; content: string }> };

		if (!guildId || !messages || !Array.isArray(messages) || messages.length === 0) {
			return json({ error: 'Missing guildId or messages' }, { status: 400 });
		}

		const lastUserMessage = [...messages].reverse().find((m: any) => m.role === 'user');
		const query = lastUserMessage?.content?.trim();
		if (!query) {
			return json({ error: 'No user message to respond to' }, { status: 400 });
		}

		// 1) Fetch AI config for enablement and model resolution
		const aiConfigResponse = await apiFetch(
			fetch,
			`/guilds/ai/config?guild=${encodeURIComponent(guildId)}`,
			session,
			{},
			cookies
		);
		if (!aiConfigResponse.ok) {
			const aiConfigError = await aiConfigResponse.json().catch(() => ({}));
			return json(
				{ error: aiConfigError?.error || aiConfigError?.message || 'Failed to fetch AI configuration.' },
				{ status: aiConfigResponse.status }
			);
		}
		const aiConfigData = await aiConfigResponse.json();
		const aiConfig = aiConfigData.data || aiConfigData;
		if (!areAiFeaturesEnabled() && aiConfig?.byokEnabled !== true) return aiDisabledResponse();
		if (aiConfig?.globalAiDisabled === true) {
			return backendAiDisabledResponse(aiConfig);
		}
		if (!aiConfig?.aiFeatureEnabled) {
			return json({ error: 'AI is not enabled for this server.', code: 'AI_NOT_ENABLED' }, { status: 403 });
		}
		const model = resolveOpenRouterModel(aiConfig);

		// 2) RAG: vector search for context (same as test-search)
		let ragResults: string[] = [];
		try {
			const searchPath = `/guilds/ai/embeddings/test-search?guild=${encodeURIComponent(guildId)}&query=${encodeURIComponent(query)}`;
			const searchRes = await apiFetch(fetch, searchPath, session, {}, cookies);
			if (searchRes.ok) {
				const searchData = await searchRes.json();
				const data = searchData.data ?? searchData;
				ragResults = Array.isArray(data?.results) ? data.results : [];
			}
		} catch (e) {
			console.warn('[RAG Chat] Vector search failed, continuing without context:', e);
		}

		const ragContextBlock =
			ragResults.length > 0
				? `Use the following context from this server's indexed messages (RAG) to answer. Ignore or downplay any details in the context that do not seem relevant to the user's question. If the context does not contain relevant information, say so.\n\nContext:\n${ragResults.map((r, i) => `[${i + 1}] ${r}`).join('\n\n')}`
				: 'No RAG context was found for this query (embedding channels may be empty or the query did not match). Answer from general knowledge if appropriate.';

		const systemPrompt = `You are a helpful assistant for a Discord server. You have access to retrieved context from the server's indexed messages (RAG). ${ragContextBlock}\n\nAnswer concisely and helpfully.`;

		// 3) Build messages for OpenRouter (system + conversation)
		const openRouterMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
			{ role: 'system', content: systemPrompt },
			...messages
				.filter((m: any) => m.role === 'user' || m.role === 'assistant')
				.map((m: any) => ({
					role: m.role as 'user' | 'assistant',
					content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? '')
				}))
		];

		const openrouter = guildOpenRouter(guildId, 'rag_chat', session, request.signal);
		const chatRequest = {
			model,
			messages: openRouterMessages,
			temperature: 0.5,
			maxTokens: 2000,
			stream: false
		} satisfies Parameters<typeof openrouter.chat.send>[0] & { stream: false };
		const response = await openrouter.chat.send(chatRequest);

		const choices = (response as any).choices ?? [];
		const message = choices[0]?.message;
		const content = message?.content ?? (Array.isArray(message?.content) ? message.content.map((c: any) => c.text ?? c).join('') : '');
		const reply = typeof content === 'string' ? content : JSON.stringify(content ?? '');

		return json({
			success: true,
			message: reply,
			ragContext: ragResults
		});
	} catch (err: any) {
		console.error('[RAG Chat] Error:', err);
		return json(
			{ error: err?.message ?? 'RAG chat request failed' },
			{ status: 500 }
		);
	}
};
