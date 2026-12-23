<script lang="ts">
  import type { PageData } from './$types';
  import { Page, PageBody, PageSection } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Button } from '$lib/components/ui/button';
  import { Label } from '$lib/components/ui/label';
  import { Download, Upload, Copy, Hash, Mic, MessageSquare, FolderOpen } from 'lucide-svelte';
  import * as Dialog from '$lib/components/ui/dialog';

  let { data }: { data: PageData } = $props();

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const serverName = $derived((data.server as any)?.object_name || (data.server as any)?.name || 'Server');

  let exporting = $state(false);
  let backupExporting = $state(false);
  let templateJson = $state<string | null>(null);
  let previewData = $state<{ roles: any[]; channels: any[] } | null>(null);
  let applyModalOpen = $state(false);
  let applyConfirmOpen = $state(false);
  let applyPayload = $state<string | null>(null);
  let applyError = $state<string | null>(null);
  let applying = $state(false);
  let pasteValue = $state('');

  function extractData(obj: any): { roles: any[]; channels: any[] } {
    const data = obj?.data ?? obj;
    return {
      roles: Array.isArray(data?.roles) ? data.roles : [],
      channels: Array.isArray(data?.channels) ? data.channels : []
    };
  }

  function buildPreview(data: { roles: any[]; channels: any[] }) {
    return data;
  }

  function onTemplateInput(raw: string) {
    pasteValue = raw;
    try {
      const parsed = JSON.parse(raw);
      const extracted = extractData(parsed);
      previewData = buildPreview(extracted);
    } catch {
      previewData = null;
    }
  }

  async function exportTemplate(wrap: boolean) {
    exporting = true;
    try {
      const res = await fetch(`/api/template/export?guild=${encodeURIComponent(serverId)}${wrap ? '&wrap=true' : ''}`);
      const out = await res.json();
      if (!res.ok) {
        toast.error(out?.error || 'Export failed');
        return;
      }
      const payload = out?.data ?? out;
      templateJson = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
      previewData = buildPreview(extractData(payload));
    } catch (e) {
      toast.fail(e, 'Export failed');
    } finally {
      exporting = false;
    }
  }

  function downloadJson() {
    if (!templateJson) return;
    const blob = new Blob([templateJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `template-${serverId}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function copyForXenon() {
    if (!templateJson) return;
    try {
      const parsed = JSON.parse(templateJson);
      const data = parsed?.data ?? parsed;
      navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    } catch {
      navigator.clipboard.writeText(templateJson);
    }
    toast.success('Copied template for Xenon');
  }

  async function downloadFullBackup() {
    backupExporting = true;
    try {
      const res = await fetch(`/api/template/backup-export?guild=${encodeURIComponent(serverId)}`);
      if (!res.ok) {
        const out = await res.json().catch(() => ({}));
        toast.error((out as any)?.error || 'Backup export failed');
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = /filename="?([^";\n]+)"?/.exec(disposition);
      const filename = match ? match[1].trim() : `server-backup-${serverId}-${Date.now()}.zip`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Backup export failed';
      toast.error(
        msg.toLowerCase().includes('abort') || msg.toLowerCase().includes('terminat')
          ? 'Export took too long or was cancelled. Try again or use a smaller server.'
          : msg
      );
    } finally {
      backupExporting = false;
    }
  }

  function openApplyModal() {
    applyModalOpen = true;
    applyPayload = null;
    applyError = null;
    pasteValue = '';
    previewData = null;
  }

  function confirmApply() {
    if (!pasteValue.trim()) {
      applyError = 'Paste or upload a template JSON first';
      return;
    }
    try {
      JSON.parse(pasteValue);
    } catch {
      applyError = 'Invalid JSON';
      return;
    }
    applyPayload = pasteValue;
    applyConfirmOpen = true;
  }

  async function doApply() {
    if (!applyPayload || !serverId) return;
    applying = true;
    applyError = null;
    try {
      const res = await fetch(`/api/template/apply?guild=${encodeURIComponent(serverId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: applyPayload
      });
      const out = await res.json();
      if (!res.ok) {
        applyError = out?.error || 'Apply failed';
        return;
      }
      applyConfirmOpen = false;
      applyModalOpen = false;
      applyPayload = null;
      pasteValue = '';
      previewData = null;
      toast.success('Template applied');
    } catch (e) {
      applyError = e instanceof Error ? e.message : 'Apply failed';
    } finally {
      applying = false;
    }
  }

  function channelIcon(type: number) {
    if (type === 4) return FolderOpen;
    if (type === 2) return Mic;
    return MessageSquare;
  }

  // Build channel tree: categories first, then children by parent_id
  const channelTree = $derived.by(() => {
    if (!previewData?.channels?.length) return [];
    const list = previewData.channels;
    const byParent = new Map<number, typeof list>();
    for (const ch of list) {
      const pid = ch.parent_id ?? 0;
      if (!byParent.has(pid)) byParent.set(pid, []);
      byParent.get(pid)!.push(ch);
    }
    for (const arr of byParent.values()) {
      arr.sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0));
    }
    return byParent;
  });
</script>

<svelte:head>
  <title>Templates — {serverName}</title>
</svelte:head>

