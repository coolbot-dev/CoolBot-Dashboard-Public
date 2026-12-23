import { HTTPClient, OpenRouter } from '@openrouter/sdk';
import { apiFetch } from './apiClient';
import { areAiFeaturesEnabled } from './aiKillSwitch';

export function guildOpenRouter(
	guildId: string,
	feature: 'workflow_ai' | 'rag_chat',
	session: { user?: { id?: string } },
	signal: AbortSignal
): OpenRouter {
	const query = new URLSearchParams({ guild: guildId, feature, guildKeyOnly: String(!areAiFeaturesEnabled()) });
	return new OpenRouter({
		apiKey: 'coolbot-proxy',
		timeoutMs: 125_000,
		httpClient: new HTTPClient({
			fetcher: async (input, init) => {
				const request = new Request(input, init);
				return apiFetch(fetch, `/guilds/ai/chat-completion?${query}`, session, {
					method: 'POST',
					body: await request.text(),
					signal: AbortSignal.any([signal, request.signal])
				});
			}
		})
	});
}
