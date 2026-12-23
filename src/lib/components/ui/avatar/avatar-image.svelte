<script lang="ts">
	import { Avatar as AvatarPrimitive } from "bits-ui";
	import { cn } from "$lib/utils.js";
	import { toBrowserCachedAvatarUrl } from "$lib/utils/avatarProxy";

	let {
		ref = $bindable(null),
		class: className,
		src,
		...restProps
	}: AvatarPrimitive.ImageProps = $props();

	const resolvedSrc = $derived(
		typeof src === "string" && src.length > 0 ? toBrowserCachedAvatarUrl(src) : src
	);
</script>

<AvatarPrimitive.Image bind:ref class={cn("aspect-square size-full", className)} src={resolvedSrc} {...restProps} />
