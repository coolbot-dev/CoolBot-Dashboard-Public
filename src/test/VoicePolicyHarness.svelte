<script lang="ts">
  import { untrack } from 'svelte';
  import VoicePolicyFields from '$lib/components/voice-coordination/VoicePolicyFields.svelte';
  import type { VoicePolicy, VoiceOption } from '$lib/types/voiceCoordination';
  let { value, channels, roles, roster = false }: { value: VoicePolicy; channels: VoiceOption[]; roles: VoiceOption[]; roster?: boolean } = $props();
  let policy=$state(untrack(()=>structuredClone(value)));
</script>
<VoicePolicyFields bind:value={policy} {channels} {roles} {roster} />
