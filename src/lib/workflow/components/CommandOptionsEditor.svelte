<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import type { WorkflowCommandChoice, WorkflowCommandOption } from '$lib/types/workflow';
	import { Plus, Trash2 } from 'lucide-svelte';

	let {
		options = [],
		onchange
	}: {
		options: WorkflowCommandOption[];
		onchange?: (options: WorkflowCommandOption[]) => void;
	} = $props();

	type OptionTypeConfig = {
		label: string;
		value: string;
		supportsChoices?: boolean;
		supportsRange?: boolean;
		rangeLabel: string;
		supportsChannelTypes?: boolean;
	};

	const optionTypes: OptionTypeConfig[] = [
		{ label: 'String', value: 'string', supportsChoices: true, supportsRange: true, rangeLabel: 'Length' },
		{ label: 'Integer', value: 'integer', supportsChoices: true, supportsRange: true, rangeLabel: 'Value' },
		{ label: 'Number', value: 'number', supportsChoices: true, supportsRange: true, rangeLabel: 'Value' },
		{ label: 'Boolean', value: 'boolean', rangeLabel: 'Value' },
		{ label: 'User', value: 'user', rangeLabel: 'Value' },
		{ label: 'Channel', value: 'channel', supportsChannelTypes: true, rangeLabel: 'Value' },
		{ label: 'Role', value: 'role', rangeLabel: 'Value' },
		{ label: 'Mentionable', value: 'mentionable', rangeLabel: 'Value' },
		{ label: 'Attachment', value: 'attachment', rangeLabel: 'Value' }
	];

	const channelTypeOptions = [
		{ label: 'Text', value: 'text' },
		{ label: 'Voice', value: 'voice' },
		{ label: 'Category', value: 'category' },
		{ label: 'Forum', value: 'forum' },
		{ label: 'News', value: 'news' },
		{ label: 'Stage', value: 'stage' },
		{ label: 'Threads', value: 'thread' }
	];

	const RESERVED_OPTION_NAMES = new Set([
		'name',
		'description',
		'guild',
		'user',
		'channel',
		'deferredReply',
		'options'
	]);

	let localOptions = $state(options.map(normalizeOption));
	let optionErrors = $state<Record<number, string>>({});
	let isInternalUpdate = $state(false);

	$effect(() => {
		if (isInternalUpdate) {
			isInternalUpdate = false;
			return;
		}
		const nextOptions = options.map(normalizeOption);
		if (JSON.stringify(nextOptions) === JSON.stringify(localOptions)) {
			return;
		}
		localOptions = nextOptions;
		revalidateAll();
	});

	function normalizeOption(option: WorkflowCommandOption): WorkflowCommandOption {
		const normalizedChoices = Array.isArray(option?.choices)
			? option.choices.map((choice: any) =>
					typeof choice === 'string'
						? { label: choice, value: choice }
						: { label: choice?.label ?? String(choice?.value ?? ''), value: choice?.value ?? '' }
			  )
			: [];
		return {
			name: option?.name ?? '',
			type: option?.type ?? 'string',
			description: option?.description ?? '',
			required: option?.required ?? false,
			choices: normalizedChoices,
			min: option?.min ?? null,
			max: option?.max ?? null,
			channel_types: Array.isArray(option?.channel_types) ? option.channel_types : []
		};
	}

	function revalidateAll() {
		optionErrors = {};
		for (let i = 0; i < localOptions.length; i++) {
			const validation = validateOptionName(localOptions[i].name, i);
			if (!validation.isValid) {
				optionErrors[i] = validation.error || '';
			}
		}
		optionErrors = { ...optionErrors };
	}

	function validateOptionName(name: string, currentIndex: number): { isValid: boolean; error?: string } {
		if (!name || name.trim() === '') {
			return { isValid: true };
		}

		const trimmedName = name.trim().toLowerCase();
		if (RESERVED_OPTION_NAMES.has(trimmedName)) {
			return {
				isValid: false,
				error: `Option name '${name}' is reserved. It conflicts with command_start.${trimmedName}.`
			};
		}

		const duplicateIndex = localOptions.findIndex((opt, idx) => idx !== currentIndex && opt.name.trim().toLowerCase() === trimmedName);
		if (duplicateIndex !== -1) {
			return {
				isValid: false,
				error: `Option name '${name}' is already used by another option.`
			};
		}

		return { isValid: true };
	}

	function addOption() {
		isInternalUpdate = true;
		localOptions = [
			...localOptions,
			{
				name: '',
				type: 'string',
				description: '',
				required: false,
				choices: [],
				min: null,
				max: null,
				channel_types: []
			}
		];
		onchange?.(localOptions);
	}

	function removeOption(index: number) {
		isInternalUpdate = true;
		localOptions = localOptions.filter((_, i) => i !== index);
		revalidateAll();
		onchange?.(localOptions);
	}

	function updateOption(index: number, updates: Partial<WorkflowCommandOption>) {
		isInternalUpdate = true;
		localOptions = localOptions.map((option, i) => {
			if (i !== index) return option;
			const next = { ...option, ...updates };
			if (updates.type) {
				const typeConfig = optionTypes.find((type) => type.value === updates.type);
				if (!typeConfig?.supportsChoices) {
					next.choices = [];
				}
				if (!typeConfig?.supportsRange) {
					next.min = null;
					next.max = null;
				}
				if (!typeConfig?.supportsChannelTypes) {
					next.channel_types = [];
				}
			}
			return next;
		});

		if (updates.name !== undefined) {
			const validation = validateOptionName(updates.name, index);
			if (validation.isValid) {
				delete optionErrors[index];
			} else {
				optionErrors[index] = validation.error || '';
			}
			optionErrors = { ...optionErrors };
		} else if (updates.type !== undefined) {
			revalidateAll();
		}

		onchange?.(localOptions);
	}

	function addChoice(optionIndex: number) {
		const option = localOptions[optionIndex];
		updateOption(optionIndex, {
			choices: [...(option.choices ?? []), { label: '', value: '' }]
		});
	}

	function removeChoice(optionIndex: number, choiceIndex: number) {
		const option = localOptions[optionIndex];
		updateOption(optionIndex, {
			choices: (option.choices ?? []).filter((_, index) => index !== choiceIndex)
		});
	}

	function updateChoice(optionIndex: number, choiceIndex: number, updates: Partial<WorkflowCommandChoice>) {
		const option = localOptions[optionIndex];
		const nextChoices = (option.choices ?? []).map((choice, index) =>
			index === choiceIndex ? { ...choice, ...updates } : choice
		);
		updateOption(optionIndex, { choices: nextChoices });
	}

	function toggleChannelType(optionIndex: number, value: string) {
		const option = localOptions[optionIndex];
		const current = new Set(option.channel_types ?? []);
		if (current.has(value)) {
			current.delete(value);
		} else {
			current.add(value);
		}
		updateOption(optionIndex, { channel_types: Array.from(current) });
	}

	function getTypeConfig(type: string): OptionTypeConfig {
		return optionTypes.find((entry) => entry.value === type) ?? optionTypes[0];
	}
