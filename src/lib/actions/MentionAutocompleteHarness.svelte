<script lang="ts">
  import { Input } from '$lib/components/ui/input';
  import { Textarea } from '$lib/components/ui/textarea';

  let { serverId = 'guild-1' }: { serverId?: string } = $props();

  let inputValue = $state('');
  let textareaValue = $state('');
</script>

<div class="space-y-4">
  <Input
    data-testid="mention-input"
    bind:value={inputValue}
    mentionAutocomplete={{ serverId }}
    placeholder="Type a # mention"
  />
  <Textarea
    data-testid="mention-textarea"
    bind:value={textareaValue}
    mentionAutocomplete={{ serverId }}
    rows={4}
    placeholder="Type an @ mention"
  />
</div>
