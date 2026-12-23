export interface WorkflowResourceOption {
	object_id: string;
	object_name: string;
	description?: string;
	type?: number | string;
	tags?: string[];
}

export interface WorkflowResourceBundle {
	channels: WorkflowResourceOption[];
	textChannels: WorkflowResourceOption[];
	voiceChannels: WorkflowResourceOption[];
	categoryChannels: WorkflowResourceOption[];
	forumChannels: WorkflowResourceOption[];
	roles: WorkflowResourceOption[];
	members: WorkflowResourceOption[];
	ticketCategories: WorkflowResourceOption[];
}

const emptyBundle: WorkflowResourceBundle = {
	channels: [],
	textChannels: [],
	voiceChannels: [],
	categoryChannels: [],
	forumChannels: [],
	roles: [],
	members: [],
	ticketCategories: []
};

const cache = new Map<string, Promise<WorkflowResourceBundle>>();

function normalizeOption(raw: any, fallbackName = 'Unknown'): WorkflowResourceOption {
	return {
		object_id: String(raw?.object_id ?? raw?.id ?? raw?.snowflakeID ?? ''),
		object_name: String(raw?.object_name ?? raw?.name ?? raw?.title ?? fallbackName),
		description:
			raw?.description ?? raw?.topic ?? raw?.typeName ?? raw?.status ?? undefined,
		type: raw?.type
	};
}

function normalizeBundle(data: any): WorkflowResourceBundle {
	if (!data) {
		return emptyBundle;
	}

	return {
		channels: (data.channels ?? []).map((item: any) => normalizeOption(item)),
		textChannels: (data.textChannels ?? []).map((item: any) => normalizeOption(item)),
		voiceChannels: (data.voiceChannels ?? []).map((item: any) => normalizeOption(item)),
		categoryChannels: (data.categoryChannels ?? []).map((item: any) => normalizeOption(item)),
		forumChannels: (data.forumChannels ?? []).map((item: any) => normalizeOption(item)),
		roles: (data.roles ?? []).map((item: any) => normalizeOption(item)),
		members: (data.members ?? []).map((item: any) => normalizeOption(item)),
		ticketCategories: (data.ticketCategories ?? []).map((item: any) => normalizeOption(item))
	};
}

export async function loadWorkflowResources(serverId: string): Promise<WorkflowResourceBundle> {
	if (!serverId) {
		return emptyBundle;
	}

	if (!cache.has(serverId)) {
		cache.set(
			serverId,
			fetch('/api/workflow-resources', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ serverId })
			})
				.then(async (response) => {
					if (!response.ok) {
						throw new Error('Failed to load workflow resources');
					}
					const payload = await response.json();
					return normalizeBundle(payload?.data ?? payload);
				})
				.catch((error) => {
					cache.delete(serverId);
					throw error;
				})
		);
	}

	return cache.get(serverId) ?? Promise.resolve(emptyBundle);
}

export function clearWorkflowResourceCache(serverId?: string) {
	if (serverId) {
		cache.delete(serverId);
		return;
	}
	cache.clear();
}

export function getResourceOptions(bundle: WorkflowResourceBundle | null | undefined, resourceType?: string) {
	if (!bundle) {
		return [];
	}

	switch (resourceType) {
		case 'text_channel': {
			const textLikeChannels = bundle.textChannels.length > 0 ? bundle.textChannels : bundle.channels;
			const deduped = new Map<string, WorkflowResourceOption>();
			for (const option of [...textLikeChannels, ...bundle.forumChannels]) {
				deduped.set(option.object_id, option);
			}
			return Array.from(deduped.values());
		}
		case 'voice_channel':
			return bundle.voiceChannels;
		case 'category_channel':
			return bundle.categoryChannels;
		case 'role':
			return bundle.roles;
		case 'user':
		case 'member':
			return bundle.members;
		case 'ticket_category':
			return bundle.ticketCategories;
		case 'channel':
		default:
			return bundle.channels;
	}
}

export function resourceTypeLabel(resourceType?: string): string {
	switch (resourceType) {
		case 'text_channel':
			return 'channels';
		case 'voice_channel':
			return 'voice channels';
		case 'category_channel':
			return 'categories';
		case 'role':
			return 'roles';
		case 'user':
		case 'member':
			return 'members';
		case 'ticket_category':
			return 'ticket categories';
		case 'channel':
		default:
			return 'channels';
	}
}
