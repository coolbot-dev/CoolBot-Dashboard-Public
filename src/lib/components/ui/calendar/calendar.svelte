<script lang="ts">
	import { Calendar as CalendarPrimitive } from "bits-ui";
	import { cn } from "$lib/utils.js";
	import type { CalendarRootProps } from "bits-ui";
	import { setContext } from "svelte";
	import CalendarHeader from "./calendar-header.svelte";
	import CalendarHeading from "./calendar-heading.svelte";
	import CalendarPrevButton from "./calendar-prev-button.svelte";
	import CalendarNextButton from "./calendar-next-button.svelte";
	import CalendarGrid from "./calendar-grid.svelte";
	import CalendarGridHead from "./calendar-grid-head.svelte";
	import CalendarHeadCell from "./calendar-head-cell.svelte";
	import CalendarGridBody from "./calendar-grid-body.svelte";
	import CalendarGridRow from "./calendar-grid-row.svelte";
	import CalendarCell from "./calendar-cell.svelte";
	import CalendarDay from "./calendar-day.svelte";

	let {
		class: className,
		children,
		value = $bindable(),
		...props
	}: CalendarRootProps & { value?: any } = $props();
	
	// Create a context function to handle date selection
	// This will be called by CalendarDay when a date is clicked
	function handleDateSelect(date: any) {
		// Trigger the onvaluechange event to update the bound value
		if ((props as any).onvaluechange) {
			(props as any).onvaluechange({ detail: date });
		}
	}
	
	// Provide the handler via context
	setContext('calendar-date-select', handleDateSelect);
</script>

<CalendarPrimitive.Root
	class={cn("p-3", className)}
	{...props}
	value={value}
	onvaluechange={(e) => {
		if (value !== undefined) {
			value = e.detail;
		}
		if ((props as any).onvaluechange) {
			(props as any).onvaluechange(e);
		}
	}}
>
	{#snippet children({ months, weekdays })}
		{#each months as month}
			<CalendarHeader>
				<CalendarPrevButton />
				<CalendarHeading />
				<CalendarNextButton />
			</CalendarHeader>
			<CalendarGrid>
				<CalendarGridHead>
					<CalendarGridRow>
						{#each weekdays as weekday}
							<CalendarHeadCell>{weekday}</CalendarHeadCell>
						{/each}
					</CalendarGridRow>
				</CalendarGridHead>
				<CalendarGridBody>
					{#each month.weeks as weekDates}
						<CalendarGridRow>
							{#each weekDates as date}
								<CalendarCell {date} month={month.value}>
									<CalendarDay />
								</CalendarCell>
							{/each}
						</CalendarGridRow>
					{/each}
				</CalendarGridBody>
			</CalendarGrid>
		{/each}
	{/snippet}
</CalendarPrimitive.Root>
