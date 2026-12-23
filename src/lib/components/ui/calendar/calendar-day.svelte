<script lang="ts">
	import { buttonVariants } from "$lib/components/ui/button/index.js";
	import { cn } from "$lib/utils.js";
	import { Calendar as CalendarPrimitive } from "bits-ui";
	import { getContext } from "svelte";

	let {
		ref = $bindable(null),
		class: className,
		date: dateFromProps,
		...restProps
	}: CalendarPrimitive.DayProps = $props();
	
	// Get the date from CalendarCell context (this is the reliable source)
	const dateFromCell = getContext<any>('cell-date');
	
	// Use date from cell context if available, otherwise fall back to props
	const date = dateFromCell || dateFromProps;
	
	// Get the date select handler from context
	const handleDateSelect = getContext<((date: any) => void) | undefined>('calendar-date-select');
	
	// Handle click to manually update the selected date
	function handleClick() {
		if (date && handleDateSelect) {
			handleDateSelect(date);
		}
	}
</script>

<CalendarPrimitive.Day
	bind:ref
	class={cn(
		buttonVariants({ variant: "ghost" }),
		"size-9 p-0 font-normal",
		"[&[data-today]:not([data-selected])]:bg-accent [&[data-today]:not([data-selected])]:text-accent-foreground",
		// Selected
		"data-[selected]:bg-primary data-[selected]:text-primary-foreground data-[selected]:hover:bg-primary data-[selected]:hover:text-primary-foreground data-[selected]:focus:bg-primary data-[selected]:focus:text-primary-foreground data-[selected]:opacity-100",
		// Disabled
		"data-[disabled]:text-muted-foreground data-[disabled]:opacity-50",
		// Unavailable
		"data-[unavailable]:text-destructive-foreground data-[unavailable]:line-through",
		// Outside months - allow clicking but with muted styling
		"data-[outside-month]:text-muted-foreground [&[data-outside-month][data-selected]]:bg-accent/50 [&[data-outside-month][data-selected]]:text-muted-foreground data-[outside-month]:opacity-50 [&[data-outside-month][data-selected]]:opacity-30",
		className
	)}
	onclick={handleClick}
	{date}
	{...restProps}
/>
