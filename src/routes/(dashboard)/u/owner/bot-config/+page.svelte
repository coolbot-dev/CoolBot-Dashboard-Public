<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { PageData } from './$types';
	import type { BotConfigPayload } from './+page.server';
	import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Switch } from '$lib/components/ui/switch';
	import { Textarea } from '$lib/components/ui/textarea';
	import { Save, Settings, Database, Key, Globe, Shield, FileText, Zap, ListPlus, Trash2 } from 'lucide-svelte';
	import { DashboardFormFooter, DashboardPageActions, DashboardPageContent } from '$lib/components/dashboard';

	const LOG_LEVELS = ['FATAL', 'ERROR', 'WARN', 'INFO', 'DEBUG', 'API', 'TRACE'] as const;

	const BOT_VAR_TYPES = [
		'AI_CHAT_TIMEOUT',
		'AI_CHAT_RETENTION',
		'AI_CHAT_MODEL',
		'AI_CHAT3_5_RETENTION',
		'AI_CHAT3_5_MODEL',
		'AI_ANSWER_TIMEOUT',
		'AI_ANSWER_RETENTION',
		'AI_ANSWER_MODEL',
		'AI_CODE_TIMEOUT',
		'AI_CODE_RETENTION',
		'AI_CODE_MODEL',
		'SC_HANGAR_OPEN_TIME',
		'SC_HANGAR_AVAILABLE'
	] as const;

	let { data }: { data: PageData } = $props();

	// Local state synced from data.config
	let isPublicOnInternet = $state(data?.config?.isPublicOnInternet ?? false);
	let apiURL = $state(data?.config?.apiURL ?? '');
	let connect = $state(data?.config?.connect ?? false);
	let issuesURL = $state(data?.config?.issuesURL ?? '');
	let dashboardURL = $state(data?.config?.dashboardURL ?? '');
	let botDisplayName = $state(data?.config?.botDisplayName ?? '');
	let versionDisplaySuffix = $state(data?.config?.versionDisplaySuffix ?? '');
	let token = $state(data?.config?.token ?? '');
	let directory = $state(data?.config?.directory ?? '');
	let prefix = $state(data?.config?.prefix ?? '!');
	let ownerID = $state(data?.config?.ownerID ?? '');
	let databaseURL = $state(data?.config?.databaseURL ?? '');
	let databaseName = $state(data?.config?.databaseName ?? '');
	let openRouterAPIKey = $state(data?.config?.openRouterAPIKey ?? '');
	let aiFeaturesEnabled = $state(data?.config?.aiFeaturesEnabled ?? true);
	let cdnURL = $state(data?.config?.cdnURL ?? '');
	let s3Key = $state(data?.config?.S3Config?.S3_KEY ?? '');
	let s3Secret = $state(data?.config?.S3Config?.S3_SECRET ?? '');
	let s3Region = $state(data?.config?.S3Config?.S3_REGION ?? '');
	let s3Endpoint = $state(data?.config?.S3Config?.S3_ENDPOINT ?? '');
	let s3Bucket = $state(data?.config?.S3Config?.S3_BUCKET ?? '');
	let doMFA = $state(data?.config?.doMFA ?? false);
	let APIBearerToken = $state(data?.config?.APIBearerToken ?? '');
	let JWTSecret = $state(data?.config?.JWTSecret ?? '');
	let logLevel = $state(data?.config?.logLevel ?? 'INFO');
	let ansiLogFile = $state(data?.config?.ansiLogFile ?? false);
	let FNAPIKey = $state(data?.config?.FNAPIKey ?? '');
	let fnCommands = $state(data?.config?.fnCommands ?? false);
	let dashMongoURI = $state(data?.config?.dashMongoURI ?? '');
	let urbanAPIKey = $state(data?.config?.urbanAPIKey ?? '');
	let vars = $state<Array<{ type: string; value: string }>>(
		(data?.config?.vars && data.config.vars.length > 0
			? [...data.config.vars]
			: BOT_VAR_TYPES.map((t) => ({ type: t, value: '' }))) as Array<{ type: string; value: string }>
	);
	let spotifyClientSecret = $state(data?.config?.spotifyClientSecret ?? '');
	let spotifyClientId = $state(data?.config?.spotifyClientId ?? '');
	let finnhubAPIKey = $state(data?.config?.finnhubAPIKey ?? '');
	let wheelofnamesAPIKey = $state(data?.config?.wheelofnamesAPIKey ?? '');
	let braveSearchAPIKey = $state(data?.config?.braveSearchAPIKey ?? '');
	let additionalTokens = $state<string[]>(data?.config?.additionalTokens ?? []);
	let newAdditionalToken = $state('');
	let rsiExtensionId = $state(data?.config?.rsiExtensionId ?? '');
	let websocketAllowedOrigins = $state<string[]>(data?.config?.websocketAllowedOrigins ?? []);
	let newWebsocketOrigin = $state('');

	let saving = $state(false);
	let message = $state<{ type: 'success' | 'error'; text: string } | null>(null);

	$effect(() => {
		const c = data?.config;
		if (!c) return;
		isPublicOnInternet = c.isPublicOnInternet ?? false;
		apiURL = c.apiURL ?? '';
		connect = c.connect ?? false;
		issuesURL = c.issuesURL ?? '';
		dashboardURL = c.dashboardURL ?? '';
		botDisplayName = c.botDisplayName ?? '';
		versionDisplaySuffix = c.versionDisplaySuffix ?? '';
		token = c.token ?? '';
		directory = c.directory ?? '';
		prefix = c.prefix ?? '!';
		ownerID = c.ownerID ?? '';
		databaseURL = c.databaseURL ?? '';
		databaseName = c.databaseName ?? '';
		openRouterAPIKey = c.openRouterAPIKey ?? '';
		aiFeaturesEnabled = c.aiFeaturesEnabled ?? true;
		cdnURL = c.cdnURL ?? '';
		s3Key = c.S3Config?.S3_KEY ?? '';
		s3Secret = c.S3Config?.S3_SECRET ?? '';
		s3Region = c.S3Config?.S3_REGION ?? '';
		s3Endpoint = c.S3Config?.S3_ENDPOINT ?? '';
		s3Bucket = c.S3Config?.S3_BUCKET ?? '';
		doMFA = c.doMFA ?? false;
		APIBearerToken = c.APIBearerToken ?? '';
		JWTSecret = c.JWTSecret ?? '';
		logLevel = c.logLevel ?? 'INFO';
		ansiLogFile = c.ansiLogFile ?? false;
		FNAPIKey = c.FNAPIKey ?? '';
		fnCommands = c.fnCommands ?? false;
		dashMongoURI = c.dashMongoURI ?? '';
		urbanAPIKey = c.urbanAPIKey ?? '';
		vars =
			c.vars && c.vars.length > 0
				? [...c.vars]
				: (BOT_VAR_TYPES.map((t) => ({ type: t, value: '' })) as Array<{ type: string; value: string }>);
		spotifyClientSecret = c.spotifyClientSecret ?? '';
		spotifyClientId = c.spotifyClientId ?? '';
		finnhubAPIKey = c.finnhubAPIKey ?? '';
		wheelofnamesAPIKey = c.wheelofnamesAPIKey ?? '';
		braveSearchAPIKey = c.braveSearchAPIKey ?? '';
		additionalTokens = c.additionalTokens ?? [];
		rsiExtensionId = c.rsiExtensionId ?? '';
		websocketAllowedOrigins = c.websocketAllowedOrigins ?? [];
	});

	function getVarValue(type: string): string {
		return vars.find((v) => v.type === type)?.value ?? '';
	}

	function setVarValue(type: string, value: string) {
		const idx = vars.findIndex((v) => v.type === type);
		if (idx >= 0) {
			vars = vars.map((v, i) => (i === idx ? { ...v, value } : v));
		} else {
			vars = [...vars, { type, value }];
		}
	}

	function addAdditionalToken() {
		const t = newAdditionalToken.trim();
		if (t && !additionalTokens.includes(t)) {
			additionalTokens = [...additionalTokens, t];
			newAdditionalToken = '';
		}
	}

	function removeAdditionalToken(t: string) {
		additionalTokens = additionalTokens.filter((x) => x !== t);
	}

	function addWebsocketOrigin() {
		const o = newWebsocketOrigin.trim();
		if (o && !websocketAllowedOrigins.includes(o)) {
			websocketAllowedOrigins = [...websocketAllowedOrigins, o];
			newWebsocketOrigin = '';
		}
	}

	function removeWebsocketOrigin(o: string) {
		websocketAllowedOrigins = websocketAllowedOrigins.filter((x) => x !== o);
	}

	function buildPayload(): BotConfigPayload {
		return {
			isPublicOnInternet,
			apiURL: apiURL || undefined,
			connect,
			issuesURL: issuesURL || undefined,
			dashboardURL: dashboardURL || undefined,
			botDisplayName: botDisplayName || undefined,
			versionDisplaySuffix: versionDisplaySuffix || undefined,
			token: token || undefined,
			directory: directory || undefined,
			prefix: prefix || undefined,
			ownerID: ownerID || undefined,
			databaseURL: databaseURL || undefined,
			databaseName: databaseName || undefined,
			openRouterAPIKey: openRouterAPIKey || undefined,
			aiFeaturesEnabled,
			cdnURL: cdnURL || undefined,
			S3Config: {
				S3_KEY: s3Key || undefined,
				S3_SECRET: s3Secret || undefined,
				S3_REGION: s3Region || undefined,
				S3_ENDPOINT: s3Endpoint || undefined,
				S3_BUCKET: s3Bucket || undefined
			},
			doMFA,
			APIBearerToken: APIBearerToken || undefined,
			JWTSecret: JWTSecret || undefined,
			logLevel: logLevel || undefined,
			ansiLogFile,
			FNAPIKey: FNAPIKey || undefined,
			fnCommands,
			dashMongoURI: dashMongoURI || undefined,
			urbanAPIKey: urbanAPIKey || undefined,
			vars: vars.length > 0 ? vars : undefined,
			spotifyClientSecret: spotifyClientSecret || undefined,
			spotifyClientId: spotifyClientId || undefined,
			finnhubAPIKey: finnhubAPIKey || undefined,
			wheelofnamesAPIKey: wheelofnamesAPIKey || undefined,
			braveSearchAPIKey: braveSearchAPIKey || undefined,
			additionalTokens: additionalTokens.length > 0 ? additionalTokens : undefined,
			rsiExtensionId: rsiExtensionId || undefined,
			websocketAllowedOrigins:
				websocketAllowedOrigins.length > 0 ? websocketAllowedOrigins : undefined
		};
	}

	async function save() {
		message = null;
		saving = true;
		try {
			const res = await fetch('/api/owner/bot-config', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(buildPayload())
			});
			const json = await res.json().catch(() => ({}));
			if (!res.ok) {
				message = { type: 'error', text: json?.error?.message ?? json?.error ?? 'Save failed' };
				return;
			}
			message = {
				type: 'success',
				text: 'Config saved. Some changes may require a bot restart.'
			};
			await invalidateAll();
		} catch (e) {
			message = { type: 'error', text: e instanceof Error ? e.message : 'Save failed' };
		} finally {
			saving = false;
		}
	}
