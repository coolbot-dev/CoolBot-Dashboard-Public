<script lang="ts">
	import { mentionAutocompleteAction } from '$lib/actions/mentionAutocomplete';
	import MentionResolutionHint from '$lib/components/MentionResolutionHint.svelte';
	import { setFocusedField } from './variablePickerContext.svelte';
	import { AlertTriangle, CheckCircle2 } from 'lucide-svelte';

	const MAX_TEMPLATE_LENGTH = 1250;

	let { 
		value = '', 
		placeholder = 'Enter Liquid template...',
		readonly = false,
		serverId = '',
		availableOutputs = [],
		onchange
	}: {
		value: string;
		placeholder?: string;
		readonly?: boolean;
		serverId?: string;
		availableOutputs?: Array<{ label: string; value: string }>;
		onchange?: (value: string) => void;
	} = $props();

	let textareaRef: HTMLTextAreaElement | null = $state(null);

	const charCount = $derived(value.length);
	const isOverLimit = $derived(charCount > MAX_TEMPLATE_LENGTH);
	const remainingChars = $derived(MAX_TEMPLATE_LENGTH - charCount);

	function handleInput(e: Event) {
		const target = e.target as HTMLTextAreaElement;
		const newValue = target.value;
		
		// Enforce max length
		if (newValue.length > MAX_TEMPLATE_LENGTH) {
			target.value = value; // Revert to previous value
			return;
		}
		
		onchange?.(newValue);
	}

	function handleFocus() {
		if (!readonly && textareaRef) {
			setFocusedField({
				element: textareaRef,
				insert: (variable: string) => {
					const start = textareaRef!.selectionStart;
					const end = textareaRef!.selectionEnd;
					const current = value;
					const newValue = current.substring(0, start) + variable + current.substring(end);
					
					// Check if insertion would exceed limit
					if (newValue.length > MAX_TEMPLATE_LENGTH) {
						// Insert as much as possible
						const maxInsertLength = MAX_TEMPLATE_LENGTH - (current.length - (end - start));
						if (maxInsertLength > 0) {
							const truncatedVariable = variable.substring(0, maxInsertLength);
							const finalValue = current.substring(0, start) + truncatedVariable + current.substring(end);
							onchange?.(finalValue);
							
							setTimeout(() => {
								if (textareaRef) {
									textareaRef.focus();
									textareaRef.setSelectionRange(start + truncatedVariable.length, start + truncatedVariable.length);
								}
							}, 0);
						}
					} else {
						onchange?.(newValue);
						
						// Set cursor position after inserted text
						setTimeout(() => {
							if (textareaRef) {
								textareaRef.focus();
								textareaRef.setSelectionRange(start + variable.length, start + variable.length);
							}
						}, 0);
					}
				}
			});
		}
	}

	function handleBlur() {
		// Don't clear immediately - wait a bit in case user is clicking the variable picker
		setTimeout(() => {
			setFocusedField(null);
		}, 200);
	}
</script>

<div class="template-editor">
	<textarea
		bind:this={textareaRef}
		use:mentionAutocompleteAction={readonly || !serverId ? null : { serverId, suppressInLiquid: true }}
		class="w-full min-h-[150px] p-2 text-sm font-mono border rounded bg-background text-foreground focus:outline-none focus:ring-2 transition-colors"
		class:bg-muted={readonly}
		class:cursor-not-allowed={readonly}
		class:border-destructive={isOverLimit && !readonly}
		class:border-border={!isOverLimit || readonly}
		class:focus:ring-destructive={isOverLimit && !readonly}
		class:focus:ring-ring={!isOverLimit || readonly}
		{value}
		{placeholder}
		{readonly}
		maxlength={MAX_TEMPLATE_LENGTH}
		oninput={readonly ? undefined : handleInput}
		onfocus={handleFocus}
		onblur={handleBlur}
	></textarea>
	<div class="flex items-center justify-between mt-1 text-xs">
		<div class="flex items-center gap-1">
			{#if isOverLimit && !readonly}
				<AlertTriangle class="h-3 w-3 text-destructive" />
				<span class="text-destructive font-medium">
					Template exceeds {MAX_TEMPLATE_LENGTH} character limit
				</span>
			{:else if charCount > MAX_TEMPLATE_LENGTH * 0.9 && !readonly}
				<span class="text-muted-foreground">
					{remainingChars} characters remaining
				</span>
			{/if}
		</div>
		<span class="text-muted-foreground" class:text-destructive={isOverLimit && !readonly}>
			{charCount} / {MAX_TEMPLATE_LENGTH}
		</span>
	</div>
	<MentionResolutionHint content={value} serverId={serverId} />
</div>
