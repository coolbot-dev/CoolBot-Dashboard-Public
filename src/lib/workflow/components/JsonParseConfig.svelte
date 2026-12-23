<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import TemplateEditor from './TemplateEditor.svelte';
	import JsonPathOutputConfig from '../../blocks/components/JsonPathOutputConfig.svelte';
	import { Trash2, Plus, Sparkles, X } from 'lucide-svelte';

	interface JsonPathOutput {
		id: string;
		name: string;
		jsonPath: string;
		dataType: 'string' | 'number' | 'boolean' | 'object' | 'array';
		description?: string;
	}

	interface JsonPathPreview {
		outputId: string;
		jsonPath: string;
		previewValue: any;
		isValid: boolean;
		error?: string;
	}

	let {
		config,
		availableOutputs,
		onUpdate
	}: {
		config: Record<string, any>;
		availableOutputs: { label: string; value: string }[];
		onUpdate: (updates: Record<string, any>) => void;
	} = $props();

	let jsonInput = $state(config.json || config.json_object || '');
	let exampleJson = $state(config.example_json || ''); // Frontend-only, for path generation
	
	// Initialize example JSON from config if it exists
	$effect(() => {
		if (config.example_json && !exampleJson) {
			exampleJson = config.example_json;
		}
	});
	let dynamicOutputs = $state<JsonPathOutput[]>(config.dynamicOutputs || []);
	let previews = $state<Record<string, JsonPathPreview>>({});
	let showGeneratePaths = $state(false);
	let generatedPaths = $state<Array<{ path: string; value: any; dataType: string }>>([]);

	// Generate unique ID for new outputs
	function generateId(): string {
		return `output_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
	}

	// Add new output
	function addOutput() {
		const newOutput: JsonPathOutput = {
			id: generateId(),
			name: `output_${dynamicOutputs.length + 1}`,
			jsonPath: '',
			dataType: 'string'
		};
		dynamicOutputs = [...dynamicOutputs, newOutput];
		updateConfig();
	}

	// Update output configuration
	function updateOutput(outputId: string, updates: Partial<JsonPathOutput>) {
		dynamicOutputs = dynamicOutputs.map(output => 
			output.id === outputId ? { ...output, ...updates } : output
		);
		updateConfig();
	}

	// Remove output
	function removeOutput(outputId: string) {
		dynamicOutputs = dynamicOutputs.filter(output => output.id !== outputId);
		delete previews[outputId];
		updateConfig();
	}

	// Update config
	function updateConfig() {
		onUpdate({
			json: jsonInput,
			json_object: jsonInput, // Support both field names
			example_json: exampleJson, // Store example JSON (frontend-only, but saved for convenience)
			dynamicOutputs: dynamicOutputs
		});
	}

	// Generate preview for JSONPath
	async function updatePreview(outputId: string, jsonPath: string) {
		if (!jsonInput.trim() || !jsonPath.trim()) {
			delete previews[outputId];
			return;
		}

		try {
			// Use the existing backend API structure
			const response = await fetch('/api/v1/guilds/commands/blocks/test-json-parse', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					json_input: jsonInput,
					jsonpath_1: jsonPath
				})
			});

			const result = await response.json();
			
			previews = {
				...previews,
				[outputId]: {
					outputId,
					jsonPath,
					previewValue: result.result_1,
					isValid: result.is_valid,
					error: result.error || undefined
				}
			};
		} catch (e) {
			previews = {
				...previews,
				[outputId]: {
					outputId,
					jsonPath,
					previewValue: null,
					isValid: false,
					error: 'Failed to test JSONPath'
				}
			};
		}
	}

	// Handle JSON input change
	function handleJsonInputChange() {
		updateConfig();
		
		// Update all previews when JSON input changes
		for (const output of dynamicOutputs) {
			if (output.jsonPath) {
				updatePreview(output.id, output.jsonPath);
			}
		}
	}

	// Sync jsonInput to config when it changes
	$effect(() => {
		if (jsonInput !== (config.json || config.json_object)) {
			handleJsonInputChange();
		}
	});

	// Generate paths from JSON
	async function generatePaths() {
		// Use example JSON for path generation (frontend-only)
		const jsonToUse = exampleJson.trim() || jsonInput.trim();
		
		if (!jsonToUse) {
			generatedPaths = [];
			showGeneratePaths = true;
			return;
		}

		try {
			// Try to parse the JSON (should be plain JSON, not Liquid templates)
			let parsed: any;
			try {
				parsed = JSON.parse(jsonToUse);
			} catch (e) {
				// If it's not valid JSON, show an error
				generatedPaths = [];
				showGeneratePaths = true;
				return;
			}

			const paths = extractAllPaths(parsed);
			
			generatedPaths = paths.map(path => {
				try {
					const value = evaluateJsonPath(parsed, path);
					return {
						path,
						value,
						dataType: getDataTypeFromValue(value)
					};
				} catch (e) {
					return {
						path,
						value: `Error: ${(e as Error).message}`,
						dataType: 'string'
					};
				}
			});

			showGeneratePaths = true;
		} catch (e) {
			console.error('Error generating JSON paths:', e);
			generatedPaths = [];
			showGeneratePaths = true;
		}
	}

	function extractAllPaths(obj: any, prefix = '$'): string[] {
		const paths: string[] = [];
		
		function traverse(current: any, currentPath: string) {
			if (current === null || current === undefined) {
				return;
			}
			
			if (Array.isArray(current)) {
				current.forEach((item, index) => {
					traverse(item, `${currentPath}[${index}]`);
				});
			} else if (typeof current === 'object') {
				Object.keys(current).forEach(key => {
					traverse(current[key], `${currentPath}.${key}`);
				});
			} else {
				paths.push(currentPath);
			}
		}
		
		traverse(obj, prefix);
		return paths;
	}

	function evaluateJsonPath(obj: any, path: string): any {
		// Simple JSONPath evaluation for common cases
		if (path === '$') return obj;
		
		let current = obj;
		const parts = path.slice(2).split(/[\.\[\]]/).filter(p => p);
		
		for (const part of parts) {
			if (current === null || current === undefined) return null;
			if (Array.isArray(current)) {
				const index = parseInt(part);
				if (!isNaN(index)) {
					current = current[index];
				} else {
					return null;
				}
			} else if (typeof current === 'object') {
				current = current[part];
			} else {
				return null;
			}
		}
		
		return current;
	}

	function getDataTypeFromValue(value: any): string {
		if (typeof value === 'string') return 'string';
		if (typeof value === 'number') return 'number';
		if (typeof value === 'boolean') return 'boolean';
		if (Array.isArray(value)) return 'array';
		if (typeof value === 'object' && value !== null) return 'object';
		return 'string';
	}

	async function addPathToOutputs(pathData: { path: string; value: any; dataType: string }) {
		if (dynamicOutputs.length >= 20) {
			alert('Maximum of 20 outputs allowed');
			return;
		}

		const newOutput: JsonPathOutput = {
			id: generateId(),
			name: `output_${dynamicOutputs.length + 1}`,
			jsonPath: pathData.path,
			dataType: pathData.dataType as 'string' | 'number' | 'boolean' | 'object' | 'array'
		};
		
		dynamicOutputs = [...dynamicOutputs, newOutput];
		updateConfig();
		
		// Update preview for the new output
		await updatePreview(newOutput.id, newOutput.jsonPath);
	}
</script>

<div class="space-y-4">
	<div class="space-y-2">
		<Label for="example-json">Example JSON (for path generation)</Label>
		<textarea
			id="example-json"
			class="w-full min-h-[120px] p-2 text-sm font-mono border border-border rounded bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-y"
			value={exampleJson}
			oninput={(e) => {
				exampleJson = (e.target as HTMLTextAreaElement).value;
				updateConfig();
			}}
			placeholder={`{"key": "value", "nested": {"data": [1, 2, 3]}}`}
		></textarea>
		<p class="text-xs text-muted-foreground">
			Enter example JSON to generate available paths. This is only used for discovering paths and is not sent to the workflow.
		</p>
	</div>

	<div class="space-y-2">
		<Label for="json-input">JSON Input <span class="text-red-500">*</span></Label>
		<TemplateEditor
			id="json-input"
			value={jsonInput}
		onchange={(value) => {
			jsonInput = value;
			handleJsonInputChange();
		}}
		{availableOutputs}
		placeholder={`{{api_request.response}}`}
	/>
		<p class="text-xs text-muted-foreground">
			The actual JSON to parse. Usually a Liquid template referencing another block's output (e.g., <code class="px-1 py-0.5 bg-muted rounded text-xs">{'{{'}api_request.response{'}}'}</code>)
		</p>
	</div>

	<div class="space-y-3">
		<div class="flex items-center justify-between gap-2">
			<Label>Dynamic Outputs</Label>
			<div class="flex gap-2">
				<Button variant="outline" size="sm" onclick={generatePaths}>
					<Sparkles class="h-4 w-4 mr-2" />
					Generate Paths
				</Button>
				<Button variant="outline" size="sm" onclick={addOutput}>
					<Plus class="h-4 w-4 mr-2" />
					Add Output
				</Button>
			</div>
		</div>

		{#if dynamicOutputs.length === 0}
			<p class="text-sm text-muted-foreground">No outputs defined. Add an output to extract values from the JSON using JSONPath expressions.</p>
		{:else}
			<div class="space-y-3">
				{#each dynamicOutputs as output (output.id)}
					<div class="border rounded-lg p-3 bg-muted/30">
						<JsonPathOutputConfig
							{output}
							preview={previews[output.id]}
							onUpdate={(updates) => updateOutput(output.id, updates)}
							onPreview={(jsonPath) => updatePreview(output.id, jsonPath)}
							onRemove={() => removeOutput(output.id)}
							{jsonInput}
						/>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<!-- Generate Paths Sidebar (like variable picker) -->
	{#if showGeneratePaths}
		<div class="fixed right-[480px] top-0 bottom-0 w-96 bg-background border-r border-border shadow-xl z-[102] flex flex-col">
			<div class="p-4 border-b border-border flex justify-between items-center">
				<h3 class="text-sm font-semibold">Generated JSONPath Expressions</h3>
				<Button variant="ghost" size="icon" onclick={() => showGeneratePaths = false}>
					<X class="h-4 w-4" />
				</Button>
			</div>
			<div class="flex-1 overflow-y-auto p-4">
				{#if !exampleJson.trim() && !jsonInput.trim()}
					<p class="text-sm text-muted-foreground text-center">Enter example JSON first to generate paths.</p>
				{:else if generatedPaths.length === 0}
					<div class="space-y-2">
						<p class="text-sm text-muted-foreground">No paths found.</p>
						<p class="text-xs text-muted-foreground">Make sure your example JSON is valid JSON (without Liquid templates).</p>
					</div>
				{:else}
					<div class="space-y-2">
						<p class="text-xs text-muted-foreground mb-3">
							Click on a path to add it as an output. {generatedPaths.length} path{generatedPaths.length !== 1 ? 's' : ''} found.
						</p>
						{#each generatedPaths as pathData}
							<button
								type="button"
								class="w-full text-left p-3 border rounded-lg hover:bg-accent transition-colors space-y-1 group"
								onclick={() => {
									addPathToOutputs(pathData);
								}}
							>
								<div class="flex items-center justify-between">
									<code class="text-xs font-mono text-foreground bg-muted px-2 py-1 rounded">
										{pathData.path}
									</code>
									<span class="px-2 py-0.5 rounded bg-muted text-xs text-muted-foreground">
										{pathData.dataType}
									</span>
								</div>
								<div class="text-xs text-muted-foreground truncate" title={String(pathData.value)}>
									{String(pathData.value).length > 60 
										? String(pathData.value).substring(0, 60) + '...'
										: String(pathData.value)}
								</div>
								<div class="text-xs text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
									Click to add as output
								</div>
							</button>
						{/each}
					</div>
				{/if}
			</div>
		</div>
	{/if}
</div>

