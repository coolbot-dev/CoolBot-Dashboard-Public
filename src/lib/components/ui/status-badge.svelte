<script lang="ts" module>
	import type { BadgeVariant } from './badge/badge.svelte';

	const STATUS_VARIANT: Record<string, NonNullable<BadgeVariant>> = {
		active: 'success',
		open: 'success',
		online: 'success',
		enabled: 'success',
		success: 'success',
		completed: 'success',
		approved: 'success',
		ok: 'success',
		pending: 'warning',
		waiting: 'warning',
		waiting_first_response: 'warning',
		waiting_staff_response: 'warning',
		waiting_user_response: 'info',
		paused: 'warning',
		warning: 'warning',
		running: 'info',
		in_progress: 'info',
		info: 'info',
		failed: 'danger',
		error: 'danger',
		rejected: 'danger',
		denied: 'danger',
		offline: 'danger',
		archived: 'muted',
		closed: 'muted',
		draft: 'muted',
		disabled: 'muted',
		inactive: 'muted'
	};

	export function statusVariant(status: string | null | undefined): NonNullable<BadgeVariant> {
		if (!status) return 'muted';
		return STATUS_VARIANT[status.trim().toLowerCase().replace(/[\s-]+/g, '_')] ?? 'muted';
	}
</script>

<script lang="ts">
	import Badge from './badge/badge.svelte';

	let { status, label }: { status: string | null | undefined; label?: string } = $props();
</script>

<Badge variant={statusVariant(status)}>{label ?? status ?? 'unknown'}</Badge>
