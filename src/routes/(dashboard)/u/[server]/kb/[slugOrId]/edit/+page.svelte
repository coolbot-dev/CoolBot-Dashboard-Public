<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { goto } from '$app/navigation';
  import RoleMultiSelect from '$lib/components/ui/RoleMultiSelect.svelte';
  import { Page, PageToolbar, PageState } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { ButtonGroup } from '$lib/components/ui/button-group';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Loader2, Sparkles, Trash2, History, RotateCcw, UserRound, Check, AlertCircle, PanelRightClose, PanelRight, Share2, Copy, CheckCheck } from 'lucide-svelte';
  import { marked } from 'marked';
  import KbCollabIndicator from '$lib/components/kb/KbCollabIndicator.svelte';
  import CollabInput from '$lib/components/roster/CollabInput.svelte';
  import { getWSClient } from '$lib/client/wsClient';
  import { collabRemoteContent, collabActiveUsers } from '$lib/stores/collaborationStore';
  import type { PageData } from './$types';

  const ENTITY_TYPE = 'guild_kb_article';
  const CONTENT_DEBOUNCE_MS = 350;
  const SETTINGS_DEBOUNCE_MS = 400;

  function isEffectivelyEmptyDoc(doc: Record<string, unknown>): boolean {
    if (doc?.type !== 'doc') return true;
    const content = doc.content;
    if (!Array.isArray(content) || content.length === 0) return true;
    if (content.length > 1) return false;
    const first = content[0] as Record<string, unknown> | undefined;
    if (!first || first.type !== 'paragraph') return false;
    const inner = first.content;
    if (!Array.isArray(inner) || inner.length === 0) return true;
    const text = inner[0] as Record<string, unknown> | undefined;
    return !text || (text.type === 'text' && !text.text);
  }

  interface GuildRole {
    object_id: string;
    object_name: string;
  }

  let { data }: { data: PageData } = $props();
  const serverId = $derived(data.serverId);
  const slugOrId = $derived(data.slugOrId);
  const isCreate = $derived(data.isCreate === true);
  const canEdit = $derived(data.canEdit);
  const serverName = $derived((data as any).server?.object_name ?? (data as any).server?.name ?? 'KB');

  let article = $state<{
    id: string;
    slug: string;
    title: string;
    content: string;
    category?: string;
    order: number;
    published?: boolean;
    publicArticle?: boolean;
    viewRoles?: string[];
    ownerId?: string;
    owner?: { id: string; displayName?: string; avatarUrl?: string };
    tags?: string[];
    relatedArticleIds?: string[];
    relatedArticles?: { id?: string; slug: string; title: string }[];
    summary?: string;
  } | null>(null);
  let title = $state('');
  let slugOverride = $state('');
  let category = $state('');
  let published = $state(true);
  let publicArticle = $state(false);
  let viewRoleIds = $state<string[]>([]);
  let tags = $state<string[]>([]);
  let tagInput = $state('');
  let relatedArticleIds = $state<string[]>([]);
  let allArticlesForPick = $state<{ id: string; slug: string; title: string }[]>([]);
  let roles = $state<GuildRole[]>([]);
  let rolesLoading = $state(true);
  let editorRef = $state<any>(null);
  let GuildKbEditorComponent = $state<any>(null);
  let loading = $state(true);
  let saving = $state(false);
  let deleting = $state(false);
  let generating = $state(false);
  let error = $state('');
  let generateQuery = $state('');
  let showDeleteDialog = $state(false);
  let showTransferModal = $state(false);
  let saveStatus: 'saved' | 'not-saved' | 'saving' = $state('saved');
  let lastSaveTime: Date | null = $state(null);
  let isInitialLoad = $state(true);
  let transferNewOwnerId = $state('');
  let transferSubmitting = $state(false);
  let transferError = $state('');
  let editors = $state<{ object_id: string; object_name?: string; user_name?: string; avatar_url?: string }[]>([]);
  let editorsLoading = $state(false);
  const availableEditors = $derived(editors.filter((e) => e.object_id !== article?.ownerId));
  let showGenerateDialog = $state(false);
  let showEmbedDialog = $state(false);
  type EmbedTheme = 'light' | 'dark' | 'grey' | 'classic' | 'league';
  let embedTheme = $state<EmbedTheme>('light');
  let embedBaseUrl = $state('');
  let embedCopiedId = $state<string | null>(null);
  const embedThemeSegment = $derived(embedTheme);
  let sidebarOpen = $state(true);
  /** Draft body from KB suggestion flow (sessionStorage), applied once when editor is ready. */
  let draftContentFromSuggestion = $state<string | null>(null);

  /** Collab: content debounce timer and last applied remote content (skip re-apply from self). */
  let contentDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let collabLastAppliedContentTs = 0;
  let wsEventUnsub: (() => void) | null = null;
  /** True when content editor has focus – do not apply remote content then (avoids overwriting and cursor/space issues). */
  let contentEditorFocused = $state(false);
  /** Toast: "Article updated by X" when we refetch after kb.updated */
  let savedByToast = $state<{ by?: string; at: number } | null>(null);
  let settingsDebounceTimers: Record<string, ReturnType<typeof setTimeout>> = {};
  /** When we apply remote content for a field, set this so we don't immediately send back (avoid echo loop). */
  let lastAppliedRemoteByField: Record<string, number> = {};
  const APPLIED_REMOTE_DEBOUNCE_MS = 600;
  /** Set to true when we receive any remote content (snapshot or live); then we don't push initial state. */
  let hasReceivedRemoteContentForArticle = $state(false);
  let initialPushTimeout: ReturnType<typeof setTimeout> | null = null;
  let lastArticleIdForInitialPush: string | null = null;

  /** Member profiles for collab indicator (userId -> { avatar_url, user_name }). */
  const memberProfiles = $derived.by(() => {
    const map: Record<string, { avatar_url?: string; user_name?: string }> = {};
    for (const e of editors) {
      if (e.object_id) map[e.object_id] = { avatar_url: e.avatar_url, user_name: e.object_name ?? e.user_name };
    }
    return map;
  });

  /** Other users in this article's collab room (for disabling Generate when others are present). */
  let othersInCollabCount = $state(0);
  $effect(() => {
    if (!article?.id || isCreate) {
      othersInCollabCount = 0;
      return;
    }
    const store = collabActiveUsers(ENTITY_TYPE, article.id);
    const unsub = store.subscribe((users) => {
      if (!users || users.size === 0) {
        othersInCollabCount = 0;
        return;
      }
      const currentUserId = (data as any).currentUserDiscordId;
      othersInCollabCount = currentUserId && users.has(currentUserId) ? users.size - 1 : users.size;
    });
    return () => unsub();
  });

  const hasChanges = $derived.by(() => {
    if (!article && !isCreate) return false;
    if (isInitialLoad) return false;
    const currentContent = editorRef?.getHTML?.() ?? '';
    const expectedContent = article?.content ?? '';
    const sameContent = currentContent === expectedContent;
    const sameTitle = title === (article?.title ?? '');
    const sameSlug = slugOverride === (article?.slug ?? '');
    const sameCategory = category === (article?.category ?? '');
    const samePublished = published === (article?.published !== false);
    const samePublicArticle = publicArticle === (article?.publicArticle === true);
    const sameViewRoles = JSON.stringify([...(viewRoleIds || [])].sort()) === JSON.stringify([...(article?.viewRoles ?? [])].sort());
    const sameTags = JSON.stringify([...tags].sort()) === JSON.stringify([...(article?.tags ?? [])].sort());
    const sameRelated = JSON.stringify([...relatedArticleIds].sort()) === JSON.stringify([...(article?.relatedArticleIds ?? [])].sort());
    return !(sameContent && sameTitle && sameSlug && sameCategory && samePublished && samePublicArticle && sameViewRoles && sameTags && sameRelated);
  });

  const saveStatusText = $derived.by(() => {
    if (saveStatus === 'saving') return 'Saving...';
    if (saveStatus === 'saved' && lastSaveTime) return `Saved ${lastSaveTime.toLocaleTimeString()}`;
    if (saveStatus === 'saved') return 'No changes';
    if (saveStatus === 'not-saved') return 'Pending changes';
    return 'No changes';
  });

  $effect(() => {
    if (isCreate && !article) return;
    if (!article && !isCreate) return;
    if (saving || saveStatus === 'saving') return;
    if (hasChanges) {
      if (saveStatus === 'saved') saveStatus = 'not-saved';
    } else {
      saveStatus = 'saved';
    }
  });

  $effect(() => {
    if (!isCreate || !editorRef || draftContentFromSuggestion == null || draftContentFromSuggestion === '') return;
    const html = marked(draftContentFromSuggestion);
    editorRef.setContent(html);
    draftContentFromSuggestion = null;
  });

  /** Collab: subscribe to remote content for body. Full-doc sync only; never apply empty or invalid content so we don't clear the editor. */
  $effect(() => {
    if (!article?.id || isCreate || !canEdit) return;
    const currentUserId = (data as any).currentUserDiscordId ?? null;
    const store = collabRemoteContent(ENTITY_TYPE, article.id, 'content');
    const unsub = store.subscribe((update) => {
      if (!update || (currentUserId && update.userId === currentUserId)) return;
      hasReceivedRemoteContentForArticle = true;
      if (!editorRef?.setContent) return;
      if (update.ts <= collabLastAppliedContentTs) return;
      if (contentEditorFocused) return; // do not overwrite while user is typing in content
      const raw = update.content ?? '';
      if (raw === '') return; // never clear editor from empty remote; keep existing content (API or local)
      let applied: string | Record<string, unknown> = raw;
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.type === 'doc') {
          if (isEffectivelyEmptyDoc(parsed)) return; // don't overwrite with empty doc
          applied = parsed;
        }
      } catch {
        // not JSON; if it looks like HTML we could use as HTML; else skip to avoid corrupting
        if (raw.length < 10 || !raw.includes('<')) return;
      }
      const currentJson = editorRef.getJSON?.();
      const currentStr = currentJson != null ? JSON.stringify(currentJson) : '';
      if (currentStr === raw) return;
      collabLastAppliedContentTs = update.ts;
      editorRef.setContent(applied);
    });
    return () => unsub();
  });

  /** Collab: when we receive remote content for title (e.g. from snapshot), mark so we don't overwrite with initial push. */
  $effect(() => {
    if (!article?.id || isCreate || !canEdit) return;
    const currentUserId = (data as any).currentUserDiscordId ?? null;
    const store = collabRemoteContent(ENTITY_TYPE, article.id, 'title');
    const unsub = store.subscribe((update) => {
      if (update && currentUserId && update.userId !== currentUserId) hasReceivedRemoteContentForArticle = true;
    });
    return () => unsub();
  });

  /** Collab: subscribe to remote settings (slug, category, publicArticle, viewRoles, tags, relatedArticleIds) and apply. */
  $effect(() => {
    if (!article?.id || isCreate || !canEdit) return;
    const currentUserId = (data as any).currentUserDiscordId ?? null;
    const eid = article.id;
    const unsubs: (() => void)[] = [];

    function applyRemote(field: string, content: string) {
      if (field === 'slug') {
        lastAppliedRemoteByField['slug'] = Date.now();
        slugOverride = content ?? '';
      } else if (field === 'category') {
        lastAppliedRemoteByField['category'] = Date.now();
        category = content ?? '';
      } else if (field === 'publicArticle') {
        lastAppliedRemoteByField['publicArticle'] = Date.now();
        publicArticle = content === 'true';
      } else if (field === 'viewRoles') {
        try {
          const arr = JSON.parse(content || '[]');
          if (Array.isArray(arr)) {
            lastAppliedRemoteByField['viewRoles'] = Date.now();
            viewRoleIds = arr;
          }
        } catch (_) {}
      } else if (field === 'tags') {
        try {
          const arr = JSON.parse(content || '[]');
          if (Array.isArray(arr)) {
            lastAppliedRemoteByField['tags'] = Date.now();
            tags = arr;
          }
        } catch (_) {}
      } else if (field === 'relatedArticleIds') {
        try {
          const arr = JSON.parse(content || '[]');
          if (Array.isArray(arr)) {
            lastAppliedRemoteByField['relatedArticleIds'] = Date.now();
            relatedArticleIds = arr;
          }
        } catch (_) {}
      }
    }

    for (const field of ['slug', 'category', 'publicArticle', 'viewRoles', 'tags', 'relatedArticleIds']) {
      const store = collabRemoteContent(ENTITY_TYPE, eid, field);
      const unsub = store.subscribe((update) => {
        if (!update || (currentUserId && update.userId === currentUserId)) return;
        hasReceivedRemoteContentForArticle = true;
        applyRemote(field, update.content ?? '');
      });
      unsubs.push(unsub);
    }
    return () => unsubs.forEach((u) => u());
  });

  /** Collab: send settings when local state changes (debounced, skip if we just applied remote). */
  function sendSetting(field: string, content: string) {
    if (Date.now() - (lastAppliedRemoteByField[field] ?? 0) < APPLIED_REMOTE_DEBOUNCE_MS) return;
    if (!article?.id || !canEdit || isCreate) return;
    const apiBaseUrl = (data as any).apiBaseUrl ?? '';
    if (!apiBaseUrl) return;
    try {
      const ws = getWSClient(apiBaseUrl);
      if (ws.isConnected()) ws.updateContent(ENTITY_TYPE, article.id, field, content);
    } catch (_) {}
  }

  function debouncedSendSetting(field: string, content: string) {
    const key = `setting_${field}`;
    if (settingsDebounceTimers[key]) clearTimeout(settingsDebounceTimers[key]);
    settingsDebounceTimers[key] = setTimeout(() => {
      delete settingsDebounceTimers[key];
      sendSetting(field, content);
    }, SETTINGS_DEBOUNCE_MS);
  }

  /** After joining the collab room, seed the server snapshot with our state if no one else has (so refreshers get title, content, settings). */
  $effect(() => {
    if (!article?.id || isCreate || !canEdit) return;
    const apiBaseUrl = (data as any).apiBaseUrl ?? '';
    if (!apiBaseUrl) return;
    if (article.id !== lastArticleIdForInitialPush) {
      hasReceivedRemoteContentForArticle = false;
      lastArticleIdForInitialPush = article.id;
    }
    initialPushTimeout && clearTimeout(initialPushTimeout);
    initialPushTimeout = setTimeout(() => {
      initialPushTimeout = null;
      try {
        const ws = getWSClient(apiBaseUrl);
        if (ws.isConnected() && !hasReceivedRemoteContentForArticle) pushInitialCollabState();
      } catch (_) {}
    }, 600);
    return () => {
      initialPushTimeout && clearTimeout(initialPushTimeout);
      initialPushTimeout = null;
    };
  });

  /** When sidebar settings change, broadcast to collab (slug/category use CollabInput and send themselves). */
  $effect(() => {
    if (!article?.id || isCreate || !canEdit) return;
    debouncedSendSetting('publicArticle', publicArticle ? 'true' : 'false');
  });
  $effect(() => {
    if (!article?.id || isCreate || !canEdit) return;
    debouncedSendSetting('viewRoles', JSON.stringify(viewRoleIds ?? []));
  });
  $effect(() => {
    if (!article?.id || isCreate || !canEdit) return;
    debouncedSendSetting('tags', JSON.stringify(tags ?? []));
  });
  $effect(() => {
    if (!article?.id || isCreate || !canEdit) return;
    debouncedSendSetting('relatedArticleIds', JSON.stringify(relatedArticleIds ?? []));
  });

  /** Returns the loaded article (or null) so callers can use it after await. */
  async function loadArticle(): Promise<typeof article> {
    if (!serverId || !slugOrId || isCreate) return null;
    loading = true;
    error = '';
    try {
      const res = await fetch(`/api/guild-kb/${encodeURIComponent(slugOrId)}?guild=${serverId}`);
      const json = await res.json();
      if (!res.ok) {
        error = json.message || 'Article not found';
        article = null;
        return null;
      }
      const d = json.data ?? json;
      const loaded = {
        id: d.id,
        slug: d.slug,
        title: d.title ?? '',
        content: d.content ?? '',
        category: d.category,
        order: d.order ?? 0,
        published: d.published !== false,
        publicArticle: d.publicArticle === true,
        viewRoles: Array.isArray(d.viewRoles) ? d.viewRoles : undefined,
        ownerId: d.ownerId,
        owner: d.owner,
        tags: Array.isArray(d.tags) ? d.tags : undefined,
        relatedArticleIds: Array.isArray(d.relatedArticleIds) ? d.relatedArticleIds : undefined,
        relatedArticles: Array.isArray(d.relatedArticles) ? d.relatedArticles : undefined,
        summary: typeof d.summary === 'string' ? d.summary : undefined,
      };
      article = loaded;
      title = loaded.title;
      slugOverride = loaded.slug ?? '';
      category = loaded.category ?? '';
      published = loaded.published !== false;
      publicArticle = loaded.publicArticle === true;
      viewRoleIds = loaded.viewRoles ?? [];
      tags = loaded.tags ?? [];
      relatedArticleIds = loaded.relatedArticleIds ?? [];
      const now = Date.now();
      lastAppliedRemoteByField['slug'] = now;
      lastAppliedRemoteByField['category'] = now;
      lastAppliedRemoteByField['publicArticle'] = now;
      lastAppliedRemoteByField['viewRoles'] = now;
      lastAppliedRemoteByField['tags'] = now;
      lastAppliedRemoteByField['relatedArticleIds'] = now;
      saveStatus = 'saved';
      lastSaveTime = null;
      setTimeout(() => { isInitialLoad = false; }, 250);
      return loaded;
    } catch (e) {
      error = e instanceof Error ? e.message : 'Failed to load';
      article = null;
      return null;
    } finally {
      loading = false;
    }
  }

  async function loadRoles() {
    if (!serverId) return;
    try {
      const res = await fetch(`/api/guilds/roles?guild=${serverId}`);
      if (res.ok) {
        const json = await res.json();
        const members = json?.data?.members ?? json?.members ?? [];
        roles = members.map((r: any) => ({ object_id: r.object_id || r.id, object_name: r.object_name || r.name || r.id }));
      }
    } catch (_) {}
    rolesLoading = false;
  }

  async function loadEditors() {
    if (!serverId || !canEdit) return;
    editorsLoading = true;
    try {
      const res = await fetch(`/api/guild-kb/editors?guild=${serverId}`);
      if (res.ok) {
        const json = await res.json();
        const list = json?.data?.editors ?? json?.editors ?? [];
        editors = Array.isArray(list) ? list : [];
      } else {
        editors = [];
      }
    } catch (_) {
      editors = [];
    }
    editorsLoading = false;
  }

  async function loadAllArticlesForPick() {
    if (!serverId || !canEdit) return;
    try {
      const res = await fetch(`/api/guild-kb?guild=${serverId}`);
      const json = await res.json();
      if (res.ok) {
        const raw = json.data ?? json;
        allArticlesForPick = (Array.isArray(raw) ? raw : []).filter((a: any) => a.slug !== article?.slug).map((a: any) => ({ id: a.id, slug: a.slug, title: a.title || a.slug }));
      }
    } catch (_) {}
  }

  $effect(() => {
    if (showEmbedDialog && typeof document !== 'undefined') {
      const root = document.documentElement;
      if (root.classList.contains('dark')) embedTheme = 'dark';
      else if (root.classList.contains('light')) embedTheme = 'light';
      else if (root.classList.contains('grey')) embedTheme = 'grey';
      else if (root.classList.contains('classic')) embedTheme = 'classic';
      else if (root.classList.contains('league')) embedTheme = 'league';
      else embedTheme = 'light';
    }
  });

  function copyEmbedText(text: string, id: string) {
    navigator.clipboard.writeText(text).then(
      () => {
        embedCopiedId = id;
        setTimeout(() => (embedCopiedId = null), 2000);
      },
      () => {}
    );
  }

  function sendCollabContent(payload: string) {
    if (!article?.id || !canEdit || isCreate) return;
    const apiBaseUrl = (data as any).apiBaseUrl ?? '';
    if (!apiBaseUrl) return;
    try {
      const ws = getWSClient(apiBaseUrl);
      if (ws.isConnected()) ws.updateContent(ENTITY_TYPE, article.id, 'content', payload ?? '');
    } catch (_) {}
  }

  /**
   * Seed the collab snapshot with title + settings only (never content).
   * Content is full-doc and only sent on user edit (debounced). We must not push editor
   * state here: the editor may not be ready yet, so getJSON() could be empty/default and
   * would overwrite good snapshot content. New joiners get content from snapshot (if any)
   * or from the article loaded by the API.
   */
  function pushInitialCollabState() {
    if (!article?.id || !canEdit || isCreate) return;
    const apiBaseUrl = (data as any).apiBaseUrl ?? '';
    if (!apiBaseUrl) return;
    try {
      const ws = getWSClient(apiBaseUrl);
      if (!ws.isConnected()) return;
      ws.updateContent(ENTITY_TYPE, article.id, 'title', title ?? '');
      ws.updateContent(ENTITY_TYPE, article.id, 'slug', slugOverride ?? '');
      ws.updateContent(ENTITY_TYPE, article.id, 'category', category ?? '');
      ws.updateContent(ENTITY_TYPE, article.id, 'publicArticle', publicArticle ? 'true' : 'false');
      ws.updateContent(ENTITY_TYPE, article.id, 'viewRoles', JSON.stringify(viewRoleIds ?? []));
      ws.updateContent(ENTITY_TYPE, article.id, 'tags', JSON.stringify(tags ?? []));
      ws.updateContent(ENTITY_TYPE, article.id, 'relatedArticleIds', JSON.stringify(relatedArticleIds ?? []));
    } catch (_) {}
  }

  /** Send editor content as JSON so spaces and structure are preserved (HTML parsing collapses spaces). */
  function debouncedSendContent(_?: string) {
    if (contentDebounceTimer) clearTimeout(contentDebounceTimer);
    contentDebounceTimer = setTimeout(() => {
      contentDebounceTimer = null;
      const json = editorRef?.getJSON?.();
      const payload = json != null ? JSON.stringify(json) : '';
      sendCollabContent(payload);
    }, CONTENT_DEBOUNCE_MS);
  }

  /** Flush pending content to wire so cursor is never sent ahead of text. */
  function flushContentBeforeCursor() {
    if (contentDebounceTimer) {
      clearTimeout(contentDebounceTimer);
      contentDebounceTimer = null;
      const json = editorRef?.getJSON?.();
      sendCollabContent(json != null ? JSON.stringify(json) : '');
    }
  }

  function sendContentCursor() {
    contentEditorFocused = true;
    if (!article?.id || !canEdit || isCreate) return;
    const apiBaseUrl = (data as any).apiBaseUrl ?? '';
    if (!apiBaseUrl) return;
    try {
      const ws = getWSClient(apiBaseUrl);
      if (ws.isConnected()) ws.updateCursor(ENTITY_TYPE, article.id, 'content', 0, 0, 0);
    } catch (_) {}
  }

  function onContentEditorBlur() {
    contentEditorFocused = false;
  }

  onMount(() => {
    embedBaseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    import('$lib/components/GuildKbEditor.svelte').then((m) => {
      GuildKbEditorComponent = m.default;
    });
    if (isCreate) {
      loading = false;
      isInitialLoad = false;
      if (data.titleFromQuery) {
        try {
          title = decodeURIComponent(data.titleFromQuery);
        } catch (_) {
          title = data.titleFromQuery;
        }
      }
      if (typeof sessionStorage !== 'undefined') {
        const stored = sessionStorage.getItem('kb_draft_content');
        if (stored) {
          draftContentFromSuggestion = stored;
          sessionStorage.removeItem('kb_draft_content');
        }
        sessionStorage.removeItem('kb_draft_title');
      }
    } else {
      loadArticle();
    }
    loadRoles();
    if (canEdit) {
      loadEditors();
      loadAllArticlesForPick(); // for related-articles multi-select (existing + create)
    }
  });

  /** After article is loaded: subscribe to kb.updated to refetch when another user saves. */
  $effect(() => {
    const art = article;
    const sid = serverId;
    const apiBaseUrl = (data as any).apiBaseUrl ?? '';
    if (!art?.id || !sid || !apiBaseUrl || isCreate || !canEdit) return;
    try {
      wsEventUnsub?.();
      wsEventUnsub = getWSClient(apiBaseUrl).onEvent((event: { eventType: string; guildId?: string; payload?: { articleId?: string; updatedBy?: string; action?: string } }): void => {
        if (event.eventType !== 'kb.updated') return;
        if (event.guildId !== sid || event.payload?.articleId !== art.id) return;
        const updatedBy = event.payload?.updatedBy;
        const action = event.payload?.action ?? 'updated';
        loadArticle().then((loaded) => {
          if (loaded?.content != null && editorRef?.setContent) {
            editorRef.setContent(loaded.content !== '' ? loaded.content : '<p></p>');
          }
          if (action === 'updated' || action === 'revision_restored') {
            savedByToast = { by: updatedBy ?? undefined, at: Date.now() };
            setTimeout(() => { savedByToast = null; }, 4500);
          }
        });
      });
    } catch (_) {}
    return () => {
      wsEventUnsub?.();
      wsEventUnsub = null;
    };
  });

  onDestroy(() => {
    if (contentDebounceTimer) clearTimeout(contentDebounceTimer);
    initialPushTimeout && clearTimeout(initialPushTimeout);
    Object.values(settingsDebounceTimers).forEach((t) => clearTimeout(t));
    wsEventUnsub?.();
  });

  async function generateDraft() {
    const query = generateQuery.trim() || title.trim();
    if (!query) {
      error = 'Enter a topic or use the article title';
      return;
    }
    generating = true;
    error = '';
    try {
      const res = await fetch('/api/guild-kb/generate-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild: serverId, query }),
      });
      const json = await res.json();
      if (!res.ok) {
        error = json.message || 'Failed to generate draft';
        return;
      }
      const draft = json.data?.draft ?? json.draft ?? '';
      const format = json.data?.format ?? json.format ?? 'markdown';
      if (draft) {
        const html = format === 'markdown' ? marked(draft) : draft;
        editorRef?.setContent(html);
      }
    } catch (e) {
      error = e instanceof Error ? e.message : 'Failed to generate';
    } finally {
      generating = false;
    }
  }

  async function save(asDraft: boolean) {
    if (!title.trim()) {
      error = 'Title is required';
      return;
    }
    if (!isCreate && !article) return;
    saving = true;
    error = '';
    try {
      const content = editorRef?.getHTML() ?? (article?.content ?? '');
      if (isCreate) {
        const res = await fetch('/api/guild-kb', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            guild: serverId,
            title: title.trim(),
            content,
            slug: slugOverride.trim() || undefined,
            category: category.trim() || undefined,
            order: 0,
            published: !asDraft,
            publicArticle,
            viewRoles: viewRoleIds,
            tags,
            relatedArticleIds,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          error = json.message || 'Failed to create article';
          return;
        }
        const newSlug = json.data?.slug ?? json.slug;
        if (newSlug) goto(asDraft ? `/u/${serverId}/kb/${encodeURIComponent(newSlug)}/edit` : `/u/${serverId}/kb/${encodeURIComponent(newSlug)}`);
        else goto(`/u/${serverId}/kb`);
      } else {
        const res = await fetch(`/api/guild-kb/${encodeURIComponent(slugOrId)}?guild=${serverId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            content,
            slug: slugOverride.trim() || undefined,
            category: category.trim() || undefined,
            order: 0,
            published: asDraft ? false : true,
            publicArticle,
            viewRoles: viewRoleIds,
            tags,
            relatedArticleIds,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          error = json.message || 'Failed to update';
          return;
        }
        published = asDraft ? false : true;
        const newSlug = json.data?.slug ?? json.slug;
        saveStatus = 'saved';
        lastSaveTime = new Date();
        if (newSlug && newSlug !== slugOrId) goto(`/u/${serverId}/kb/${encodeURIComponent(newSlug)}/edit`);
        else if (article) {
          article = {
            ...article,
            title: title.trim(),
            content,
            slug: newSlug ?? article.slug,
            category: category.trim() || article.category,
            published,
            publicArticle,
            viewRoles: [...viewRoleIds],
            tags: [...tags],
            relatedArticleIds: [...relatedArticleIds],
          };
        }
      }
    } catch (e) {
      error = e instanceof Error ? e.message : 'Failed to save';
      saveStatus = 'not-saved';
    } finally {
      saving = false;
    }
  }

  async function deleteArticle() {
    if (!article) return;
    deleting = true;
    error = '';
    try {
      const res = await fetch(`/api/guild-kb/${encodeURIComponent(slugOrId)}?guild=${serverId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = await res.json();
        error = json.message || 'Failed to move to trash';
        return;
      }
      goto(`/u/${serverId}/kb`);
    } catch (e) {
      error = e instanceof Error ? e.message : 'Failed to delete';
    } finally {
      deleting = false;
    }
  }

  async function transferOwnership() {
    const newId = transferNewOwnerId.trim();
    if (!newId || !article) return;
    transferError = '';
    transferSubmitting = true;
    try {
      const res = await fetch(`/api/guild-kb/${encodeURIComponent(slugOrId)}/transfer?guild=${serverId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newOwnerId: newId }),
      });
      const json = await res.json();
      if (!res.ok) {
        transferError = json.message || 'Failed to transfer';
        return;
      }
      showTransferModal = false;
      transferNewOwnerId = '';
      await loadArticle();
    } catch (e) {
      transferError = e instanceof Error ? e.message : 'Failed to transfer';
    } finally {
      transferSubmitting = false;
    }
  }
</script>

<svelte:head>
  <title>{isCreate ? 'New article' : `Edit: ${article?.title ?? 'Article'}`} - Guild KB</title>
</svelte:head>

<Page class="overflow-hidden">
  {#if loading}
    <PageState variant="loading" skeleton="form" />
  {:else if error && !article && !isCreate}
    <PageState variant="error" title="Article unavailable" message={error} />
  {:else if isCreate || article}
    <!-- Top bar: save status, History, Save draft / Publish group, Cancel, Delete -->
    <PageToolbar>
      {#if canEdit}
        <div class="flex items-center gap-2 text-sm text-muted-foreground flex-1 min-w-0">
          {#if saveStatus === 'saving'}
            <Loader2 class="h-4 w-4 animate-spin" />
          {:else if saveStatus === 'saved'}
            <Check class="h-4 w-4 text-success" />
          {:else if saveStatus === 'not-saved'}
            <AlertCircle class="h-4 w-4 text-warning" />
          {/if}
          <span>{saveStatusText}</span>
          {#if !isCreate && article?.id}
            <KbCollabIndicator
              entityType={ENTITY_TYPE}
              entityId={article.id}
              apiBaseUrl={(data as any).apiBaseUrl ?? ''}
              currentUserId={(data as any).currentUserDiscordId}
              memberProfiles={memberProfiles}
            />
          {/if}
          {#if savedByToast}
            <span class="text-xs text-muted-foreground animate-in fade-in duration-200">
              Article saved{savedByToast.by ? ' by ' + (memberProfiles[savedByToast.by]?.user_name ?? 'User ' + String(savedByToast.by).slice(-6)) : ''}
            </span>
          {/if}
        </div>
        <Button
          variant="outline"
          size="sm"
          onclick={() => (showGenerateDialog = true)}
          title={othersInCollabCount > 0 ? 'Generate is disabled while others are editing' : isCreate ? 'Generate a draft from server context' : 'Regenerate draft from server context'}
          disabled={othersInCollabCount > 0}
        >
          <Sparkles class="h-4 w-4 mr-1" />
          Generate
        </Button>
        {#if !isCreate}
          <Button variant="outline" size="sm" onclick={() => goto(`/u/${serverId}/kb/${encodeURIComponent(slugOrId)}/edit/history`)} title="Revision history">
            <History class="h-4 w-4 mr-1" />
            History
          </Button>
        {/if}
        <ButtonGroup>
          <Button variant="outline" size="sm" onclick={() => save(true)} disabled={saving}>
            {#if saving}<Loader2 class="h-4 w-4 mr-1 animate-spin" />{/if}
            Save as draft
          </Button>
          <Button size="sm" onclick={() => save(false)} disabled={saving}>
            {#if saving}<Loader2 class="h-4 w-4 mr-1 animate-spin" />{/if}
            Publish
          </Button>
        </ButtonGroup>
        <Button variant="outline" size="sm" onclick={() => goto(isCreate ? `/u/${serverId}/kb` : `/u/${serverId}/kb/${encodeURIComponent(slugOrId)}`)}>Cancel</Button>
        <Button variant="ghost" size="sm" onclick={() => (sidebarOpen = !sidebarOpen)} title={sidebarOpen ? 'Close settings' : 'Open settings'}>
          {#if sidebarOpen}
            <PanelRightClose class="h-4 w-4 mr-1" />
            Settings
          {:else}
            <PanelRight class="h-4 w-4 mr-1" />
            Settings
          {/if}
        </Button>
        {#if !isCreate}
          <Button variant="destructive" size="sm" disabled={deleting} onclick={() => (showDeleteDialog = true)}>
            {#if deleting}<Loader2 class="h-4 w-4 mr-1 animate-spin" />{/if}
            <Trash2 class="h-4 w-4 mr-1" />
            Delete
          </Button>
          <Dialog.Root bind:open={showDeleteDialog}>
            <Dialog.Content>
              <Dialog.Header>
                <Dialog.Title>Move to trash?</Dialog.Title>
                <Dialog.Description>You can restore this article from the Trash later.</Dialog.Description>
              </Dialog.Header>
              <div class="flex justify-end gap-2 mt-4">
                <Button variant="outline" onclick={() => (showDeleteDialog = false)}>Cancel</Button>
                <Button variant="destructive" onclick={async () => { showDeleteDialog = false; await deleteArticle(); }}>Delete</Button>
              </div>
            </Dialog.Content>
          </Dialog.Root>
        {/if}

        <!-- Embed & share dialog -->
        <Dialog.Root bind:open={showEmbedDialog}>
          <Dialog.Content class="!max-w-lg max-h-[90vh] overflow-y-auto">
            <Dialog.Header>
              <Dialog.Title>Embed & share</Dialog.Title>
              <Dialog.Description>Theme is in the path (e.g. /embed/light/kb/…). Same themes as the dashboard; works in iframes and static HTML.</Dialog.Description>
            </Dialog.Header>
            <div class="space-y-4 py-2">
              <div class="grid gap-2">
                <Label for="embed-theme">Theme</Label>
                <select id="embed-theme" class="w-full border rounded-md px-3 py-2 text-sm bg-background border-input" bind:value={embedTheme}>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="grey">Grey</option>
                  <option value="classic">Classic</option>
                  <option value="league">League</option>
                </select>
              </div>
              {#if embedBaseUrl}
                {@const listUrl = `${embedBaseUrl}/embed/${embedThemeSegment}/kb/${serverId}`}
                {@const articleUrl = !isCreate && (article?.slug ?? slugOrId) ? `${embedBaseUrl}/embed/${embedThemeSegment}/kb/${serverId}/${encodeURIComponent(article?.slug ?? slugOrId)}` : ''}
                {@const listIframe = `<iframe src="${listUrl}" title="Knowledge Base" width="100%" height="500" frameborder="0"></iframe>`}
                {@const safeTitle = ((article?.title ?? title) || 'Article').replace(/"/g, '&quot;')}
                {@const articleIframe = articleUrl ? `<iframe src="${articleUrl}" title="${safeTitle}" width="100%" height="500" frameborder="0"></iframe>` : ''}

              <div class="grid gap-2">
                <Label class="text-xs">Public link (article list)</Label>
                <div class="flex gap-2">
                  <Input readonly value={listUrl} class="font-mono text-xs flex-1 min-w-0" />
                  <Button variant="outline" size="icon" class="shrink-0" onclick={() => copyEmbedText(listUrl, 'link-list')} title="Copy">
                    {#if embedCopiedId === 'link-list'}<CheckCheck class="h-4 w-4 text-success" />{:else}<Copy class="h-4 w-4" />{/if}
                  </Button>
                </div>
              </div>
              {#if articleUrl}
                <div class="grid gap-2">
                  <Label class="text-xs">Public link (this article)</Label>
                  <div class="flex gap-2">
                    <Input readonly value={articleUrl} class="font-mono text-xs flex-1 min-w-0" />
                    <Button variant="outline" size="icon" class="shrink-0" onclick={() => copyEmbedText(articleUrl, 'link-article')} title="Copy">
                      {#if embedCopiedId === 'link-article'}<CheckCheck class="h-4 w-4 text-success" />{:else}<Copy class="h-4 w-4" />{/if}
                    </Button>
                  </div>
                </div>
              {/if}
              <div class="grid gap-2">
                <Label class="text-xs">Iframe code (article list)</Label>
                <div class="flex gap-2">
                  <textarea readonly class="flex-1 min-h-[72px] rounded-md border border-input bg-muted/30 px-3 py-2 font-mono text-xs resize-y" value={listIframe}></textarea>
                  <Button variant="outline" size="icon" class="shrink-0 self-start" onclick={() => copyEmbedText(listIframe, 'iframe-list')} title="Copy">
                    {#if embedCopiedId === 'iframe-list'}<CheckCheck class="h-4 w-4 text-success" />{:else}<Copy class="h-4 w-4" />{/if}
                  </Button>
                </div>
              </div>
              {#if articleIframe}
                <div class="grid gap-2">
                  <Label class="text-xs">Iframe code (this article)</Label>
                  <div class="flex gap-2">
                    <textarea readonly class="flex-1 min-h-[72px] rounded-md border border-input bg-muted/30 px-3 py-2 font-mono text-xs resize-y" value={articleIframe}></textarea>
                    <Button variant="outline" size="icon" class="shrink-0 self-start" onclick={() => copyEmbedText(articleIframe, 'iframe-article')} title="Copy">
                      {#if embedCopiedId === 'iframe-article'}<CheckCheck class="h-4 w-4 text-success" />{:else}<Copy class="h-4 w-4" />{/if}
                    </Button>
                  </div>
                </div>
              {/if}
              {/if}
            </div>
          </Dialog.Content>
        </Dialog.Root>
      {/if}
    </PageToolbar>

    <div class="flex flex-1 min-h-0">
      <!-- Main: title + editor -->
      <div class="flex-1 min-w-0 overflow-y-auto p-4 space-y-4">
        {#if error}
          <p class="text-sm text-destructive">{error}</p>
        {/if}
        <div class="grid gap-2">
          <Label for="title">Title</Label>
          {#if !isCreate && article?.id && canEdit}
            <CollabInput
              id="title"
              type="text"
              entityType={ENTITY_TYPE}
              entityId={article.id}
              field="title"
              apiBaseUrl={(data as any).apiBaseUrl ?? ''}
              currentUserId={(data as any).currentUserDiscordId}
              memberProfiles={memberProfiles}
              bind:value={title}
              placeholder="Article title"
              disabled={saving}
            />
          {:else}
            <Input id="title" bind:value={title} placeholder="Article title" disabled={!canEdit} />
          {/if}
        </div>
        <div class="grid gap-2">
          <Label>Content</Label>
          {#if GuildKbEditorComponent}
            <GuildKbEditorComponent
              bind:this={editorRef}
              value={article?.content ?? ''}
              disabled={!canEdit}
              placeholder=""
              onContentChange={!isCreate && article?.id && canEdit ? debouncedSendContent : undefined}
              onFocus={!isCreate && article?.id && canEdit ? sendContentCursor : undefined}
              onBlur={!isCreate && article?.id && canEdit ? onContentEditorBlur : undefined}
              onBeforeSendCursor={!isCreate && article?.id && canEdit ? flushContentBeforeCursor : undefined}
              contentFocused={contentEditorFocused}
              entityType={!isCreate && article?.id && canEdit ? ENTITY_TYPE : undefined}
              entityId={!isCreate && article?.id && canEdit ? article.id : undefined}
              apiBaseUrl={!isCreate && article?.id && canEdit ? (data as any).apiBaseUrl ?? '' : undefined}
              currentUserId={(data as any).currentUserDiscordId}
              memberProfiles={!isCreate && article?.id && canEdit ? memberProfiles : undefined}
            />
          {:else}
            <div class="min-h-[200px] rounded-md border border-input bg-muted/20 flex items-center justify-center text-muted-foreground">Loading editor…</div>
          {/if}
        </div>
      </div>

      <!-- Right sidebar: Settings (collapsible) -->
      <aside
        class="flex-shrink-0 border-l border-border bg-muted/20 overflow-y-auto transition-[width] duration-200 ease-out {sidebarOpen ? 'w-[380px]' : 'w-0 overflow-hidden'}"
        aria-hidden={!sidebarOpen}
      >
        <div class="w-full h-full flex flex-col">
          <div class="flex items-center justify-between gap-2 p-3 border-b border-border">
            <span class="font-medium text-sm">Settings</span>
            <Button variant="ghost" size="sm" class="h-8 w-8 p-0" onclick={() => (sidebarOpen = false)} title="Close settings">
              <PanelRightClose class="h-4 w-4" />
            </Button>
          </div>
          <div class="p-4 space-y-6 overflow-y-auto flex-1">
            <!-- Article details -->
            <section class="space-y-3">
              <h3 class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Article</h3>
              <div class="grid gap-2">
                <Label for="slug">URL slug</Label>
                {#if !isCreate && article?.id && canEdit}
                  <CollabInput
                    id="slug"
                    entityType={ENTITY_TYPE}
                    entityId={article.id}
                    field="slug"
                    apiBaseUrl={(data as any).apiBaseUrl ?? ''}
                    currentUserId={(data as any).currentUserDiscordId}
                    memberProfiles={memberProfiles}
                    bind:value={slugOverride}
                    placeholder="Auto from title if blank"
                    disabled={saving}
                  />
                {:else}
                  <Input id="slug" bind:value={slugOverride} placeholder="Auto from title if blank" disabled={!canEdit} />
                {/if}
              </div>
              <div class="grid gap-2">
                <Label for="category">Category</Label>
                {#if !isCreate && article?.id && canEdit}
                  <CollabInput
                    id="category"
                    entityType={ENTITY_TYPE}
                    entityId={article.id}
                    field="category"
                    apiBaseUrl={(data as any).apiBaseUrl ?? ''}
                    currentUserId={(data as any).currentUserDiscordId}
                    memberProfiles={memberProfiles}
                    bind:value={category}
                    placeholder="e.g. FAQ"
                    disabled={saving}
                  />
                {:else}
                  <Input id="category" bind:value={category} placeholder="e.g. FAQ" disabled={!canEdit} />
                {/if}
              </div>
            </section>

            <section class="space-y-3">
              <Label class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Tags</Label>
              <p class="text-xs text-muted-foreground">Type and Enter to add.</p>
          {#if canEdit}
            <div class="flex flex-wrap gap-2 items-center border rounded-md p-2 min-h-10">
              {#each tags as tag (tag)}
                <Badge variant="secondary" class="gap-1 pr-1">
                  {tag}
                  <button type="button" class="ml-0.5 rounded-full hover:bg-destructive/20 p-0.5" onclick={() => (tags = tags.filter((t) => t !== tag))}>×</button>
                </Badge>
              {/each}
              <input
                type="text"
                class="flex-1 min-w-[120px] bg-transparent border-0 outline-none text-sm"
                placeholder="Add tag..."
                bind:value={tagInput}
                onkeydown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    const v = (e.key === ',' ? tagInput.replace(',', '') : tagInput).trim();
                    if (v && !tags.includes(v)) tags = [...tags, v];
                    tagInput = '';
                  }
                }}
              />
            </div>
          {:else}
            <div class="flex flex-wrap gap-1">
              {#each tags as tag (tag)}
                <Badge variant="outline">{tag}</Badge>
              {/each}
              {#if !tags.length}<span class="text-muted-foreground text-sm">—</span>{/if}
            </div>
          {/if}
            </section>

            <!-- Related articles -->
            <section class="space-y-3">
              <h3 class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Related articles</h3>
              <p class="text-xs text-muted-foreground">Link to other articles for readers.</p>
          {#if canEdit}
            <RoleMultiSelect
              options={allArticlesForPick.map((a) => ({ object_id: a.slug, object_name: a.title }))}
              bind:selectedValues={relatedArticleIds}
              placeholder="Select articles…"
              itemLabel="articles"
              searchPlaceholder="Search articles..."
              disabled={!canEdit}
            />
          {:else}
            <div class="flex flex-wrap gap-2">
              {#each article?.relatedArticles ?? [] as ra (ra.slug)}
                <a href="/u/{serverId}/kb/{encodeURIComponent(ra.slug)}" class="text-primary hover:underline">
                  <Badge variant="outline">{ra.title}</Badge>
                </a>
              {/each}
              {#if !(article?.relatedArticles?.length ?? 0)}<span class="text-muted-foreground text-sm">—</span>{/if}
            </div>
          {/if}
            </section>

            <!-- Public article (embed) -->
            {#if canEdit}
            <section class="space-y-3">
              <h3 class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Public access</h3>
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" bind:checked={publicArticle} class="rounded border-input" />
                <span class="text-sm">Allow public access (no login required)</span>
              </label>
              <p class="text-xs text-muted-foreground">When enabled, anyone can view this article via the public embed. You can embed the KB on another site with an iframe.</p>
              {#if serverId && publicArticle}
                <Button variant="outline" size="sm" class="w-full justify-start gap-2 mt-1" onclick={() => (showEmbedDialog = true)}>
                  <Share2 class="h-4 w-4" />
                  Embed & share
                </Button>
              {/if}
            </section>
            {/if}

            <!-- Visibility -->
            <section class="space-y-3">
              <h3 class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Who can view</h3>
              <p class="text-xs text-muted-foreground">Restrict to specific roles or leave empty for anyone with KB access.</p>
          {#if rolesLoading}
            <p class="text-sm text-muted-foreground">Loading roles…</p>
          {:else if canEdit}
            <RoleMultiSelect
              options={roles}
              bind:selectedValues={viewRoleIds}
              placeholder="Anyone with KB access"
              disabled={!canEdit}
            />
          {:else}
            <p class="text-sm text-muted-foreground">
              {viewRoleIds.length ? roles.filter((r) => viewRoleIds.includes(r.object_id)).map((r) => r.object_name).join(', ') : 'Anyone with KB access'}
            </p>
          {/if}
            </section>

            {#if canEdit && !isCreate && article}
            <section class="space-y-3">
              <h3 class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Owner</h3>
              <div class="flex items-center gap-2 flex-wrap">
              <Avatar class="h-8 w-8">
                {#if article.owner?.avatarUrl}
                  <AvatarImage src={article.owner.avatarUrl} alt={article.owner.displayName ?? 'Owner'} />
                {/if}
                <AvatarFallback class="text-xs">
                  {(article.owner?.displayName ?? article.ownerId ?? '?')[0]?.toUpperCase() ?? '?'}
                </AvatarFallback>
              </Avatar>
              <span class="text-sm">{article.owner?.displayName ?? article.ownerId ?? 'No owner (legacy)'}</span>
              <Button variant="outline" size="sm" onclick={() => { showTransferModal = true; transferError = ''; transferNewOwnerId = ''; }}>
                <UserRound class="h-4 w-4 mr-1" />
                {article.ownerId || article.owner ? 'Transfer ownership' : 'Set owner'}
              </Button>
              </div>
            </section>
            {/if}
          </div>
        </div>
      </aside>
    </div>

    <Dialog.Root bind:open={showGenerateDialog}>
      <Dialog.Content class="!max-w-md">
        <Dialog.Header>
          <Dialog.Title>{isCreate ? 'Generate draft' : 'Regenerate draft'}</Dialog.Title>
          <Dialog.Description>
            {isCreate ? 'Use server messages and existing KB to draft an article.' : 'Replace content with a new draft from server context.'}
          </Dialog.Description>
        </Dialog.Header>
        <div class="space-y-4 py-2">
          <div class="grid gap-2">
            <Label for="generate-query">Topic or query</Label>
            <Input
              id="generate-query"
              type="text"
              bind:value={generateQuery}
              placeholder="e.g. How to join our org"
              onkeydown={(e) => e.key === 'Enter' && generateDraft()}
            />
          </div>
        </div>
        <Dialog.Footer>
          <Button variant="outline" onclick={() => (showGenerateDialog = false)}>Cancel</Button>
          <Button
            onclick={async () => {
              await generateDraft();
              if (!error) showGenerateDialog = false;
            }}
            disabled={generating}
          >
            {#if generating}
              <Loader2 class="h-4 w-4 mr-2 animate-spin" />
            {:else}
              <Sparkles class="h-4 w-4 mr-2" />
            {/if}
            {isCreate ? 'Generate draft' : 'Regenerate draft'}
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
    <Dialog.Root bind:open={showTransferModal}>
              <Dialog.Content class="!max-w-xs w-[320px]">
                <Dialog.Header>
                  <Dialog.Title>Transfer ownership</Dialog.Title>
                  <Dialog.Description>
                    Select the new owner for this article. They must have the Guild KB editor role.
                  </Dialog.Description>
                </Dialog.Header>
                <div class="space-y-4">
                  {#if editorsLoading}
                    <p class="text-sm text-muted-foreground py-4">Loading editors…</p>
                  {:else if availableEditors.length === 0}
                    <p class="text-muted-foreground text-center py-4">No other editors available for transfer.</p>
                  {:else}
                    <div class="space-y-2 max-h-[400px] overflow-y-auto">
                      {#each availableEditors as editor (editor.object_id)}
                        <label
                          class="flex items-center gap-3 p-3 rounded-md border cursor-pointer hover:bg-muted {transferNewOwnerId === editor.object_id ? 'border-primary bg-primary/10' : ''}"
                        >
                          <input
                            type="radio"
                            name="new-owner"
                            value={editor.object_id}
                            bind:group={transferNewOwnerId}
                            disabled={transferSubmitting}
                            class="sr-only"
                          />
                          <Avatar class="h-10 w-10">
                            {#if editor.avatar_url}
                              <AvatarImage src={editor.avatar_url} alt={editor.object_name || 'Editor'} />
                            {/if}
                            <AvatarFallback>
                              {(editor.object_name || editor.user_name || '?')[0]?.toUpperCase() ?? '?'}
                            </AvatarFallback>
                          </Avatar>
                          <span class="flex-1">{editor.object_name || editor.user_name || 'Unknown'}</span>
                        </label>
                      {/each}
                    </div>
                  {/if}
                  {#if transferError}
                    <div class="text-destructive text-sm p-2 bg-destructive/10 rounded">{transferError}</div>
                  {/if}
                </div>
                <Dialog.Footer>
                  <Button variant="outline" onclick={() => (showTransferModal = false)} disabled={transferSubmitting}>Cancel</Button>
                  <Button onclick={() => transferOwnership()} disabled={transferSubmitting || !transferNewOwnerId.trim()}>
                    {#if transferSubmitting}
                      <Loader2 class="h-4 w-4 mr-2 animate-spin" />
                    {/if}
                    Transfer
                  </Button>
                </Dialog.Footer>
              </Dialog.Content>
            </Dialog.Root>
  {/if}
</Page>
