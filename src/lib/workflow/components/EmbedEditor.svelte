<script lang="ts">
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Textarea } from '$lib/components/ui/textarea';
	import { Button } from '$lib/components/ui/button';
	import { Switch } from '$lib/components/ui/switch';
	import { Plus, Trash2 } from 'lucide-svelte';
	import TemplateEditor from './TemplateEditor.svelte';
	import EmbedPreview from '$lib/components/previews/EmbedPreview.svelte';
	import ImageUploadZone from '$lib/components/ImageUploadZone.svelte';

	interface EmbedField {
		name: string;
		value: string;
		inline: boolean;
	}

	let {
		embed = $bindable({
			title: '',
			description: '',
			url: '',
			color: '#5865F2',
			timestamp: false,
			authorName: '',
			authorUrl: '',
			authorIconUrl: '',
			footerText: '',
			footerIconUrl: '',
			thumbnailUrl: '',
			imageUrl: '',
			fields: []
		}),
		availableOutputs = []
	}: {
		embed: {
			title?: string;
			description?: string;
			url?: string;
			color?: string;
			timestamp?: boolean;
			authorName?: string;
			authorUrl?: string;
			authorIconUrl?: string;
			footerText?: string;
			footerIconUrl?: string;
			thumbnailUrl?: string;
			imageUrl?: string;
			fields?: EmbedField[];
		};
		availableOutputs?: Array<{ label: string; value: string }>;
	} = $props();

	// Ensure fields is always an array
	$effect(() => {
		if (!Array.isArray(embed.fields)) {
			embed.fields = [];
		}
	});

	function addField() {
		if (!embed.fields) embed.fields = [];
		embed.fields = [...embed.fields, { name: '', value: '', inline: false }];
	}

	function removeField(index: number) {
		if (!embed.fields) return;
		embed.fields = embed.fields.filter((_, i) => i !== index);
	}

	function updateField(index: number, field: Partial<EmbedField>) {
		if (!embed.fields) return;
		embed.fields = embed.fields.map((f, i) => i === index ? { ...f, ...field } : f);
	}
</script>

