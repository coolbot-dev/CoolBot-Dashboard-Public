<script lang="ts">
  import type { OwnerGuildOverview } from '$lib/types.js';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';

  interface PageData {
    json: {
      servers: OwnerGuildOverview[];
    };
    basePath: string;
  }

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();

  const servers = $derived(data.json?.servers ?? []);
  const totalMembers = $derived(servers.reduce((total, server) => total + server.member_count, 0));
  const totalChannels = $derived(servers.reduce((total, server) => total + server.channel_count, 0));
  const totalRoles = $derived(servers.reduce((total, server) => total + server.role_count, 0));

  const numberFormatter = new Intl.NumberFormat();

  function formatNumber(value: number) {
    return numberFormatter.format(value);
  }

  function initials(name: string | null | undefined) {
    const cleanName = name?.trim();
    if (!cleanName) return '?';

    return cleanName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }

</script>

<svelte:head>
  <title>Owner Dashboard</title>
</svelte:head>

{#if servers.length > 0}
  <div class="space-y-5">
    <section class="rounded-xl border bg-card p-5 shadow-sm">
      <div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div class="space-y-1.5">
          <p class="text-sm font-medium text-muted-foreground">Bot owner overview</p>
          <h1 class="text-2xl font-semibold tracking-tight">Servers at a glance</h1>
          <p class="max-w-2xl text-sm text-muted-foreground">
            Privacy-safe guild inventory: names, owners, and aggregate Discord counts only.
          </p>
        </div>
        <div class="grid grid-cols-3 gap-3 text-right">
          <div>
            <div class="text-lg font-semibold">{formatNumber(totalMembers)}</div>
            <div class="text-xs uppercase tracking-wide text-muted-foreground">Members</div>
          </div>
          <div>
            <div class="text-lg font-semibold">{formatNumber(totalChannels)}</div>
            <div class="text-xs uppercase tracking-wide text-muted-foreground">Channels</div>
          </div>
          <div>
            <div class="text-lg font-semibold">{formatNumber(totalRoles)}</div>
            <div class="text-xs uppercase tracking-wide text-muted-foreground">Roles</div>
          </div>
        </div>
      </div>
    </section>

    <Card>
      <CardHeader>
        <CardTitle>Server inventory</CardTitle>
        <CardDescription>{formatNumber(servers.length)} servers visible to the bot.</CardDescription>
      </CardHeader>
      <CardContent class="p-0">
        <div class="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead class="min-w-[240px]">Server</TableHead>
                <TableHead class="min-w-[220px]">Guild owner</TableHead>
                <TableHead class="text-right">Members</TableHead>
                <TableHead class="text-right">Channels</TableHead>
                <TableHead class="text-right">Roles</TableHead>
                <TableHead class="text-right">Boosts</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {#each servers as server (server.object_id)}
                <TableRow>
                  <TableCell>
                    <div class="flex min-w-0 items-center gap-3">
                      <Avatar class="h-9 w-9 shrink-0 border border-border/60">
                        {#if server.icon_url}
                          <AvatarImage src={server.icon_url} alt={server.object_name} />
                        {/if}
                        <AvatarFallback class="text-xs">{initials(server.object_name)}</AvatarFallback>
                      </Avatar>
                      <div class="min-w-0">
                        <div class="truncate font-medium">{server.object_name}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div class="flex min-w-0 items-center gap-3">
                      <Avatar class="h-8 w-8 shrink-0 border border-border/60">
                        {#if server.owner?.avatar_url}
                          <AvatarImage src={server.owner.avatar_url} alt={server.owner.object_name} />
                        {/if}
                        <AvatarFallback class="text-xs">{initials(server.owner?.object_name)}</AvatarFallback>
                      </Avatar>
                      <div class="min-w-0">
                        <div class="truncate font-medium">{server.owner?.object_name ?? 'Unknown owner'}</div>
                        {#if server.owner?.user_name && server.owner.user_name !== server.owner.object_name}
                          <div class="truncate text-xs text-muted-foreground">@{server.owner.user_name}</div>
                        {/if}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell class="text-right tabular-nums">{formatNumber(server.member_count)}</TableCell>
                  <TableCell class="text-right tabular-nums">{formatNumber(server.channel_count)}</TableCell>
                  <TableCell class="text-right tabular-nums">{formatNumber(server.role_count)}</TableCell>
                  <TableCell class="text-right tabular-nums">{formatNumber(server.boost_count)}</TableCell>
                </TableRow>
              {/each}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  </div>
{:else}
  <Card>
    <CardHeader>
      <CardTitle>No servers</CardTitle>
      <CardDescription>You don't have access to any servers.</CardDescription>
    </CardHeader>
  </Card>
{/if}
