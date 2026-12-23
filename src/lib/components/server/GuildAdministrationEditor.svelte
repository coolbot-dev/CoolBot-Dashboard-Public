<script lang="ts">
  import { untrack } from 'svelte';
  import { beforeNavigate } from '$app/navigation';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import DiscordEntityPicker from '$lib/components/ui/DiscordEntityPicker.svelte';
  import { Download, RefreshCw, Save } from 'lucide-svelte';
  import { Page, PageToolbar, PageBody, Callout } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { administrationPages, fetchAdministration, type AdministrationPayload } from '$lib/admin/guildAdministration';

  let { serverId, section, payload }: { serverId: string; section: string; payload: AdministrationPayload } = $props();
  let settings = $state<Record<string, any>>(untrack(() => structuredClone(payload.settings)));
  let revision = $state(untrack(() => payload.revision));
  let baseline = $state(untrack(() => JSON.stringify(payload.settings)));
  let busy = $state(false);
  let failure = $state('');
  let warnings = $state<string[]>([]);
  let name = $state('');
  let title = $state('');
  let content = $state('');
  let ownerId = $state('');
  let userId = $state('');
  let nickname = $state('');
  let channelId = $state('');
  let messageId = $state('');
  let emoji = $state('');
  let roleId = $state('');
  let sourceGuildId = $state('');
  let sourceChannelId = $state('');
  let destinationChannelId = $state('');
  let sourcePassword = $state('');
  let publishPassword = $state('');
  let token = $state('');
  let passphrase = $state('');
  let confirmation = $state('');
  let pendingRemoval = $state('');

  const pageInfo = $derived(administrationPages.find(page => page.section === section));
  const textChannels = $derived((payload.channels ?? []).filter(channel => channel.type === 'TEXT'));
  const voiceChannels = $derived((payload.channels ?? []).filter(channel => channel.type === 'VOICE'));
  const channelOptions = $derived(textChannels.map(channel => ({ id: channel.id, label: channel.name })));
  const roleOptions = $derived((payload.roles ?? []).map(role => ({ id: role.id, label: role.name })));
  const dirty = $derived(JSON.stringify(settings) !== baseline);
  const draftDirty = $derived(Boolean(name || content || title || ownerId || userId || nickname || messageId || sourceGuildId || sourceChannelId || sourcePassword || publishPassword || token || passphrase));
  const directSave = $derived(section === 'timeline' || section === 'reports');

  function clearDraft() {
    name = ''; title = ''; content = ''; ownerId = ''; userId = ''; nickname = '';
    messageId = ''; emoji = ''; sourceGuildId = ''; sourceChannelId = ''; sourcePassword = ''; publishPassword = '';
    token = ''; passphrase = ''; confirmation = '';
  }
  function accept(result: AdministrationPayload) {
    settings = result.settings;
    revision = result.revision;
    baseline = JSON.stringify(result.settings);
    warnings = result.warnings ?? [];
  }
  $effect(() => {
    serverId; section;
    settings = structuredClone(payload.settings);
    revision = payload.revision;
    baseline = JSON.stringify(payload.settings);
    failure = ''; warnings = []; pendingRemoval = '';
    clearDraft();
  });
  // TODO(ConfirmDialog): replace native window.confirm calls in this component
  beforeNavigate(({ cancel }) => {
    if ((dirty || draftDirty) && !window.confirm('Leave without saving your changes?')) cancel();
  });

  async function save(values: unknown = settings, action = 'save') {
    busy = true; failure = ''; warnings = [];
    try {
      accept(await fetchAdministration(serverId, section, 'PATCH', { expectedRevision: revision, action, values }));
      toast.success(section === 'export' ? 'Export started.' : 'Saved.');
      pendingRemoval = '';
      if (!['remove', 'remove-binding', 'close', 'unfollow'].includes(action)) clearDraft();
    } catch (cause) { failure = cause instanceof Error ? cause.message : 'Unable to save. Your draft has been kept.'; }
    finally { busy = false; }
  }
  async function reload() {
    if ((dirty || draftDirty) && !window.confirm('Discard your draft and load the current values?')) return;
    busy = true; failure = '';
    try { accept(await fetchAdministration(serverId, section)); clearDraft(); }
    catch (cause) { failure = cause instanceof Error ? cause.message : 'Unable to reload'; }
    finally { busy = false; }
  }
  async function restore(entry: any) {
    busy = true; failure = '';
    try {
      const current = await fetchAdministration(serverId, entry.section);
      const result = await fetchAdministration(serverId, entry.section, 'PATCH', { expectedRevision: current.revision, action: 'save', values: entry.before });
      accept(await fetchAdministration(serverId, 'history'));
      warnings = result.warnings ?? []; pendingRemoval = '';
      toast.success('Previous configuration restored.', { description: 'The change has been recorded in history.' });
    } catch (cause) { failure = cause instanceof Error ? cause.message : 'Unable to restore configuration'; }
    finally { busy = false; }
  }
  function editTag(tagName: string, tag: any) {
    if (draftDirty && name !== tagName && !window.confirm('Discard the current tag draft?')) return;
    name = tagName; title = tag.title ?? ''; content = tag.content; ownerId = tag.ownerID;
    document.getElementById('tag-name')?.focus();
  }
  function channelName(id: string) { return payload.channels?.find(channel => channel.id === id)?.name ?? `Unavailable channel (${id})`; }
  function roleName(id: string) { return payload.roles?.find(role => role.id === id)?.name ?? `Unavailable role (${id})`; }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = `coolbot-settings-${serverId}.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $effect(() => {
    if (section !== 'export' || !['PENDING', 'RUNNING'].includes(settings.job?.status)) return;
    let disposed = false;
    const timer = setInterval(async () => {
      try {
        const result = await fetchAdministration(serverId, 'export');
        if (!disposed) accept(result);
      } catch (cause) { if (!disposed) failure = cause instanceof Error ? cause.message : 'Unable to check export progress'; }
    }, 5000);
    return () => { disposed = true; clearInterval(timer); };
  });
</script>

<svelte:head><title>{pageInfo?.title ?? 'Guild administration'}</title></svelte:head>
<svelte:window onbeforeunload={(event) => { if (dirty || draftDirty) { event.preventDefault(); event.returnValue = ''; } }} />

<Page>
  <PageToolbar>
    <span class="text-sm text-muted-foreground">{pageInfo?.title}</span>
    {#snippet actions()}
      <Button variant="outline" size="sm" onclick={reload} disabled={busy}><RefreshCw size={14} /> Reload</Button>
      {#if directSave}<Button size="sm" onclick={() => save()} disabled={busy || !dirty}><Save size={14} />{busy ? 'Saving…' : 'Save changes'}</Button>{/if}
    {/snippet}
  </PageToolbar>
  <PageBody width="narrow">
  {#if failure}<Callout variant="danger">{failure}</Callout>{/if}
  {#each warnings as warning}<Callout variant="warning">{warning}</Callout>{/each}
  <fieldset disabled={busy} class="min-w-0 space-y-6">
    {#if section === 'timeline'}
      <legend class="mb-3 text-sm font-medium">Excluded voice channels</legend>
      <p class="help">New voice activity in these channels will be excluded. Existing timelines are kept.</p>
      <div class="divide-y divide-border border-y border-border">{#each voiceChannels as channel}<label class="flex cursor-pointer items-center gap-3 py-3 text-sm"><input type="checkbox" value={channel.id} bind:group={settings.ignoredChannelIds} /><span>{channel.name}</span></label>{/each}</div>
      {#each (settings.ignoredChannelIds ?? []).filter((id: string) => !voiceChannels.some(channel => channel.id === id)) as id}<div class="row"><span class="help">Unavailable channel ({id})</span><Button variant="outline" size="sm" onclick={() => settings.ignoredChannelIds = settings.ignoredChannelIds.filter((value: string) => value !== id)}>Remove exclusion</Button></div>{/each}
      {#if !voiceChannels.length}<p class="help">No voice channels were found in this guild.</p>{/if}
    {:else if section === 'reports'}
      <div class="fields"><label class="flex items-center gap-3 text-sm font-medium"><input type="checkbox" bind:checked={settings.enabled} /> Send scheduled reports</label>
        <div class="space-y-2"><Label for="report-channel">Report channel</Label><DiscordEntityPicker id="report-channel" options={channelOptions} value={settings.channelId ?? ''} onchange={(value) => settings.channelId = value || null} placeholder="Choose a report channel" /></div>
        <div class="space-y-2"><Label for="report-interval">Days between reports</Label><Input id="report-interval" type="number" min={1} max={90} bind:value={settings.intervalDays} /><p class="help">Use 7 for weekly or 30 for approximately monthly. Enable Analytics in the existing server settings for reports to run.</p></div>
      </div>
    {:else if section === 'tags'}
      <form class="space-y-4 border-b border-border pb-6" onsubmit={(event) => { event.preventDefault(); save({ name, title, content, ownerId }, 'upsert'); }}>
        <h2 class="text-sm font-semibold">{settings.items?.[name] ? 'Edit tag' : 'Create tag'}</h2>
        <div class="grid gap-4 sm:grid-cols-2"><div class="space-y-2"><Label for="tag-name">Name</Label><Input id="tag-name" required maxlength={32} bind:value={name} placeholder="server-rules" /></div><div class="space-y-2"><Label for="tag-title">Title (optional)</Label><Input id="tag-title" maxlength={256} bind:value={title} /></div></div>
        <div class="space-y-2"><Label for="tag-content">Content</Label><textarea id="tag-content" required rows="4" maxlength={4000} bind:value={content}></textarea></div>
        <div class="max-w-md space-y-2"><Label for="tag-owner">Owner Discord ID (optional)</Label><Input id="tag-owner" inputmode="numeric" bind:value={ownerId} /><p class="help">Leave blank to keep the owner. New tags belong to you.</p></div>
        <div class="flex gap-2"><Button type="submit" disabled={busy}>Save tag</Button>{#if draftDirty}<Button variant="outline" onclick={clearDraft}>Clear draft</Button>{/if}</div>
      </form>
      <div class="divide-y divide-border">{#each Object.entries(settings.items ?? {}) as [tagName, rawTag]}{@const tag = rawTag as any}<article class="space-y-3 py-4"><div class="row"><div><h3 class="text-sm font-medium">{tagName}</h3><p class="help">{tag.usages ?? 0} uses · Owner {tag.ownerID}</p></div><div class="flex gap-2"><Button variant="outline" size="sm" onclick={() => editTag(tagName, tag)}>Edit</Button><Button variant="ghost" size="sm" onclick={() => pendingRemoval = tagName}>Delete</Button></div></div><p class="whitespace-pre-wrap break-words text-sm text-muted-foreground">{tag.content}</p>{#if pendingRemoval === tagName}<div class="row"><p class="help">Delete “{tagName}”?</p><Button variant="destructive" size="sm" disabled={busy} onclick={() => save({ name: tagName }, 'remove')}>Delete tag</Button></div>{/if}</article>{/each}{#if !Object.keys(settings.items ?? {}).length}<p class="empty">Create a tag for an answer your members often need.</p>{/if}</div>
    {:else if section === 'nicknames'}
      <form class="space-y-4 border-b border-border pb-6" onsubmit={(event) => { event.preventDefault(); save({ userId, nickname }, 'upsert'); }}><div class="grid gap-4 sm:grid-cols-2"><div class="space-y-2"><Label for="nickname-member">Member Discord ID</Label><Input id="nickname-member" required inputmode="numeric" bind:value={userId} /></div><div class="space-y-2"><Label for="nickname-value">Nickname</Label><Input id="nickname-value" required maxlength={32} bind:value={nickname} /></div></div><p class="help">Applies the nickname now and restores it after changes. Bot and administrator role hierarchy must allow the change.</p><Button type="submit" disabled={busy}>Save nickname rule</Button></form>
      <div class="divide-y divide-border">{#each Object.entries(settings.items ?? {}) as [id, nick]}<div class="row py-4"><div><p class="text-sm font-medium">{String(nick)}</p><p class="help">Member {id}</p></div><Button variant="outline" size="sm" disabled={busy} onclick={() => save({ userId: id }, 'remove')}>Stop enforcing</Button></div>{/each}{#if !Object.keys(settings.items ?? {}).length}<p class="empty">No enforced nicknames. Add a rule for a member who needs a consistent server name.</p>{/if}</div>
    {:else if section === 'reaction-roles'}
      <form class="space-y-4 border-b border-border pb-6" onsubmit={(event) => { event.preventDefault(); save({ channelId, messageId, emoji, roleId }, 'upsert'); }}><h2 class="text-sm font-semibold">Add or update a binding</h2><div class="grid gap-4 sm:grid-cols-2"><div class="space-y-2"><Label for="reaction-channel">Channel</Label><DiscordEntityPicker id="reaction-channel" options={channelOptions} bind:value={channelId} /></div><div class="space-y-2"><Label for="reaction-message">Message ID</Label><Input id="reaction-message" required inputmode="numeric" bind:value={messageId} /></div><div class="space-y-2"><Label for="reaction-emoji">Emoji</Label><Input id="reaction-emoji" required bind:value={emoji} placeholder="🎉 or <:name:id>" /></div><div class="space-y-2"><Label for="reaction-role">Role</Label><DiscordEntityPicker id="reaction-role" kind="role" options={roleOptions} bind:value={roleId} /></div></div><p class="help">Use an existing message. CoolBot adds the reaction and assigns the role when members use it.</p><Button type="submit" disabled={busy || !channelId || !roleId}>Save reaction role</Button></form>
      {#each settings.items ?? [] as panel}<article class="space-y-3 border-b border-border pb-4"><div class="row"><a class="break-all text-sm font-medium underline" href={`https://discord.com/channels/${serverId}/${panel.channelSnowflakeID}/${panel.snowflakeID}`} target="_blank" rel="noreferrer">#{channelName(panel.channelSnowflakeID)} · {panel.snowflakeID}</a><Button variant="ghost" size="sm" onclick={() => pendingRemoval = panel.snowflakeID}>Remove panel</Button></div>{#each Object.entries(panel.rolesInMessage ?? {}) as [emote, role]}<div class="row"><p class="help">{emote} → {roleName(String(role))}</p><Button variant="outline" size="sm" disabled={busy} onclick={() => save({ messageId: panel.snowflakeID, channelId: panel.channelSnowflakeID, emoji: emote }, 'remove-binding')}>Remove binding</Button></div>{/each}{#if pendingRemoval === panel.snowflakeID}<div class="row"><p class="help">Stop assigning roles for this panel? Existing member roles are kept.</p><Button variant="destructive" size="sm" disabled={busy} onclick={() => save({ messageId: panel.snowflakeID, channelId: panel.channelSnowflakeID }, 'remove')}>Remove panel</Button></div>{/if}</article>{/each}{#if !settings.items?.length}<p class="empty">Choose a message, emoji and role to create the first binding.</p>{/if}
    {:else if section === 'sync'}
      <p class="help">Channel sync forwards messages between guilds. Share source passwords only with administrators authorized to receive those messages.</p>
      <form class="space-y-4 border-b border-border pb-6" onsubmit={(event) => { event.preventDefault(); save({ channelId, password: publishPassword }, 'open'); }}><h2 class="text-sm font-semibold">Publish a source channel</h2><div class="grid gap-4 sm:grid-cols-2"><div class="space-y-2"><Label for="publish-channel">Channel</Label><DiscordEntityPicker id="publish-channel" options={channelOptions} bind:value={channelId} /></div><div class="space-y-2"><Label for="publish-password">Shared password</Label><Input id="publish-password" required type="password" minlength={8} maxlength={128} autocomplete="new-password" bind:value={publishPassword} /></div></div><Button type="submit" disabled={busy || !channelId}>Publish / rotate password</Button></form>
      <div>{#each settings.sources ?? [] as id}<div class="row border-b border-border py-3"><span class="text-sm">#{channelName(id)}</span><Button variant="outline" size="sm" disabled={busy} onclick={() => save({ channelId: id }, 'close')}>Close source</Button></div>{/each}</div>
      <form class="space-y-4 border-b border-border pb-6" onsubmit={(event) => { event.preventDefault(); save({ sourceGuildId, sourceChannelId, destinationChannelId, password: sourcePassword }, 'follow'); }}><h2 class="text-sm font-semibold">Follow another guild’s channel</h2><div class="grid gap-4 sm:grid-cols-2"><div class="space-y-2"><Label for="source-guild">Source guild ID</Label><Input id="source-guild" required inputmode="numeric" bind:value={sourceGuildId} /></div><div class="space-y-2"><Label for="source-channel">Source channel ID</Label><Input id="source-channel" required inputmode="numeric" bind:value={sourceChannelId} /></div><div class="space-y-2"><Label for="sync-destination">Destination</Label><DiscordEntityPicker id="sync-destination" options={channelOptions} bind:value={destinationChannelId} /></div><div class="space-y-2"><Label for="source-password">Source password</Label><Input id="source-password" required type="password" autocomplete="off" bind:value={sourcePassword} /></div></div><Button type="submit" disabled={busy || !destinationChannelId}>Follow source</Button></form>
      {#each settings.subscriptions ?? [] as subscription}<div class="row border-b border-border py-3"><div class="min-w-0"><p class="break-all text-sm">{subscription.sourceGuildId} / {subscription.sourceChannelId}</p><p class="help">Forwarding to #{channelName(subscription.destinationChannelId)}</p></div><Button variant="outline" size="sm" disabled={busy} onclick={() => save(subscription, 'unfollow')}>Unfollow</Button></div>{/each}
    {:else if section === 'grants'}
      <form class="space-y-4 border-b border-border pb-6" onsubmit={(event) => { event.preventDefault(); save({ token }, 'register'); }}><div class="max-w-xl space-y-2"><Label for="grant-token">Authorization token</Label><Input id="grant-token" required type="password" autocomplete="off" bind:value={token} /></div><p class="help">Register an existing feature token. This does not create a dashboard API key or change global grant policy.</p><Button type="submit" disabled={busy}>Register token</Button></form>
      {#each settings.items ?? [] as grant}<div class="row border-b border-border py-4"><div><p class="text-sm font-medium">{grant.label}</p><p class="help">{grant.types.join(', ')} · {grant.remaining === -1 ? 'Unlimited uses' : `${grant.remaining} uses remaining`} · {grant.enabled ? 'Available' : 'Unavailable'}</p></div><Button variant="outline" size="sm" disabled={busy} onclick={() => save({ handle: grant.handle }, 'remove')}>Unregister</Button></div>{/each}{#if !settings.items?.length}<p class="empty">This guild has no registered feature grants.</p>{/if}
    {:else if section === 'history'}
      <p class="help">History covers changes through the administration API. Restored values are validated against current guild resources.</p>
      {#each settings.items ?? [] as entry, index}<details class="border-b border-border"><summary class="cursor-pointer py-4 text-sm"><span class="font-medium">{entry.section}</span> · {new Date(entry.createdAt).toLocaleString()} · {entry.actorId}</summary><div class="space-y-3 pb-5"><p class="help">Previous values</p><pre class="overflow-auto rounded bg-muted p-3 text-xs">{JSON.stringify(entry.before, null, 2)}</pre><p class="help">Saved values</p><pre class="overflow-auto rounded bg-muted p-3 text-xs">{JSON.stringify(entry.after, null, 2)}</pre>{#if pendingRemoval === String(index)}<p class="text-sm">Restore the previous values shown above?</p><Button disabled={busy} onclick={() => restore(entry)}>Restore previous configuration</Button>{:else}<Button variant="outline" size="sm" disabled={busy} onclick={() => pendingRemoval = String(index)}>Review restoration</Button>{/if}</div></details>{/each}{#if !settings.items?.length}<p class="empty">No revisions yet. This history records changes through the new administration API; existing audit records remain available in Audit.</p>{/if}
    {:else if section === 'backup'}
      <p class="text-sm">Download a configuration snapshot. Authorization tokens, channel-sync passwords and live counters are excluded.</p><Button onclick={download}><Download size={15} /> Download settings JSON</Button><div class="divide-y divide-border border-y border-border">{#each Object.keys(settings.sections ?? {}) as name}<p class="py-3 text-sm">{name.replaceAll('_', ' ')}</p>{/each}</div><p class="help">This is a settings snapshot. Use Configuration history to restore supported revisions, or Server templates to apply Discord structure.</p><a class="text-sm underline" href={`/u/${serverId}/misc/templates`}>Open server templates</a>
    {:else if section === 'export'}
      <p class="text-sm">Only the Discord guild owner can create and download this archive. Keep your passphrase: it is required to decrypt the file.</p>
      {#if settings.job}<div class="space-y-3 rounded-md border border-border p-4"><p class="text-sm font-medium">Export {settings.job.status.toLowerCase()}</p><p class="help">Started {new Date(settings.job.createdAt).toLocaleString()}</p>{#if settings.job.error}<p role="alert" class="text-sm">{settings.job.error}</p>{/if}{#if settings.job.downloadable}<a class="inline-flex rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground" href={`/api/guild-admin/${serverId}/export/${settings.job.id}`}>Download encrypted archive</a><p class="help">Expires after one hour. The archive can be downloaded once.</p>{/if}</div>{/if}
      {#if !['PENDING', 'RUNNING'].includes(settings.job?.status)}<form class="fields" onsubmit={(event) => { event.preventDefault(); save({ passphrase, confirm: confirmation }, 'start'); }}><div class="space-y-2"><Label for="export-passphrase">Encryption passphrase</Label><Input id="export-passphrase" required type="password" minlength={12} maxlength={256} autocomplete="new-password" bind:value={passphrase} /></div><div class="space-y-2"><Label for="export-confirm">Type EXPORT to confirm</Label><Input id="export-confirm" required pattern="EXPORT" autocomplete="off" bind:value={confirmation} /></div><div><Button type="submit" disabled={busy || confirmation !== 'EXPORT'}>Create encrypted export</Button></div></form>{/if}
    {/if}
  </fieldset>
  </PageBody>
</Page>

<style>
  .fields { display: grid; max-width: 40rem; gap: 1.25rem; }
  .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; }
  .help { color: hsl(var(--muted-foreground)); font-size: .8rem; line-height: 1.5; }
  .empty { padding: 1.5rem 0; color: hsl(var(--muted-foreground)); font-size: .875rem; }
  textarea { display: block; width: 100%; padding: .6rem .75rem; border: 1px solid hsl(var(--input)); border-radius: .375rem; background: hsl(var(--background)); font-size: .875rem; }
  textarea:focus-visible { outline: 2px solid hsl(var(--ring)); outline-offset: 2px; }
  input[type=checkbox] { width: 1rem; height: 1rem; flex-shrink: 0; }
</style>
