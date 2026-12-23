/**
 * Service for fetching workflow context variable metadata from the backend.
 */

export interface VariableDefinition {
	label: string;
	value: string;
	description?: string;
}

export interface VariableCategory {
	name: string;
	icon: string; // Icon identifier (e.g., "user", "guild", "analytics")
	description?: string;
	variables: VariableDefinition[];
}

export interface ContextVariableMetadata {
	categories: VariableCategory[];
}

let cachedMetadata: ContextVariableMetadata | null = null;

/**
 * Fetches workflow context variable metadata from the backend API.
 * Results are cached for the session.
 */
export async function fetchContextVariables(): Promise<ContextVariableMetadata> {
	if (cachedMetadata) {
		return cachedMetadata;
	}

	try {
		const response = await fetch('/api/workflows?path=/workflows/context/variables');
		
		if (!response.ok) {
			throw new Error(`Failed to fetch context variables: ${response.statusText}`);
		}

		const data = await response.json();
		
		// The API proxy already unwraps the standardized response via ApiResponseHandler
		// So data should be the ContextVariableMetadata directly
		if (!data || !Array.isArray(data.categories)) {
			console.error('[contextVariableService] Invalid response format:', data);
			throw new Error('Invalid response format from context variables API');
		}

		cachedMetadata = data as ContextVariableMetadata;
		return cachedMetadata;
	} catch (error) {
		console.error('[contextVariableService] Error fetching context variables:', error);
		// Return empty metadata on error
		return { categories: [] };
	}
}

/**
 * Clears the cached context variable metadata.
 */
export function clearContextVariableCache(): void {
	cachedMetadata = null;
}

