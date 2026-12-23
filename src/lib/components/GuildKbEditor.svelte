<script lang="ts">
	/**
	 * Thin Tiptap-based KB editor (no Edra). Matches Tiptap Svelte docs:
	 * https://tiptap.dev/docs/editor/getting-started/install/svelte
	 */
	import { onDestroy, onMount, tick } from 'svelte';
	import { untrack } from 'svelte';
	import { Editor } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';
	import Image from '@tiptap/extension-image';
	import { ResizableNodeView } from '@tiptap/core';
	import TextAlign from '@tiptap/extension-text-align';
	import { TextStyle, FontSize } from '@tiptap/extension-text-style';
	import { TaskItem, TaskList } from '@tiptap/extension-list';
	import { Placeholder } from '@tiptap/extensions';
	import { uploadFiles } from '$lib/utils/uploadthing.js';
	import AlignCenter from '@lucide/svelte/icons/align-center';
	import AlignLeft from '@lucide/svelte/icons/align-left';
	import AlignRight from '@lucide/svelte/icons/align-right';
	import Bold from '@lucide/svelte/icons/bold';
	import ImageIcon from '@lucide/svelte/icons/image';
	import Italic from '@lucide/svelte/icons/italic';
	import List from '@lucide/svelte/icons/list';
	import ListOrdered from '@lucide/svelte/icons/list-ordered';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import Heading1 from '@lucide/svelte/icons/heading-1';
	import Heading2 from '@lucide/svelte/icons/heading-2';
	import Heading3 from '@lucide/svelte/icons/heading-3';
	import Pilcrow from '@lucide/svelte/icons/pilcrow';
	import Underline from '@lucide/svelte/icons/underline';
	import { Button } from '$lib/components/ui/button/index.js';
	import { cn } from '$lib/utils.js';
	import { getWSClient } from '$lib/client/wsClient';
	import { collabCursors } from '$lib/stores/collaborationStore';
	import { colorFromId } from '$lib/utils/collabColors';
	import { Avatar, AvatarImage, AvatarFallback } from '$lib/components/ui/avatar';
	/* Shared Tiptap content styles so editor and article view match */
	import '$lib/components/edra/editor.css';

	interface Props {
		value?: string;
		placeholder?: string;
		disabled?: boolean;
		/** Called when content changes (e.g. for collaborative sync). Parent should debounce. */
		onContentChange?: (html: string) => void;
		/** Called when editor receives focus (e.g. to send collab cursor for "content" field). */
		onFocus?: () => void;
		/** Called when editor loses focus (e.g. so parent can apply remote content again). */
		onBlur?: () => void;
		/** Called before sending cursor so parent can flush pending content (cursor never sent ahead of text). */
		onBeforeSendCursor?: () => void;
		/** When true, local user has focus in content – don't draw remote cursors (their positions are in their doc, not ours). */
		contentFocused?: boolean;
		/** Collab: send cursor and show other users' cursors in content area. */
		entityType?: string;
		entityId?: string;
		apiBaseUrl?: string;
		currentUserId?: string | null;
		memberProfiles?: Record<string, { avatar_url?: string; user_name?: string }> | null;
	}

	let { value = '', placeholder = '', disabled = false, onContentChange, onFocus, onBlur, onBeforeSendCursor, contentFocused = false, entityType, entityId, apiBaseUrl, currentUserId = null, memberProfiles = null }: Props = $props();

	let element = $state<HTMLDivElement | null>(null);
	let editor = $state<InstanceType<typeof Editor> | undefined>(undefined);
	let imageInput = $state<HTMLInputElement | null>(null);
	let contentWrapperEl = $state<HTMLDivElement | null>(null);
	const CURSOR_THROTTLE_MS = 80;
	let lastCursorSend = 0;
	let cursorThrottleTimer: ReturnType<typeof setTimeout> | null = null;
	let cursorMap = $state<Map<string, Array<{ field?: string; position?: number; selectionStart?: number; selectionEnd?: number }>>>(new Map());
	let cursorPositions = $state<Array<{ userId: string; top: number; left: number; height: number }>>([]);
	let selectionHighlights = $state<Array<{ userId: string; color: string; rects: Array<{ top: number; left: number; width: number; height: number }> }>>([]);
	let collabUnsub: (() => void) | null = null;
	/** Delay painting remote cursors so content has time to arrive first (cursor often arrives before content over the wire). */
	const CURSOR_PAINT_DELAY_MS = 180;
	let cursorPaintDelayTimer: ReturnType<typeof setTimeout> | null = null;

	export function getHTML(): string {
		return editor?.getHTML() ?? '';
	}

	export function getJSON(): Record<string, unknown> | undefined {
		return editor?.getJSON() as Record<string, unknown> | undefined;
	}

	/** Set content from HTML string or ProseMirror JSON. Never trims or normalizes; empty = null/'' only. */
	export function setContent(htmlOrJson: string | Record<string, unknown> | null | undefined): void {
		if (!editor) return;
		if (htmlOrJson == null || htmlOrJson === '') {
			editor.commands.setContent('<p></p>', { emitUpdate: false });
			return;
		}
		if (typeof htmlOrJson === 'object' && htmlOrJson?.type === 'doc') {
			editor.commands.setContent(htmlOrJson, { emitUpdate: false });
			return;
		}
		const str = String(htmlOrJson);
		editor.commands.setContent(str, { emitUpdate: false });
	}

	function getUrl(item: unknown): string {
		const u = item as { ufsUrl?: string; url?: string };
		return u?.ufsUrl ?? u?.url ?? '';
	}

	function uploadImages(files: File[]): Promise<string[]> {
		if (files.length === 0) return Promise.resolve([]);
		return uploadFiles('kbImage', { files }).then((res) =>
			(res ?? []).map((item) => getUrl(item)).filter(Boolean)
		);
	}

	function sendContentCursor(): void {
		if (!entityType || !entityId || !apiBaseUrl) return;
		onBeforeSendCursor?.();
		try {
			const ws = getWSClient(apiBaseUrl);
			if (!ws.isConnected()) return;
			const from = editor?.state.selection?.from ?? 0;
			const to = editor?.state.selection?.to ?? from;
			ws.updateCursor(entityType, entityId, 'content', from, from, to);
		} catch (_) {}
	}

	function sendContentCursorThrottled(e: InstanceType<typeof Editor>): void {
		if (!entityType || !entityId || !apiBaseUrl) return;
		const from = e.state.selection?.from ?? 0;
		const to = e.state.selection?.to ?? from;
		const now = Date.now();
		const run = () => {
			lastCursorSend = Date.now();
			cursorThrottleTimer = null;
			onBeforeSendCursor?.();
			try {
				const ws = getWSClient(apiBaseUrl);
				if (ws.isConnected()) ws.updateCursor(entityType!, entityId!, 'content', from, from, to);
			} catch (_) {}
		};
		if (now - lastCursorSend >= CURSOR_THROTTLE_MS) run();
		else if (!cursorThrottleTimer) cursorThrottleTimer = setTimeout(run, CURSOR_THROTTLE_MS - (now - lastCursorSend));
	}

	onMount(() => {
		if (!element) return;

		const handlePaste = (view: import('@tiptap/pm/view').EditorView, event: ClipboardEvent) => {
			const items = Array.from(event.clipboardData?.items ?? []);
			const files = items
				.filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
				.map((item) => item.getAsFile())
				.filter((f): f is File => !!f?.size);
			if (files.length === 0) return false;
			uploadImages(files).then((urls) => {
				if (urls.length === 0) return;
				const { schema } = view.state;
				const { from, to } = view.state.selection;
				let tr = view.state.tr.delete(from, to);
				let pos = from;
				for (const src of urls) {
					const node = schema.nodes.image.create({ src });
					tr = tr.insert(pos, node);
					pos += node.nodeSize;
				}
				view.dispatch(tr);
			}).catch(console.error);
			return true;
		};

		const handleDrop = (view: import('@tiptap/pm/view').EditorView, event: DragEvent) => {
			const files = Array.from(event.dataTransfer?.files ?? []).filter(
				(f) => f.size && f.type.startsWith('image/')
			);
			if (files.length === 0) return false;
			uploadImages(files).then((urls) => {
				if (urls.length === 0) return;
				const { schema } = view.state;
				const { from, to } = view.state.selection;
				let tr = view.state.tr.delete(from, to);
				let pos = from;
				for (const src of urls) {
					const node = schema.nodes.image.create({ src });
					tr = tr.insert(pos, node);
					pos += node.nodeSize;
				}
				view.dispatch(tr);
			}).catch(console.error);
			return true;
		};

		editor = new Editor({
			element,
			content: value?.trim() ? value : undefined,
			editable: !disabled,
			extensions: [
				StarterKit.configure({
					codeBlock: false,
					heading: { levels: [1, 2, 3, 4] },
					bulletList: { HTMLAttributes: { class: 'list-disc' } },
					orderedList: { HTMLAttributes: { class: 'list-decimal' } },
					link: {
						openOnClick: false,
						HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer nofollow' }
					}
				}),
				Image.extend({
					addNodeView() {
						const parent = this;
						if (!parent.options.resize || !parent.options.resize.enabled || typeof document === 'undefined') return null;
						const { directions, minWidth, minHeight, alwaysPreserveAspectRatio } = parent.options.resize;
						return ({ node, getPos, HTMLAttributes, editor }) => {
							const el = document.createElement('img');
							Object.entries(HTMLAttributes).forEach(([key, value]) => {
								if (value != null && key !== 'width' && key !== 'height') el.setAttribute(key, String(value));
							});
							el.src = HTMLAttributes.src ?? '';
							if (node.attrs.width != null && node.attrs.height != null) {
								el.style.width = `${node.attrs.width}px`;
								el.style.height = `${node.attrs.height}px`;
							}
							const nodeView = new ResizableNodeView({
								element: el,
								editor,
								node,
								getPos,
								onResize: (width, height) => {
									el.style.width = `${width}px`;
									el.style.height = `${height}px`;
								},
								onCommit: (width, height) => {
									const pos = getPos();
									if (pos === undefined) return;
									editor.chain().setNodeSelection(pos).updateAttributes(parent.name, { width, height }).run();
								},
								onUpdate: (updatedNode) => {
									if (updatedNode.type !== node.type) return false;
									if (updatedNode.attrs.width != null && updatedNode.attrs.height != null) {
										el.style.width = `${updatedNode.attrs.width}px`;
										el.style.height = `${updatedNode.attrs.height}px`;
									}
									return true;
								},
								options: {
									directions: directions ?? ['bottom-left', 'bottom-right', 'top-left', 'top-right'],
									min: { width: minWidth ?? 50, height: minHeight ?? 50 },
									preserveAspectRatio: alwaysPreserveAspectRatio === true
								}
							});
							const dom = nodeView.dom as HTMLElement;
							dom.style.visibility = 'hidden';
							dom.style.pointerEvents = 'none';
							el.onload = () => {
								dom.style.visibility = '';
								dom.style.pointerEvents = '';
							};
							return nodeView;
						};
					}
				}).configure({
					HTMLAttributes: { class: 'max-w-full h-auto rounded-md' },
					resize: {
						enabled: true,
						directions: ['bottom-left', 'bottom-right', 'top-left', 'top-right'],
						minWidth: 50,
						minHeight: 50,
						alwaysPreserveAspectRatio: true
					}
				}),
				TextStyle,
				FontSize,
				TextAlign.configure({ types: ['heading', 'paragraph'] }),
				TaskList.configure({ HTMLAttributes: { class: 'list-none pl-0' } }),
				TaskItem.configure({
					nested: true,
					HTMLAttributes: { class: 'flex items-start gap-2' }
				}),
				Placeholder.configure({
					emptyEditorClass: 'is-empty',
					placeholder: () => placeholder
				})
			],
			editorProps: {
				attributes: {
					class:
						'min-h-[200px] p-3 prose prose-sm max-w-none focus:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2'
				},
				handlePaste,
				handleDrop
			},
			onFocus: () => {
				onFocus?.();
				sendContentCursor();
			},
			onBlur: () => {
				onBlur?.();
			},
			onTransaction: ({ editor: e }) => {
				editor = e;
				onContentChange?.(e.getHTML());
				sendContentCursorThrottled(e);
			}
		});
	});

	onDestroy(() => {
		cursorThrottleTimer && clearTimeout(cursorThrottleTimer);
		cursorPaintDelayTimer && clearTimeout(cursorPaintDelayTimer);
		collabUnsub?.();
		editor?.destroy();
		editor = undefined;
	});

	$effect(() => {
		const et = entityType;
		const eid = entityId;
		if (!et || !eid) return;
		collabUnsub?.();
		const store = collabCursors(et, eid);
		collabUnsub = store.subscribe((map) => {
			cursorMap = map ?? new Map();
		});
		return () => {
			collabUnsub?.();
			collabUnsub = null;
		};
	});

	function updateCursorPositions(): void {
		const ed = editor;
		const wrapper = contentWrapperEl;
		if (!ed?.view || !wrapper || ed.isDestroyed) {
			cursorPositions = [];
			selectionHighlights = [];
			return;
		}
		const cursorList: Array<{ userId: string; top: number; left: number; height: number }> = [];
		const highlightList: Array<{ userId: string; color: string; rects: Array<{ top: number; left: number; width: number; height: number }> }> = [];
		const contentField = 'content';
		const docSize = ed.state.doc.content.size;
		const maxSafePos = docSize > 0 ? docSize - 1 : 0;
		const wrapperRect = wrapper.getBoundingClientRect();

		for (const [userId, entries] of cursorMap) {
			if (currentUserId && userId === currentUserId) continue;
			const entry = entries?.find((e) => e?.field === contentField);
			if (!entry) continue;

			const startRaw = Math.max(0, entry.selectionStart ?? entry.position ?? 0);
			const endRaw = Math.max(0, entry.selectionEnd ?? entry.position ?? 0);
			let from = Math.min(startRaw, endRaw);
			let to = Math.max(startRaw, endRaw);
			from = Math.min(from, docSize);
			to = Math.min(to, docSize);
			if (from > maxSafePos) from = maxSafePos;
			if (to > maxSafePos) to = maxSafePos;

			if (from < to) {
				try {
					const start = ed.view.domAtPos(from);
					const end = ed.view.domAtPos(to);
					const range = document.createRange();
					range.setStart(start.node, start.offset);
					range.setEnd(end.node, end.offset);
					const clientRects = range.getClientRects();
					const rects: Array<{ top: number; left: number; width: number; height: number }> = [];
					for (let i = 0; i < clientRects.length; i++) {
						const r = clientRects[i];
						if (r.width > 0 && r.height > 0) {
							rects.push({
								top: r.top - wrapperRect.top,
								left: r.left - wrapperRect.left,
								width: r.width,
								height: r.height
							});
						}
					}
					if (rects.length > 0) {
						highlightList.push({ userId, color: colorFromId(userId), rects });
					}
				} catch (_) {}
			}

			let pos = Math.max(0, entry.position ?? entry.selectionStart ?? 0);
			pos = Math.min(pos, docSize);
			if (pos > maxSafePos) pos = maxSafePos;
			try {
				if (pos > 0) {
					const resolved = ed.state.doc.resolve(pos);
					const parent = resolved.node(resolved.depth);
					if (parent.isBlock && resolved.parentOffset === 0) {
						pos = pos - 1;
					}
				}
				const coords = ed.view.coordsAtPos(pos);
				cursorList.push({
					userId,
					top: coords.top - wrapperRect.top,
					left: coords.left - wrapperRect.left,
					height: coords.bottom - coords.top
				});
			} catch (_) {}
		}
		cursorPositions = cursorList;
		selectionHighlights = highlightList;
	}

	$effect(() => {
		cursorMap;
		editor;
		contentWrapperEl;
		if (contentFocused) {
			cursorPositions = [];
			return;
		}
		cursorPaintDelayTimer && clearTimeout(cursorPaintDelayTimer);
		cursorPaintDelayTimer = setTimeout(() => {
			cursorPaintDelayTimer = null;
			tick().then(updateCursorPositions);
		}, CURSOR_PAINT_DELAY_MS);
		return () => {
			cursorPaintDelayTimer && clearTimeout(cursorPaintDelayTimer);
			cursorPaintDelayTimer = null;
		};
	});

	// Sync value prop into editor when it changes (e.g. loading saved article). Do not trim.
	$effect(() => {
		const next = value != null && value !== '' ? value : '<p></p>';
		const ed = untrack(() => editor);
		if (!ed || ed.isDestroyed) return;
		if (next === ed.getHTML()) return;
		untrack(() => ed.commands.setContent(next, { emitUpdate: false }));
	});

	// Keep editable in sync when disabled prop changes
	$effect(() => {
		const ed = untrack(() => editor);
		if (!ed || ed.isDestroyed) return;
		untrack(() => ed.setEditable(!disabled, false));
	});

	function triggerImageUpload() {
		imageInput?.click();
	}

	async function onImageInputChange(e: Event) {
		const input = e.target as HTMLInputElement;
		const files = Array.from(input.files ?? []).filter(
			(f) => f.size && f.type.startsWith('image/')
		);
		input.value = '';
		if (files.length === 0 || !editor || editor.isDestroyed) return;
		const urls = await uploadImages(files);
		if (urls.length === 0) return;
		const content = urls.map((src) => ({ type: 'image', attrs: { src } }));
		editor.chain().focus().insertContent(content).run();
	}

	const fontSizes = ['12px', '14px', '16px', '18px', '24px'];
