<script lang="ts">
	import type { HTMLAttributes } from "svelte/elements";
	import type { WithElementRef } from "bits-ui";
	import { cn } from "$lib/utils.js";

	function classString(classes: unknown): string {
		if (classes == null) return "";
		if (typeof classes === "string") return classes;
		if (Array.isArray(classes)) {
			return classes
				.flat()
				.filter((x) => typeof x === "string" && x.length > 0)
				.join(" ");
		}
		return String(classes);
	}

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLTableRowElement>> = $props();

	/** Moderation list rows use horizontal gradients in `moderationStatusRows.css`; skip default row hover fill so they stay visible. */
	const modAccentRow = $derived(classString(className).includes("mod-table-row"));
</script>

<tr
	bind:this={ref}
	class={cn(
		"data-[state=selected]:bg-muted border-b transition-colors",
		modAccentRow ? "" : "hover:bg-muted/50",
		className
	)}
	{...restProps}
>
	{@render children?.()}
</tr>
