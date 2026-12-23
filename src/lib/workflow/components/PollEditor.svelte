<script lang="ts">
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Button } from '$lib/components/ui/button';
	import { Switch } from '$lib/components/ui/switch';
	import { Plus, Trash2 } from 'lucide-svelte';
	import TemplateEditor from './TemplateEditor.svelte';

	let {
		poll = $bindable({
			channel_id: '',
			question: '',
			answers: ['', ''],
			duration: 24,
			allow_multiselect: false
		}),
		availableOutputs = []
	}: {
		poll: {
			channel_id?: string;
			question?: string;
			answers?: string[];
			duration?: number;
			allow_multiselect?: boolean;
		};
		availableOutputs: { label: string; value: string }[];
	} = $props();

	function addAnswer() {
		if (!poll.answers) poll.answers = [];
		if (poll.answers.length < 10) {
			poll.answers = [...poll.answers, ''];
		}
	}

	function removeAnswer(index: number) {
		if (poll.answers && poll.answers.length > 2) {
			poll.answers = poll.answers.filter((_, i) => i !== index);
		}
	}
</script>

<div class="space-y-4">
	<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
		<!-- Editor Panel -->
		<div class="space-y-4">
			<div class="space-y-2">
				<Label for="poll-question">Poll Question <span class="text-red-500">*</span></Label>
				<TemplateEditor
					value={poll.question || ''}
					onchange={(value) => poll.question = value}
					placeholder="What would you like to know?"
					{availableOutputs}
				/>
				<p class="text-xs text-muted-foreground">Maximum 300 characters</p>
			</div>

			<div class="space-y-3">
				<div class="flex items-center justify-between">
					<Label>Poll Answers <span class="text-red-500">*</span></Label>
					<Button
						variant="outline"
						size="sm"
						onclick={addAnswer}
						disabled={poll.answers && poll.answers.length >= 10}
					>
						<Plus class="h-3 w-3 mr-1" />
						Add Answer
					</Button>
				</div>
				<p class="text-xs text-muted-foreground">2-10 answers required, max 55 characters each</p>

				<div class="space-y-2">
					{#each poll.answers || [] as answer, index}
						<div class="flex gap-2 items-start">
							<div class="flex-1">
								<Input
									value={answer}
									maxlength={55}
									oninput={(e) => {
										if (poll.answers) {
											poll.answers[index] = e.currentTarget.value;
										}
									}}
									placeholder={`Answer ${index + 1}`}
								/>
							</div>
							<Button
								variant="ghost"
								size="icon"
								onclick={() => removeAnswer(index)}
								disabled={poll.answers && poll.answers.length <= 2}
							>
								<Trash2 class="h-4 w-4" />
							</Button>
						</div>
					{/each}
				</div>
			</div>

			<div class="grid grid-cols-2 gap-4">
				<div class="space-y-2">
					<Label for="poll-duration">Duration (hours)</Label>
					<Input
						id="poll-duration"
						type="number"
						min={1}
						max={168}
						value={poll.duration || 24}
						oninput={(e) => {
							const val = parseInt(e.currentTarget.value);
							poll.duration = Math.min(168, Math.max(1, val || 24));
						}}
					/>
					<p class="text-xs text-muted-foreground">1-168 hours (1 hour to 7 days)</p>
				</div>

				<div class="space-y-2">
					<Label for="poll-multiselect">Multiple Answers</Label>
					<div class="flex items-center space-x-2 h-10">
						<Switch
							id="poll-multiselect"
							checked={!!poll.allow_multiselect}
							onCheckedChange={(checked) => poll.allow_multiselect = !!checked}
						/>
						<span class="text-sm text-muted-foreground">
							{poll.allow_multiselect ? 'Enabled' : 'Disabled'}
						</span>
					</div>
					<p class="text-xs text-muted-foreground">Allow users to select multiple answers</p>
				</div>
			</div>
		</div>

		<!-- Preview Panel -->
		<div class="lg:sticky lg:top-4 h-fit">
			<div class="border rounded-lg p-4 bg-muted/50">
				<h3 class="text-sm font-semibold mb-3">Preview</h3>
				<div class="bg-background rounded-lg p-4 space-y-3">
					<!-- Poll Question -->
					<div class="space-y-2">
						<div class="font-semibold text-base">
							{poll.question || 'Your poll question here'}
						</div>
						<div class="text-xs text-muted-foreground">
							{poll.allow_multiselect ? 'Select multiple' : 'Select one'} • 
							{poll.duration || 24} hour{(poll.duration || 24) !== 1 ? 's' : ''} left
						</div>
					</div>

					<!-- Poll Answers -->
					<div class="space-y-2">
						{#each (poll.answers || []).slice(0, 10) as answer, index}
							<div class="border rounded p-2 hover:bg-muted/50 transition-colors">
								<div class="flex items-center gap-2">
									<span class="text-sm flex-1">
										{answer || `Answer ${index + 1}`}
									</span>
									<span class="text-xs text-muted-foreground">0 votes</span>
								</div>
							</div>
						{/each}
					</div>

					<!-- Validation warnings -->
					{#if poll.answers && poll.answers.length < 2}
						<p class="text-xs text-red-500">At least 2 answers required</p>
					{/if}
					{#if poll.answers && poll.answers.length > 10}
						<p class="text-xs text-red-500">Maximum 10 answers allowed</p>
					{/if}
					{#if poll.question && poll.question.length > 300}
						<p class="text-xs text-red-500">Question must be 300 characters or less</p>
					{/if}
				</div>
			</div>
		</div>
	</div>
</div>