</script>

<div class="guild-kb-editor flex flex-col rounded-md border border-input overflow-hidden bg-background">
	{#if editor && !editor.isDestroyed && !disabled}
		<div
			class="flex flex-shrink-0 flex-wrap items-center gap-0.5 border-b border-input bg-muted/30 p-1"
			role="toolbar"
		>
			<!-- Headings & paragraph -->
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Heading 1"
				onclick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
				className={editor?.isActive('heading', { level: 1 }) ? 'bg-muted' : ''}
			>
				<Heading1 class="h-4 w-4" />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Heading 2"
				onclick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
				className={editor?.isActive('heading', { level: 2 }) ? 'bg-muted' : ''}
			>
				<Heading2 class="h-4 w-4" />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Heading 3"
				onclick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
				className={editor?.isActive('heading', { level: 3 }) ? 'bg-muted' : ''}
			>
				<Heading3 class="h-4 w-4" />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Paragraph"
				onclick={() => editor?.chain().focus().setParagraph().run()}
				className={editor?.isActive('paragraph') ? 'bg-muted' : ''}
			>
				<Pilcrow class="h-4 w-4" />
			</Button>

			<span class="mx-0.5 h-5 w-px bg-border" aria-hidden="true"></span>

			<!-- Format -->
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Bold"
				onclick={() => editor?.chain().focus().toggleBold().run()}
				className={editor?.isActive('bold') ? 'bg-muted' : ''}
			>
				<Bold class="h-4 w-4" />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Italic"
				onclick={() => editor?.chain().focus().toggleItalic().run()}
				className={editor?.isActive('italic') ? 'bg-muted' : ''}
			>
				<Italic class="h-4 w-4" />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Underline"
				onclick={() => editor?.chain().focus().toggleUnderline().run()}
				className={editor?.isActive('underline') ? 'bg-muted' : ''}
			>
				<Underline class="h-4 w-4" />
			</Button>

			<span class="mx-0.5 h-5 w-px bg-border" aria-hidden="true"></span>

			<!-- Lists -->
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Bullet list"
				onclick={() => editor?.chain().focus().toggleBulletList().run()}
				className={editor?.isActive('bulletList') ? 'bg-muted' : ''}
			>
				<List class="h-4 w-4" />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Numbered list"
				onclick={() => editor?.chain().focus().toggleOrderedList().run()}
				className={editor?.isActive('orderedList') ? 'bg-muted' : ''}
			>
				<ListOrdered class="h-4 w-4" />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Task list"
				onclick={() => editor?.chain().focus().toggleTaskList().run()}
				className={editor?.isActive('taskList') ? 'bg-muted' : ''}
			>
				<ListChecks class="h-4 w-4" />
			</Button>

			<span class="mx-0.5 h-5 w-px bg-border" aria-hidden="true"></span>

			<!-- Alignment -->
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Align left"
				onclick={() => editor?.chain().focus().setTextAlign('left').run()}
				className={editor?.isActive({ textAlign: 'left' }) ? 'bg-muted' : ''}
			>
				<AlignLeft class="h-4 w-4" />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Align center"
				onclick={() => editor?.chain().focus().setTextAlign('center').run()}
				className={editor?.isActive({ textAlign: 'center' }) ? 'bg-muted' : ''}
			>
				<AlignCenter class="h-4 w-4" />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Align right"
				onclick={() => editor?.chain().focus().setTextAlign('right').run()}
				className={editor?.isActive({ textAlign: 'right' }) ? 'bg-muted' : ''}
			>
				<AlignRight class="h-4 w-4" />
			</Button>

			<span class="mx-0.5 h-5 w-px bg-border" aria-hidden="true"></span>

			<!-- Font size (simple dropdown) -->
			<select
				class="h-8 rounded-md border border-input bg-background px-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
				title="Font size"
				onchange={(e) => {
					const v = (e.currentTarget as HTMLSelectElement).value;
					if (v) editor?.chain().focus().setFontSize(v).run();
				}}
			>
				<option value="">Size</option>
				{#each fontSizes as size}
					<option value={size}>{size}</option>
				{/each}
			</select>

			<!-- Image -->
			<input
				type="file"
				accept="image/*"
				multiple
				class="hidden"
				bind:this={imageInput}
				onchange={onImageInputChange}
			/>
			<Button
				variant="ghost"
				size="icon"
				class="h-8 w-8"
				title="Insert image(s) — multiple allowed; paste/drop supported; drag corners to resize"
				onclick={triggerImageUpload}
			>
				<ImageIcon class="h-4 w-4" />
			</Button>
		</div>
	{/if}

	<div
		class={cn(
			'relative flex-1 min-h-[200px] overflow-auto',
			disabled && 'pointer-events-none opacity-70'
		)}
		bind:this={contentWrapperEl}
	>
		<div
			class={cn(
				'edra-kb-content min-h-[200px] flex-1 overflow-auto',
				disabled && 'pointer-events-none opacity-70'
			)}
			bind:this={element}
		></div>
		{#if entityType && entityId && !contentFocused && (cursorPositions.length > 0 || selectionHighlights.length > 0)}
			<div
				class="absolute inset-0 pointer-events-none overflow-visible rounded-b-md px-3 py-3 box-border"
				aria-hidden="true"
			>
				{#each selectionHighlights as { userId, color, rects }}
					{#each rects as { top, left, width, height }}
						<div
							class="absolute rounded-sm transition-all duration-75"
							style="top: {top}px; left: {left}px; width: {width}px; height: {height}px; background-color: {color}; opacity: 0.25;"
						></div>
					{/each}
				{/each}
				{#each cursorPositions as { userId, top, left, height }}
					{@const color = colorFromId(userId)}
					{@const profile = memberProfiles?.[userId]}
					<div
						class="absolute w-0.5 rounded-full transition-all duration-75"
						style="top: {top}px; left: {left}px; height: {height}px; background-color: {color};"
					></div>
					<div
						class="absolute flex items-center gap-1 rounded-full border-2 border-background shadow-sm transition-all duration-75 text-[10px] font-medium text-white whitespace-nowrap px-1.5 py-0.5"
						style="top: {Math.max(0, top - 22)}px; left: {left}px; background-color: {color};"
						title={profile?.user_name ?? 'Editing'}
					>
						{#if profile?.avatar_url}
							<Avatar class="size-4 rounded-full ring-1 ring-white/50 shrink-0">
								<AvatarImage src={profile.avatar_url} alt={profile?.user_name} />
								<AvatarFallback class="text-[8px] bg-white/30">{userId?.slice(-2) ?? '?'}</AvatarFallback>
							</Avatar>
						{:else}
							<span class="flex size-4 items-center justify-center rounded-full bg-white/30 text-[9px]">{userId?.slice(-2) ?? '?'}</span>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
	</div>
</div>

<style>
	.edra-kb-content :global(.tiptap) {
		min-height: 200px;
	}
	/* Resize handles for images (Tiptap ResizableNodeView) */
	.edra-kb-content :global([data-resize-handle]) {
		width: 12px;
		height: 12px;
		background: var(--color-primary, hsl(var(--primary)));
		border-radius: 2px;
		opacity: 0.8;
		cursor: nwse-resize;
	}
	.edra-kb-content :global([data-resize-handle]:hover) {
		opacity: 1;
	}
</style>