</script>

<div class="space-y-4">
	<div class="flex items-center justify-between">
		<div>
			<Label>Command Options</Label>
			<p class="text-xs text-muted-foreground mt-1">Add only what users need. Extra fields stay hidden until the selected type supports them.</p>
		</div>
		<Button type="button" variant="outline" size="sm" onclick={addOption}>
			<Plus class="h-4 w-4 mr-1" />
			Add Option
		</Button>
	</div>

	{#if localOptions.length === 0}
		<div class="rounded-lg border border-dashed border-border bg-muted/20 p-4 text-sm text-muted-foreground">
			No options configured yet.
		</div>
	{:else}
		<div class="space-y-4">
			{#each localOptions as option, index}
				{@const typeConfig = getTypeConfig(option.type)}
				<div class="rounded-xl border border-border bg-card p-4 shadow-sm space-y-4">
					<div class="flex items-start justify-between gap-3">
						<div>
							<div class="text-sm font-semibold">Option {index + 1}</div>
							<div class="text-xs text-muted-foreground">{typeConfig.label} input</div>
						</div>
						<Button type="button" variant="ghost" size="sm" onclick={() => removeOption(index)}>
							<Trash2 class="h-4 w-4" />
						</Button>
					</div>

					<div class="grid gap-3 md:grid-cols-2">
						<div class="space-y-1.5">
							<Label for="opt-{index}-name">Name *</Label>
							<Input
								id="opt-{index}-name"
								value={option.name}
								oninput={(e) => updateOption(index, { name: e.currentTarget.value })}
								placeholder="option_name"
								maxlength={32}
								class={optionErrors[index] ? 'border-destructive' : ''}
							/>
							{#if optionErrors[index]}
								<p class="text-xs text-destructive">{optionErrors[index]}</p>
							{:else}
								<p class="text-xs text-muted-foreground">Use lowercase names users can understand.</p>
							{/if}
						</div>

						<div class="space-y-1.5">
							<Label for="opt-{index}-type">Type *</Label>
							<select
								id="opt-{index}-type"
								value={option.type || 'string'}
								onchange={(e) => updateOption(index, { type: e.currentTarget.value })}
								class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
							>
								{#each optionTypes as type}
									<option value={type.value}>{type.label}</option>
								{/each}
							</select>
						</div>
					</div>

					<div class="space-y-1.5">
						<Label for="opt-{index}-description">Description *</Label>
						<Input
							id="opt-{index}-description"
							value={option.description}
							oninput={(e) => updateOption(index, { description: e.currentTarget.value })}
							placeholder="What should the user provide?"
							maxlength={100}
						/>
					</div>

					<div class="flex items-center gap-4 rounded-lg bg-muted/30 px-3 py-2">
						<label class="flex items-center gap-2 cursor-pointer text-sm">
							<input
								type="checkbox"
								checked={option.required ?? false}
								onchange={(e) => updateOption(index, { required: e.currentTarget.checked })}
							/>
							<span>Required</span>
						</label>
						<span class="text-xs text-muted-foreground">
							{typeConfig.supportsChoices ? 'Supports choices' : 'Freeform input'}
						</span>
					</div>

					{#if typeConfig.supportsRange}
						<div class="rounded-lg border border-border/60 p-3 space-y-3">
							<div>
								<div class="text-sm font-medium">Min / Max {typeConfig.rangeLabel}</div>
								<p class="text-xs text-muted-foreground mt-1">
									{option.type === 'string'
										? 'For strings this controls allowed length.'
										: 'For numbers this controls allowed values.'}
								</p>
							</div>
							<div class="grid gap-3 md:grid-cols-2">
								<div class="space-y-1.5">
									<Label for="opt-{index}-min">Min</Label>
									<Input
										id="opt-{index}-min"
										type="number"
										value={option.min ?? ''}
										oninput={(e) =>
											updateOption(index, {
												min: e.currentTarget.value === '' ? null : Number(e.currentTarget.value)
											})}
										placeholder={option.type === 'string' ? '0' : '1'}
									/>
								</div>
								<div class="space-y-1.5">
									<Label for="opt-{index}-max">Max</Label>
									<Input
										id="opt-{index}-max"
										type="number"
										value={option.max ?? ''}
										oninput={(e) =>
											updateOption(index, {
												max: e.currentTarget.value === '' ? null : Number(e.currentTarget.value)
											})}
										placeholder={option.type === 'string' ? '100' : '10'}
									/>
								</div>
							</div>
						</div>
					{/if}

					{#if typeConfig.supportsChoices}
						<div class="rounded-lg border border-border/60 p-3 space-y-3">
							<div class="flex items-center justify-between gap-3">
								<div>
									<div class="text-sm font-medium">Static Choices</div>
									<p class="text-xs text-muted-foreground mt-1">Leave empty for freeform input. Discord allows up to 25 choices.</p>
								</div>
								<Button type="button" variant="outline" size="sm" onclick={() => addChoice(index)}>
									<Plus class="h-4 w-4 mr-1" />
									Add Choice
								</Button>
							</div>

							{#if (option.choices ?? []).length === 0}
								<div class="rounded-md bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
									No choices yet.
								</div>
							{:else}
								<div class="space-y-2">
									{#each option.choices ?? [] as choice, choiceIndex}
										<div class="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
											<Input
												value={choice.label}
												oninput={(e) => updateChoice(index, choiceIndex, { label: e.currentTarget.value })}
												placeholder="Label"
											/>
											<Input
												value={choice.value}
												oninput={(e) =>
													updateChoice(index, choiceIndex, {
														value: option.type === 'string' ? e.currentTarget.value : Number(e.currentTarget.value)
													})}
												placeholder={option.type === 'string' ? 'Value' : '1'}
												type={option.type === 'string' ? 'text' : 'number'}
											/>
											<Button type="button" variant="ghost" size="sm" onclick={() => removeChoice(index, choiceIndex)}>
												<Trash2 class="h-4 w-4" />
											</Button>
										</div>
									{/each}
								</div>
							{/if}
						</div>
					{/if}

					{#if typeConfig.supportsChannelTypes}
						<div class="rounded-lg border border-border/60 p-3 space-y-3">
							<div>
								<div class="text-sm font-medium">Allowed Channel Types</div>
								<p class="text-xs text-muted-foreground mt-1">Leave all unchecked to allow any channel.</p>
							</div>
							<div class="flex flex-wrap gap-2">
								{#each channelTypeOptions as channelType}
									<button
										type="button"
										class={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
											(option.channel_types ?? []).includes(channelType.value)
												? 'border-primary bg-primary text-primary-foreground'
												: 'border-border bg-background text-foreground hover:bg-accent'
										}`}
										onclick={() => toggleChannelType(index, channelType.value)}
									>
										{channelType.label}
									</button>
								{/each}
							</div>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>
