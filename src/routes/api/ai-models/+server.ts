import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';

export interface AIModel {
	id: string;
	name: string;
	description: string;
	contextLength: number;
	pricing: {
		prompt: string;
		completion: string;
		costPer1MTokens: number;
	};
	multiplier: number;
	architecture: {
		modality: string;
		inputModalities: string[];
		outputModalities: string[];
	};
	created: number;
	lastUpdated: number;
}

async function fetchModelsFromCoolBot(): Promise<AIModel[]> {
	try {
		const response = await fetch(`${env.API_BASE_URL}/openrouter/models`, {
			headers: {
				'Authorization': `Bearer ${env.API_TOKEN}`,
				'Content-Type': 'application/json'
			}
		});

		if (!response.ok) {
			throw new Error(`API request failed: ${response.status}`);
		}

		const result = await response.json();

		if (!result.success) {
			throw new Error(result.error || 'Failed to fetch models');
		}

		// Extract models from the response
		const modelsData = result.data?.models || [];
		return modelsData.map((model: any) => ({
			id: model.id,
			name: model.name || model.id,
			description: model.description || '',
			contextLength: model.contextLength || 4096,
			pricing: model.pricing || { prompt: '0', completion: '0', costPer1MTokens: 0 },
			multiplier: model.multiplier || 1.0,
			architecture: model.architecture || { modality: 'text->text', inputModalities: ['text'], outputModalities: ['text'] },
			created: model.created || 0,
			lastUpdated: model.lastUpdated || 0
		}));
	} catch (err) {
		console.error('Failed to fetch models from CoolBot:', err);
		throw error(500, 'Failed to fetch AI models');
	}
}

export const GET: RequestHandler = async () => {
	try {
		const models = await fetchModelsFromCoolBot();

		// Filter to text-to-text models only and sort by name
		const textModels = models
			.filter(model =>
				model.architecture?.modality === 'text->text' &&
				model.architecture?.inputModalities?.includes('text') &&
				model.architecture?.outputModalities?.includes('text')
			)
			.sort((a, b) => a.name.localeCompare(b.name));

		return json({
			success: true,
			data: textModels
		});
	} catch (err) {
		console.error('Error in AI models API:', err);
		throw error(500, 'Failed to fetch AI models');
	}
};