<Page>
  <PageBody width="narrow">
    <PageSection title="Export template" description="Roles and channels as Xenon-compatible JSON, or a full backup zip (template + CoolBot config).">
      <div class="flex flex-wrap gap-2">
        <Button size="sm" disabled={exporting} onclick={() => exportTemplate(false)}>
          {exporting ? 'Exporting…' : 'Export template'}
        </Button>
        <Button size="sm" variant="outline" disabled={exporting} onclick={() => exportTemplate(true)}>
          Export (with envelope)
        </Button>
        <Button size="sm" variant="secondary" disabled={backupExporting} onclick={downloadFullBackup}>
          <Download class="h-4 w-4 mr-2" />
          {backupExporting ? 'Preparing…' : 'Download full backup (zip)'}
        </Button>
      </div>
      {#if templateJson}
        <div class="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onclick={downloadJson}>
            <Download class="h-4 w-4 mr-1" />
            Download JSON
          </Button>
          <Button variant="secondary" size="sm" onclick={copyForXenon}>
            <Copy class="h-4 w-4 mr-1" />
            Copy for Xenon
          </Button>
        </div>
      {/if}
    </PageSection>

    <PageSection title="Apply template" description="Replaces channels and roles. Use with caution.">
      <Button size="sm" onclick={openApplyModal}>
        <Upload class="h-4 w-4 mr-2" />
        Upload or paste template
      </Button>
    </PageSection>

    {#if previewData && (previewData.roles.length > 0 || previewData.channels.length > 0)}
      <PageSection title="Preview" description="Roles and channel structure from the current template.">
        {#if previewData.roles.length > 0}
          <div>
            <Label class="text-sm font-medium">Roles</Label>
            <ul class="mt-2 flex flex-wrap gap-2">
              {#each previewData.roles as role}
                <li>
                  <span class="inline-flex items-center rounded-md bg-muted px-2 py-1 text-sm">
                    <Hash class="h-3 w-3 mr-1 opacity-70" />
                    {role.name ?? 'Unnamed'}
                  </span>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
        {#if previewData.channels.length > 0}
          <div>
            <Label class="text-sm font-medium">Channels</Label>
            <ul class="mt-2 space-y-1 text-sm">
              {#each (channelTree.get(0) ?? []) as cat}
                {@const Icon = channelIcon(cat.type)}
                <li class="flex items-center gap-2">
                  <Icon class="h-4 w-4 shrink-0 opacity-70" />
                  <span class="font-medium">{cat.name ?? 'Unnamed'}</span>
                </li>
                {#each (channelTree.get(cat.id) ?? []) as ch}
                  {@const ChIcon = channelIcon(ch.type)}
                  <li class="flex items-center gap-2 pl-6">
                    <ChIcon class="h-4 w-4 shrink-0 opacity-70" />
                    <span>{ch.name ?? 'Unnamed'}</span>
                  </li>
                {/each}
              {/each}
            </ul>
          </div>
        {/if}
      </PageSection>
    {/if}
  </PageBody>
</Page>

<!-- Apply modal: paste/upload + preview -->
{#if applyModalOpen}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true">
    <div class="bg-background border rounded-lg shadow-lg max-w-2xl w-full mx-4 max-h-[90vh] overflow-auto p-6">
      <h2 class="text-lg font-semibold mb-2">Apply template</h2>
      <p class="text-muted-foreground text-sm mb-4">
        Paste Xenon-compatible template JSON below (or upload a file). You'll get a preview and a final confirmation.
      </p>
      <textarea
        class="w-full h-48 font-mono text-sm border rounded p-3 bg-muted/30"
        placeholder="Paste Xenon template JSON (roles + channels) or envelope with data"
        bind:value={pasteValue}
        oninput={(e) => onTemplateInput((e.target as HTMLTextAreaElement).value)}
      ></textarea>
      {#if applyError}
        <p class="text-sm text-destructive mt-2">{applyError}</p>
      {/if}
      {#if previewData && (previewData.roles.length > 0 || previewData.channels.length > 0)}
        <p class="text-sm text-muted-foreground mt-2">
          Preview: {previewData.roles.length} roles, {previewData.channels.length} channels.
        </p>
      {/if}
      <div class="flex justify-end gap-2 mt-4">
        <Button variant="outline" onclick={() => { applyModalOpen = false; applyError = null; }}>Cancel</Button>
        <Button onclick={confirmApply}>Continue</Button>
      </div>
    </div>
  </div>
{/if}

<!-- Confirmation: destructive apply -->
<Dialog.Root bind:open={applyConfirmOpen}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>Apply template?</Dialog.Title>
      <Dialog.Description>
        Applying this template will <strong>delete all existing channels</strong> and replace them with the template structure. Roles may be recreated. This cannot be undone. Continue?
      </Dialog.Description>
    </Dialog.Header>
    {#if applyError}
      <p class="text-sm text-destructive py-2">{applyError}</p>
    {/if}
    <Dialog.Footer>
      <Dialog.Close>
        <Button variant="outline">Cancel</Button>
      </Dialog.Close>
      <Button
        class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onclick={doApply}
        disabled={applying}
      >
        {applying ? 'Applying…' : 'Apply template'}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