<div class="space-y-4">
	<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
		<!-- Editor Panel -->
		<div class="space-y-4">
			<div class="space-y-2">
				<Label for="embed-title">Title</Label>
				<TemplateEditor
					value={embed.title || ''}
					onchange={(value) => embed.title = value}
					placeholder="Embed title"
					{availableOutputs}
				/>
			</div>

			<div class="space-y-2">
				<Label for="embed-url">Title URL</Label>
				<TemplateEditor
					value={embed.url || ''}
					onchange={(value) => embed.url = value}
					placeholder="https://..."
					{availableOutputs}
				/>
			</div>

			<div class="space-y-2">
				<Label for="embed-description">Description</Label>
				<TemplateEditor
					value={embed.description || ''}
					onchange={(value) => embed.description = value}
					placeholder="Embed description"
					{availableOutputs}
				/>
			</div>

			<div class="grid grid-cols-2 gap-4">
				<div class="space-y-2">
					<Label for="embed-color">Color</Label>
					<div class="flex gap-2">
						<Input
							id="embed-color"
							type="color"
							value={embed.color || '#5865F2'}
							oninput={(e) => embed.color = e.currentTarget.value}
							class="w-16 h-10 p-1"
						/>
						<Input
							bind:value={embed.color}
							placeholder="#5865F2"
							pattern="^#[0-9A-Fa-f]{6}$"
						/>
					</div>
				</div>
				<div class="flex items-end">
					<div class="flex items-center space-x-2">
						<Switch
							id="embed-timestamp"
							checked={embed.timestamp || false}
							onclick={() => embed.timestamp = !embed.timestamp}
						/>
						<Label for="embed-timestamp" class="cursor-pointer">Show timestamp</Label>
					</div>
				</div>
			</div>

			<div class="space-y-2">
				<Label>Author</Label>
				<div class="space-y-2 pl-4 border-l-2 border-border">
					<div class="space-y-2">
						<Label for="embed-author-name" class="text-xs">Name</Label>
						<TemplateEditor
							value={embed.authorName || ''}
							onchange={(value) => embed.authorName = value}
							placeholder="Author name"
							{availableOutputs}
						/>
					</div>
					<div class="space-y-2">
						<Label for="embed-author-url" class="text-xs">URL</Label>
						<TemplateEditor
							value={embed.authorUrl || ''}
							onchange={(value) => embed.authorUrl = value}
							placeholder="https://..."
							{availableOutputs}
						/>
					</div>
					<div class="space-y-2">
						<Label for="embed-author-icon" class="text-xs">Author icon (upload or URL)</Label>
						{#if embed.authorIconUrl}
							<div class="flex flex-wrap items-start gap-2">
								<img src={embed.authorIconUrl} alt="" class="max-h-16 rounded object-contain border" role="presentation" />
								<Button type="button" variant="outline" size="sm" onclick={() => embed.authorIconUrl = ''}>Remove</Button>
							</div>
						{/if}
						<ImageUploadZone
							endpoint="embedImage"
							hint="Upload one image"
							label="Drop image here or click"
							onComplete={(files) => { if (files[0]?.ufsUrl) embed.authorIconUrl = files[0].ufsUrl; }}
						/>
						<TemplateEditor
							value={embed.authorIconUrl || ''}
							onchange={(value) => embed.authorIconUrl = value}
							placeholder="https://..."
							{availableOutputs}
						/>
					</div>
				</div>
			</div>

			<div class="space-y-2">
				<div class="flex items-center justify-between">
					<Label>Fields</Label>
					{#if (!embed.fields || embed.fields.length < 25)}
						<Button variant="outline" size="sm" onclick={addField}>
							<Plus class="h-3 w-3 mr-1" />
							Add Field
						</Button>
					{/if}
				</div>
				{#if embed.fields && embed.fields.length > 0}
					<div class="space-y-3">
						{#each embed.fields as field, index}
							<div class="border rounded-lg p-3 space-y-2">
								<div class="flex items-center justify-between">
									<span class="text-xs font-medium">Field {index + 1}</span>
									<Button variant="ghost" size="sm" onclick={() => removeField(index)}>
										<Trash2 class="h-3 w-3" />
									</Button>
								</div>
								<div class="space-y-2">
									<Label class="text-xs">Name</Label>
									<TemplateEditor
										value={field.name || ''}
										onchange={(value) => updateField(index, { name: value })}
										placeholder="Field name"
										{availableOutputs}
									/>
								</div>
								<div class="space-y-2">
									<Label class="text-xs">Value</Label>
									<TemplateEditor
										value={field.value || ''}
										onchange={(value) => updateField(index, { value })}
										placeholder="Field value"
										{availableOutputs}
									/>
								</div>
								<div class="flex items-center space-x-2">
									<Switch
										checked={field.inline || false}
										onclick={() => updateField(index, { inline: !field.inline })}
									/>
									<Label class="text-xs cursor-pointer">Inline</Label>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</div>

			<div class="space-y-2">
				<Label>Images</Label>
				<div class="space-y-2 pl-4 border-l-2 border-border">
					<div class="space-y-2">
						<Label for="embed-thumbnail" class="text-xs">Thumbnail (upload or URL)</Label>
						{#if embed.thumbnailUrl}
							<div class="flex flex-wrap items-start gap-2">
								<img src={embed.thumbnailUrl} alt="" class="max-h-16 rounded object-contain border" role="presentation" />
								<Button type="button" variant="outline" size="sm" onclick={() => embed.thumbnailUrl = ''}>Remove</Button>
							</div>
						{/if}
						<ImageUploadZone
							endpoint="embedImage"
							hint="Upload one image"
							label="Drop image here or click"
							onComplete={(files) => { if (files[0]?.ufsUrl) embed.thumbnailUrl = files[0].ufsUrl; }}
						/>
						<TemplateEditor
							value={embed.thumbnailUrl || ''}
							onchange={(value) => embed.thumbnailUrl = value}
							placeholder="https://..."
							{availableOutputs}
						/>
					</div>
					<div class="space-y-2">
						<Label for="embed-image" class="text-xs">Image (upload or URL)</Label>
						{#if embed.imageUrl}
							<div class="flex flex-wrap items-start gap-2">
								<img src={embed.imageUrl} alt="" class="max-h-16 rounded object-contain border" role="presentation" />
								<Button type="button" variant="outline" size="sm" onclick={() => embed.imageUrl = ''}>Remove</Button>
							</div>
						{/if}
						<ImageUploadZone
							endpoint="embedImage"
							hint="Upload one image"
							label="Drop image here or click"
							onComplete={(files) => { if (files[0]?.ufsUrl) embed.imageUrl = files[0].ufsUrl; }}
						/>
						<TemplateEditor
							value={embed.imageUrl || ''}
							onchange={(value) => embed.imageUrl = value}
							placeholder="https://..."
							{availableOutputs}
						/>
					</div>
				</div>
			</div>

			<div class="space-y-2">
				<Label>Footer</Label>
				<div class="space-y-2 pl-4 border-l-2 border-border">
					<div class="space-y-2">
						<Label for="embed-footer-text" class="text-xs">Text</Label>
						<TemplateEditor
							value={embed.footerText || ''}
							onchange={(value) => embed.footerText = value}
							placeholder="Footer text"
							{availableOutputs}
						/>
					</div>
					<div class="space-y-2">
						<Label for="embed-footer-icon" class="text-xs">Footer icon (upload or URL)</Label>
						{#if embed.footerIconUrl}
							<div class="flex flex-wrap items-start gap-2">
								<img src={embed.footerIconUrl} alt="" class="max-h-16 rounded object-contain border" role="presentation" />
								<Button type="button" variant="outline" size="sm" onclick={() => embed.footerIconUrl = ''}>Remove</Button>
							</div>
						{/if}
						<ImageUploadZone
							endpoint="embedImage"
							hint="Upload one image"
							label="Drop image here or click"
							onComplete={(files) => { if (files[0]?.ufsUrl) embed.footerIconUrl = files[0].ufsUrl; }}
						/>
						<TemplateEditor
							value={embed.footerIconUrl || ''}
							onchange={(value) => embed.footerIconUrl = value}
							placeholder="https://..."
							{availableOutputs}
						/>
					</div>
				</div>
			</div>
		</div>

		<!-- Preview Panel -->
		<div class="lg:sticky lg:top-4 h-fit">
			<div class="border rounded-lg p-4 bg-muted/50">
				<h3 class="text-sm font-semibold mb-3">Preview</h3>
				<EmbedPreview
					messageContent=""
					title={embed.title || ''}
					description={embed.description || ''}
					url={embed.url || ''}
					color={embed.color || '#5865F2'}
					authorName={embed.authorName || ''}
					authorUrl={embed.authorUrl || ''}
					authorIconUrl={embed.authorIconUrl || ''}
					thumbnailUrl={embed.thumbnailUrl || ''}
					imageUrl={embed.imageUrl || ''}
					footerText={embed.footerText || ''}
					footerIconUrl={embed.footerIconUrl || ''}
					timestamp={embed.timestamp || false}
					fields={embed.fields || []}
				/>
			</div>
		</div>
	</div>
</div>