</script>

<svelte:head>
	<title>Bot Config — Owner</title>
</svelte:head>

<DashboardPageContent>
	<Card>
		<CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
			<div class="space-y-1">
				<CardTitle class="text-xl">Bot Config</CardTitle>
				<CardDescription>
					Edit coolbot.cfg options. Changes are written to disk; some require a bot restart.
				</CardDescription>
			</div>
			<DashboardPageActions>
				<Button href="/u/owner/dashboard" variant="outline">Back to Owner Dashboard</Button>
			</DashboardPageActions>
		</CardHeader>
	</Card>

	{#if data?.loadError}
		<div class="rounded-md bg-destructive/10 text-destructive text-sm px-4 py-2">
			{data.loadError}
		</div>
	{/if}
	{#if message}
		<div
			class="rounded-md text-sm px-4 py-2 {message.type === 'success'
				? 'bg-green-500/10 text-green-700 dark:text-green-400'
				: 'bg-destructive/10 text-destructive'}"
		>
			{message.text}
		</div>
	{/if}

	<!-- Core / Discord -->
	<Card>
		<CardHeader>
			<CardTitle class="flex items-center gap-2">
				<Settings class="h-5 w-5" />
				Core & Discord
			</CardTitle>
			<CardDescription>Token, prefix, owner, directory, and public/connect flags.</CardDescription>
		</CardHeader>
		<CardContent class="space-y-4">
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="token">Discord Token</Label>
					<Input id="token" type="password" bind:value={token} placeholder="TOKEN_HERE" class="font-mono" />
				</div>
				<div class="space-y-2">
					<Label for="prefix">Command Prefix</Label>
					<Input id="prefix" bind:value={prefix} placeholder="!" />
				</div>
				<div class="space-y-2">
					<Label for="ownerID">Owner ID</Label>
					<Input id="ownerID" bind:value={ownerID} placeholder="OWNERID_HERE" class="font-mono" />
				</div>
				<div class="space-y-2">
					<Label for="directory">Directory</Label>
					<Input id="directory" bind:value={directory} placeholder="Documents/CoolBot2" />
				</div>
			</div>
			<div class="flex flex-wrap gap-6">
				<div class="flex items-center gap-2">
					<Switch id="isPublicOnInternet" bind:checked={isPublicOnInternet} />
					<Label for="isPublicOnInternet">Public on internet</Label>
				</div>
				<div class="flex items-center gap-2">
					<Switch id="connect" bind:checked={connect} />
					<Label for="connect">Connect</Label>
				</div>
			</div>
		</CardContent>
	</Card>

	<!-- API & URLs -->
	<Card>
		<CardHeader>
			<CardTitle class="flex items-center gap-2">
				<Globe class="h-5 w-5" />
				API & URLs
			</CardTitle>
			<CardDescription>API URL, dashboard URL, CDN, issues URL, display name.</CardDescription>
		</CardHeader>
		<CardContent class="space-y-4">
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="apiURL">API URL</Label>
					<Input id="apiURL" bind:value={apiURL} placeholder="https://api.example.com" />
				</div>
				<div class="space-y-2">
					<Label for="dashboardURL">Dashboard URL</Label>
					<Input id="dashboardURL" bind:value={dashboardURL} placeholder="https://coolbot.dev" />
				</div>
				<div class="space-y-2">
					<Label for="botDisplayName">Bot display name</Label>
					<Input id="botDisplayName" bind:value={botDisplayName} placeholder="CoolBot" />
				</div>
				<div class="space-y-2">
					<Label for="versionDisplaySuffix">Version display suffix</Label>
					<Input id="versionDisplaySuffix" bind:value={versionDisplaySuffix} placeholder="OSS" />
					<p class="text-muted-foreground text-xs">
						Optional public label after bot version strings, e.g. <code>OSS</code> → <code>v-2.60.28 (OSS)</code>.
						Does not affect updates or JAR versioning.
					</p>
				</div>
				<div class="space-y-2">
					<Label for="cdnURL">CDN URL</Label>
					<Input id="cdnURL" bind:value={cdnURL} placeholder="https://cdn.example.com/..." />
				</div>
				<div class="space-y-2 sm:col-span-2">
					<Label for="issuesURL">Issues URL</Label>
					<Input id="issuesURL" bind:value={issuesURL} placeholder="https://github.com/.../issues" />
				</div>
			</div>
		</CardContent>
	</Card>

	<!-- Database -->
	<Card>
		<CardHeader>
			<CardTitle class="flex items-center gap-2">
				<Database class="h-5 w-5" />
				Database
			</CardTitle>
			<CardDescription>MongoDB URL and database name.</CardDescription>
		</CardHeader>
		<CardContent class="space-y-4">
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="databaseURL">Database URL</Label>
					<Input id="databaseURL" bind:value={databaseURL} placeholder="mongodb://localhost:27017" class="font-mono" />
				</div>
				<div class="space-y-2">
					<Label for="databaseName">Database Name</Label>
					<Input id="databaseName" bind:value={databaseName} placeholder="Production" />
				</div>
				<div class="space-y-2 sm:col-span-2">
					<Label for="dashMongoURI">Dashboard Mongo URI</Label>
					<Input id="dashMongoURI" bind:value={dashMongoURI} placeholder="MONGODB_DASHBOARD_DB_URI_HERE" class="font-mono" />
				</div>
			</div>
		</CardContent>
	</Card>

	<!-- AI / OpenRouter -->
	<Card>
		<CardHeader>
			<CardTitle class="flex items-center gap-2">
				<Zap class="h-5 w-5" />
				AI & OpenRouter
			</CardTitle>
			<CardDescription>Set the key for AI usage billed to CoolBot. Servers can also supply their own OpenRouter keys.</CardDescription>
		</CardHeader>
		<CardContent class="space-y-4">
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="openRouterAPIKey">OpenRouter API Key</Label>
					<Input id="openRouterAPIKey" type="password" bind:value={openRouterAPIKey} placeholder="OPENROUTER_API_KEY" class="font-mono" />
				</div>
			</div>
			<div class="flex items-center gap-2">
				<Switch id="aiFeaturesEnabled" bind:checked={aiFeaturesEnabled} />
				<Label for="aiFeaturesEnabled">Enable managed AI usage</Label>
			</div>
		</CardContent>
	</Card>

	<!-- S3 -->
	<Card>
		<CardHeader>
			<CardTitle class="flex items-center gap-2">
				<Key class="h-5 w-5" />
				S3 Config
			</CardTitle>
			<CardDescription>S3 credentials and connection settings used for updates/assets.</CardDescription>
		</CardHeader>
		<CardContent class="space-y-4">
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="s3Key">S3 Key</Label>
					<Input id="s3Key" type="password" bind:value={s3Key} placeholder="KEY" class="font-mono" />
				</div>
				<div class="space-y-2">
					<Label for="s3Secret">S3 Secret</Label>
					<Input id="s3Secret" type="password" bind:value={s3Secret} placeholder="SECRET" class="font-mono" />
				</div>
				<div class="space-y-2">
					<Label for="s3Region">S3 Region</Label>
					<Input id="s3Region" bind:value={s3Region} placeholder="region" class="font-mono" />
				</div>
				<div class="space-y-2">
					<Label for="s3Endpoint">S3 Endpoint</Label>
					<Input id="s3Endpoint" bind:value={s3Endpoint} placeholder="s3" class="font-mono" />
				</div>
				<div class="space-y-2 sm:col-span-2">
					<Label for="s3Bucket">S3 Bucket</Label>
					<Input id="s3Bucket" bind:value={s3Bucket} placeholder="coolbot" class="font-mono" />
				</div>
			</div>
		</CardContent>
	</Card>

	<!-- Security -->
	<Card>
		<CardHeader>
			<CardTitle class="flex items-center gap-2">
				<Shield class="h-5 w-5" />
				Security
			</CardTitle>
			<CardDescription>API bearer token, JWT secret, MFA.</CardDescription>
		</CardHeader>
		<CardContent class="space-y-4">
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="APIBearerToken">API Bearer Token</Label>
					<Input id="APIBearerToken" type="password" bind:value={APIBearerToken} class="font-mono" />
				</div>
				<div class="space-y-2">
					<Label for="JWTSecret">JWT Secret</Label>
					<Input id="JWTSecret" type="password" bind:value={JWTSecret} class="font-mono" />
				</div>
			</div>
			<div class="flex items-center gap-2">
				<Switch id="doMFA" bind:checked={doMFA} />
				<Label for="doMFA">Do MFA</Label>
			</div>
		</CardContent>
	</Card>

	<!-- Logging -->
	<Card>
		<CardHeader>
			<CardTitle class="flex items-center gap-2">
				<FileText class="h-5 w-5" />
				Logging
			</CardTitle>
			<CardDescription>Log level and ANSI log file.</CardDescription>
		</CardHeader>
		<CardContent class="space-y-4">
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="logLevel">Log Level</Label>
					<select
						id="logLevel"
						bind:value={logLevel}
						class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					>
						{#each LOG_LEVELS as lv}
							<option value={lv}>{lv}</option>
						{/each}
					</select>
				</div>
				<div class="flex items-center gap-2 pt-8">
					<Switch id="ansiLogFile" bind:checked={ansiLogFile} />
					<Label for="ansiLogFile">ANSI log file</Label>
				</div>
			</div>
		</CardContent>
	</Card>

	<!-- Features: FN, Urban -->
	<Card>
		<CardHeader>
			<CardTitle>Features</CardTitle>
			<CardDescription>Fortnite commands, Urban Dictionary, and related API keys.</CardDescription>
		</CardHeader>
		<CardContent class="space-y-4">
			<div class="flex items-center gap-2">
				<Switch id="fnCommands" bind:checked={fnCommands} />
				<Label for="fnCommands">Fortnite commands enabled</Label>
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="FNAPIKey">Fortnite API Key</Label>
					<Input id="FNAPIKey" type="password" bind:value={FNAPIKey} placeholder="FNAPI_KEY_HERE" class="font-mono" />
				</div>
				<div class="space-y-2">
					<Label for="urbanAPIKey">Urban Dictionary API Key</Label>
					<Input id="urbanAPIKey" bind:value={urbanAPIKey} placeholder="URBAN_API_KEY_HERE" class="font-mono" />
				</div>
			</div>
		</CardContent>
	</Card>

	<!-- Integrations -->
	<Card>
		<CardHeader>
			<CardTitle>Integrations</CardTitle>
			<CardDescription>Spotify, Finnhub, Wheel of Names, Brave Search.</CardDescription>
		</CardHeader>
		<CardContent class="space-y-4">
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="spotifyClientId">Spotify Client ID</Label>
					<Input id="spotifyClientId" bind:value={spotifyClientId} placeholder="SPOTIFY_CLIENT_ID_HERE" class="font-mono" />
				</div>
				<div class="space-y-2">
					<Label for="spotifyClientSecret">Spotify Client Secret</Label>
					<Input id="spotifyClientSecret" type="password" bind:value={spotifyClientSecret} placeholder="SPOTIFY_CLIENT_SECRET_HERE" class="font-mono" />
				</div>
				<div class="space-y-2">
					<Label for="finnhubAPIKey">Finnhub API Key</Label>
					<Input id="finnhubAPIKey" type="password" bind:value={finnhubAPIKey} placeholder="FINNHUB_API_KEY_HERE" class="font-mono" />
				</div>
				<div class="space-y-2">
					<Label for="wheelofnamesAPIKey">Wheel of Names API Key</Label>
					<Input id="wheelofnamesAPIKey" bind:value={wheelofnamesAPIKey} placeholder="WHEELOFNAMES_API_KEY_HERE" class="font-mono" />
				</div>
				<div class="space-y-2 sm:col-span-2">
					<Label for="braveSearchAPIKey">Brave Search API Key</Label>
					<Input id="braveSearchAPIKey" type="password" bind:value={braveSearchAPIKey} class="font-mono" />
				</div>
			</div>
		</CardContent>
	</Card>

	<!-- Bot Vars -->
	<Card>
		<CardHeader>
			<CardTitle class="flex items-center gap-2">
				<ListPlus class="h-5 w-5" />
				Bot Vars
			</CardTitle>
			<CardDescription>AI timeouts, retention, models; Star Citizen hangar flags.</CardDescription>
		</CardHeader>
		<CardContent>
			<div class="space-y-3">
				{#each BOT_VAR_TYPES as type}
					<div class="flex flex-wrap items-center gap-2">
						<Label for="var-{type}" class="w-48 shrink-0 font-mono text-xs">{type}</Label>
						<Input
							id="var-{type}"
							class="max-w-md font-mono text-sm"
							value={getVarValue(type)}
							oninput={(e) => setVarValue(type, e.currentTarget.value)}
						/>
					</div>
				{/each}
			</div>
		</CardContent>
	</Card>

	<!-- Additional tokens -->
	<Card>
		<CardHeader>
			<CardTitle>Additional Tokens</CardTitle>
			<CardDescription>Extra Discord bot tokens.</CardDescription>
		</CardHeader>
		<CardContent class="space-y-2">
			<div class="flex gap-2">
				<Input
					placeholder="Add token"
					bind:value={newAdditionalToken}
					onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addAdditionalToken())}
				/>
				<Button type="button" variant="outline" onclick={addAdditionalToken}>Add</Button>
			</div>
			{#if additionalTokens.length > 0}
				<ul class="space-y-1">
					{#each additionalTokens as t}
						<li class="flex items-center gap-2">
							<code class="flex-1 truncate rounded bg-muted px-2 py-1 text-xs font-mono">***{t.slice(-4)}</code>
							<Button type="button" variant="ghost" size="sm" onclick={() => removeAdditionalToken(t)}>
								<Trash2 class="h-4 w-4" />
							</Button>
						</li>
					{/each}
				</ul>
			{/if}
		</CardContent>
	</Card>

	<!-- WebSocket & RSI -->
	<Card>
		<CardHeader>
			<CardTitle>WebSocket & RSI</CardTitle>
			<CardDescription>Allowed origins for live log WebSocket; RSI extension ID.</CardDescription>
		</CardHeader>
		<CardContent class="space-y-4">
			<div class="space-y-2">
				<Label for="rsiExtensionId">RSI Extension ID</Label>
				<Input id="rsiExtensionId" bind:value={rsiExtensionId} placeholder="emjkmeknelneooaicpnmajjjmdlkpbbf" class="font-mono" />
			</div>
			<div class="space-y-2">
				<Label>WebSocket Allowed Origins</Label>
				<div class="flex gap-2">
					<Input
						placeholder="https://coolbot.dev"
						bind:value={newWebsocketOrigin}
						onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addWebsocketOrigin())}
					/>
					<Button type="button" variant="outline" onclick={addWebsocketOrigin}>Add</Button>
				</div>
				{#if websocketAllowedOrigins.length > 0}
					<ul class="space-y-1">
						{#each websocketAllowedOrigins as o}
							<li class="flex items-center gap-2">
								<code class="flex-1 truncate rounded bg-muted px-2 py-1 text-xs">{o}</code>
								<Button type="button" variant="ghost" size="sm" onclick={() => removeWebsocketOrigin(o)}>
									<Trash2 class="h-4 w-4" />
								</Button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</CardContent>
	</Card>

	<DashboardFormFooter>
		<Button onclick={save} disabled={saving || !!data?.loadError}>
			<Save class="mr-2 h-4 w-4" />
			{saving ? 'Saving…' : 'Save config'}
		</Button>
	</DashboardFormFooter>
</DashboardPageContent>
