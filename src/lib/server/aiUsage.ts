import type { apiFetch as apiFetchType } from '$lib/server/apiClient';

type OpenRouterUsageLike = {
	prompt_tokens?: number;
	completion_tokens?: number;
	total_tokens?: number;
	promptTokens?: number;
	completionTokens?: number;
	totalTokens?: number;
};

export interface NormalizedAiUsage {
	inputTokens: number;
	outputTokens: number;
	totalTokens: number;
}

export function extractAiUsage(response: unknown): NormalizedAiUsage | null {
	const record = response && typeof response === 'object' ? (response as Record<string, any>) : null;
	if (!record) {
		return null;
	}

	let usage: OpenRouterUsageLike | undefined = record.usage;
	if (!usage && record.data && typeof record.data === 'object') {
		usage = (record.data as Record<string, any>).usage;
	}
	if (!usage) {
		usage = {
			prompt_tokens: record.prompt_tokens,
			completion_tokens: record.completion_tokens,
			total_tokens: record.total_tokens
		};
	}

	const promptTokens = Number(usage?.prompt_tokens ?? usage?.promptTokens ?? 0);
	const completionTokens = Number(usage?.completion_tokens ?? usage?.completionTokens ?? 0);
	const totalTokens = Number(
		usage?.total_tokens ?? usage?.totalTokens ?? promptTokens + completionTokens
	);

	if (totalTokens <= 0 && promptTokens <= 0 && completionTokens <= 0) {
		return null;
	}

	return {
		inputTokens: promptTokens > 0 ? promptTokens : Math.floor(totalTokens * 0.7),
		outputTokens: completionTokens > 0 ? completionTokens : Math.floor(totalTokens * 0.3),
		totalTokens
	};
}

export async function trackAiUsage(
	apiFetch: typeof apiFetchType,
	fetchImpl: typeof fetch,
	session: { user?: { id?: string | null } } | null | undefined,
	cookies: unknown,
	input: {
		guildId: string;
		feature: string;
		model: string;
		requestId?: string | null;
		usage: NormalizedAiUsage;
	}
): Promise<Response> {
	return apiFetch(
		fetchImpl,
		`/guilds/ai/usage/track`,
		session,
		{
			method: 'POST',
			extraHeaders: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				guildId: input.guildId,
				userId: session?.user?.id ?? null,
				feature: input.feature,
				model: input.model,
				inputTokens: input.usage.inputTokens,
				outputTokens: input.usage.outputTokens,
				requestId: input.requestId ?? undefined
			})
		},
		cookies
	);
}
