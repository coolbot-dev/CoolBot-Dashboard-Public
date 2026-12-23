<script lang="ts">
    import { page } from '$app/state';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import TemplateEditor from './TemplateEditor.svelte';
	import ApiTestResult from '../../blocks/components/ApiTestResult.svelte';
	import { Loader2, X } from 'lucide-svelte';

	let {
		config,
		availableOutputs,
		onUpdate
	}: {
		config: Record<string, any>;
		availableOutputs: { label: string; value: string }[];
		onUpdate: (updates: Record<string, any>) => void;
	} = $props();

	let url = $state(config.url || '');
	let method = $state(config.method || 'GET');
	let headers = $state(config.headers || '');
	let body = $state(config.body || '');
	let timeout = $state(config.timeout || 30);

	let testResult = $state<any>(null);
	let isTesting = $state(false);
	let testError = $state<string | null>(null);
	let showTestResult = $state(false);

	// Placeholder strings to avoid Svelte parsing issues with curly braces
	const headersPlaceholder = '{"Authorization": "Bearer token", "Content-Type": "application/json"}';
	const bodyPlaceholder = '{"key": "value"}';

	// Update config when any field changes
	function updateConfig() {
		onUpdate({
			url,
			method,
			headers,
			body,
			timeout
		});
	}

	async function testApiCall() {
		if (!url.trim()) return;

		isTesting = true;
		testError = null;
		testResult = null;

		try {
			const response = await fetch('/api/v1/guilds/commands/blocks/test-api-call', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					guildId: page.params.server,
					url: url,
					method: method || 'GET',
					headers: headers || undefined,
					body: body || undefined,
					timeout: timeout || 30
				})
			});

			const result = await response.json();
			
			// Handle both wrapped (result.data) and direct response formats
			if (result.success !== false) {
				// Response is successful - extract data
				const data = result.data || result;
				if (data && (data.status_code !== undefined || data.response_body !== undefined)) {
					testResult = data;
					testError = null;
					showTestResult = true;
				} else {
					testError = 'Invalid response format';
					testResult = null;
					showTestResult = false;
				}
			} else {
				testError = result.error || result.message || 'Test failed';
				testResult = null;
				showTestResult = false;
			}
		} catch (error) {
			console.error('API test error:', error);
			testError = (error as Error).message || 'Test failed';
			testResult = null;
			showTestResult = false;
		} finally {
			isTesting = false;
		}
	}

	// Sync state to config
	$effect(() => {
		updateConfig();
	});
</script>

<div class="space-y-4">
	<div class="space-y-2">
		<Label for="api-url">URL <span class="text-red-500">*</span></Label>
		<TemplateEditor
			id="api-url"
			value={url}
			onchange={(value) => url = value}
			{availableOutputs}
			placeholder="https://api.example.com/endpoint"
		/>
		<p class="text-xs text-muted-foreground">
			The API endpoint URL to call (supports Liquid templates)
		</p>
	</div>

	<div class="space-y-2">
		<Label for="api-method">HTTP Method</Label>
		<select
			id="api-method"
			class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
			value={method}
			onchange={(e) => {
				method = (e.target as HTMLSelectElement).value;
				updateConfig();
			}}
		>
			<option value="GET">GET</option>
			<option value="POST">POST</option>
			<option value="PUT">PUT</option>
			<option value="PATCH">PATCH</option>
			<option value="DELETE">DELETE</option>
		</select>
		<p class="text-xs text-muted-foreground">
			The HTTP method to use for the request
		</p>
	</div>

	<div class="space-y-2">
		<Label for="api-headers">Headers (JSON)</Label>
		<TemplateEditor
			id="api-headers"
			value={headers}
			onchange={(value) => headers = value}
			{availableOutputs}
			placeholder={headersPlaceholder}
		/>
		<p class="text-xs text-muted-foreground">
			JSON string of headers to include (optional, supports Liquid templates)
		</p>
	</div>

	<div class="space-y-2">
		<Label for="api-body">Request Body</Label>
		<TemplateEditor
			id="api-body"
			value={body}
			onchange={(value) => body = value}
			{availableOutputs}
			placeholder={bodyPlaceholder}
		/>
		<p class="text-xs text-muted-foreground">
			Request body for POST/PUT/PATCH requests (optional, supports Liquid templates)
		</p>
	</div>

	<div class="space-y-2">
		<Label for="api-timeout">Timeout (seconds)</Label>
		<Input
			id="api-timeout"
			type="number"
			min="1"
			max="300"
			value={timeout}
			oninput={(e) => {
				timeout = parseInt((e.target as HTMLInputElement).value) || 30;
				updateConfig();
			}}
		/>
		<p class="text-xs text-muted-foreground">
			Request timeout in seconds (default: 30)
		</p>
	</div>

	<!-- Test Button and Results -->
	<div class="pt-4 border-t space-y-4">
		<Button
			variant="outline"
			onclick={testApiCall}
			disabled={isTesting || !url.trim()}
			class="w-full"
		>
			{#if isTesting}
				<Loader2 class="h-4 w-4 mr-2 animate-spin" />
				Testing...
			{:else}
				Test API Call
			{/if}
		</Button>

		{#if testError && !testResult}
			<div class="p-3 rounded-lg bg-destructive/10 border border-destructive/20">
				<h4 class="text-sm font-medium text-destructive mb-1">Test Failed</h4>
				<p class="text-sm text-destructive/80">{testError}</p>
			</div>
		{/if}
	</div>
</div>

<!-- Test Result Sidebar (like variable picker) -->
{#if showTestResult && testResult}
	<div class="fixed right-[480px] top-0 bottom-0 w-96 bg-background border-r border-border shadow-xl z-[102] flex flex-col">
		<div class="p-4 border-b border-border flex justify-between items-center">
			<h3 class="text-sm font-semibold">API Test Result</h3>
			<Button variant="ghost" size="icon" onclick={() => showTestResult = false}>
				<X class="h-4 w-4" />
			</Button>
		</div>
		<div class="flex-1 overflow-y-auto p-4">
			<ApiTestResult result={testResult} />
		</div>
	</div>
{/if}

