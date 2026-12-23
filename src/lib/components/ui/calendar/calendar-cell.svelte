<script lang="ts">
	import { Calendar as CalendarPrimitive } from "bits-ui";
	import { cn } from "$lib/utils.js";
	import { setContext } from "svelte";

	let {
		ref = $bindable(null),
		class: className,
		date,
		...restProps
	}: CalendarPrimitive.CellProps = $props();
	
	// Provide the date to child components via context
	setContext('cell-date', date);
</script>

<CalendarPrimitive.Cell
	bind:ref
	class={cn(
		"[&:has([data-selected])]:bg-accent [&:has([data-selected][data-outside-month])]:bg-accent/50 relative size-9 p-0 text-center text-sm focus-within:relative focus-within:z-20 [&:has([data-selected])]:rounded-md",
		className
	)}
	{date}
	{...restProps}
/>
