<script lang="ts">
  import DiscordEntityPicker, { type DiscordEntityOption } from '$lib/components/ui/DiscordEntityPicker.svelte';
  import MultiSelectField from '$lib/components/ui/MultiSelectField.svelte';
  import { Page, PageToolbar, PageBody, PageState, Callout } from '$lib/components/page';
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Switch } from '$lib/components/ui/switch';
  import { Badge } from '$lib/components/ui/badge';
  import ServerBrandingSection from '$lib/components/server-branding/ServerBrandingSection.svelte';
  import RolePermissionsModal from '$lib/components/server/RolePermissionsModal.svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Search, ChevronRight, AlertCircle, CheckCircle2, Save, X, Loader2, Plus, Trash2, Shield, Palette } from 'lucide-svelte';
  import type { ActionData, PageData } from './$types';
  import { enhance } from '$app/forms';
  import { serverStore } from '$lib/stores/serverStore';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  // Progressive loading states
  let isLoading = $state(true);
  let loadingMetadata = $state(false); // Start as false - features can show without metadata
  let loadingFullServer = $state(true);
  let heavyDataLoaded = $state(false);
  
  // Data state
  let config = $state<any>(null);
  let server = $state<any>(null);
  let metadata = $state<any>({});
  let originalConfig = $state<any>(null);
  
  // UI state
  let searchQuery = $state('');
  // Server branding + bot notification channel live in a dialog, not in the feature list flow.
  let showServerProfile = $state(
    typeof window !== 'undefined' && window.location.hash === '#bot-notifications'
  );
  let showEnabledOnly = $state(false);
  let expandedFeatures: number[] = $state([]);
  let isSubmitting = $state(false);
  let saveStatus = $state<'not-saved' | 'saving' | 'saved' | 'no-changes' | null>(null);
  let errorMessage = $state('');
  let selectedTag = $state('');
  let showRolePermissionsModal = $state(false);
  let categoryFilterInitialized = $state(false);
  let botNotificationsChannelId = $state('');

  type VCManagerRoute = {
    categoryId: string;
    joinChannelId: string;
  };

  function routesMatch(currentRoutes: any, normalizedRoutes: VCManagerRoute[]) {
    return Array.isArray(currentRoutes) &&
      currentRoutes.length === normalizedRoutes.length &&
      currentRoutes.every((route: any, index: number) =>
        route?.categoryId === normalizedRoutes[index]?.categoryId &&
        route?.joinChannelId === normalizedRoutes[index]?.joinChannelId
      );
  }

  function isFeatureVisible(featureType: string) {
    return metadata?.[featureType]?.status !== 'DISABLED';
  }

  function readVCManagerRoutes(target: any): VCManagerRoute[] {
    if (!target || typeof target !== 'object' || !Array.isArray(target.vcManagerRoutes)) {
      return [];
    }

    return target.vcManagerRoutes.map((route: any) => ({
      categoryId: typeof route?.categoryId === 'string' ? route.categoryId : '',
      joinChannelId: typeof route?.joinChannelId === 'string' ? route.joinChannelId : ''
    }));
  }

  function normalizeVCManagerRoutes(target: any): VCManagerRoute[] {
    if (!target || typeof target !== 'object') {
      return [];
    }
    const normalizedRoutes = readVCManagerRoutes(target);
    if (!routesMatch(target.vcManagerRoutes, normalizedRoutes)) {
      target.vcManagerRoutes = normalizedRoutes;
    }
    return target.vcManagerRoutes;
  }

  function syncVCManagerRoutes(target: any) {
    if (!target || typeof target !== 'object') {
      return false;
    }

    const normalizedRoutes = readVCManagerRoutes(target);
    if (routesMatch(target.vcManagerRoutes, normalizedRoutes)) {
      return false;
    }

    target.vcManagerRoutes = normalizedRoutes;
    return true;
  }

  function sanitizeVCManagerRoutes(target: any): VCManagerRoute[] {
    const normalizedRoutes = normalizeVCManagerRoutes(target);
    const seenRoutes = new Set<string>();
    target.vcManagerRoutes = normalizedRoutes.filter((route: VCManagerRoute) => {
      if (!route.categoryId || !route.joinChannelId) {
        return false;
      }

      const routeKey = `${route.categoryId}:${route.joinChannelId}`;
      if (seenRoutes.has(routeKey)) {
        return false;
      }

      seenRoutes.add(routeKey);
      return true;
    });

    return target.vcManagerRoutes;
  }

  function getOptionValues(option: any) {
    if (Array.isArray(option?.values)) {
      return option.values;
    }
    if (option?.values === undefined || option?.values === null) {
      return [];
    }
    return [option.values];
  }

  function getOptionDefaultValues(optionMeta: any) {
    return optionMeta?.isOptional ? [] : ['DEFAULT_VALUE'];
  }

  function optionValuesMatch(option: any, nextValues: any[]) {
    const currentValues = getOptionValues(option);
    return currentValues.length === nextValues.length &&
      currentValues.every((value: any, index: number) => value === nextValues[index]);
  }

  function normalizeFeatureOption(featureType: string, option: any) {
    if (!option || typeof option !== 'object') {
      return false;
    }

    let changed = false;
    const normalizedValues = getOptionValues(option);
    if (!Array.isArray(option.values) || !optionValuesMatch(option, normalizedValues)) {
      option.values = normalizedValues;
      changed = true;
    }

    const optionMeta = getOptionMetadata(featureType, option.name);
    const shouldBeMultiSelect = isFeatureOptionMultiSelect(featureType, option);

    if (shouldBeMultiSelect) {
      if (!option.allowMultiple) {
        option.allowMultiple = true;
        changed = true;
      }
    } else if (option.allowMultiple) {
      const nextValues = normalizedValues.length > 0
        ? [normalizedValues[0]]
        : getOptionDefaultValues(optionMeta);

      if (!optionValuesMatch(option, nextValues)) {
        option.values = nextValues;
        changed = true;
      }

      option.allowMultiple = false;
      changed = true;
    }

    if (option.type === 'BOOLEAN' && typeof option.values?.[0] === 'string') {
      option.values[0] = option.values[0] === 'true';
      changed = true;
    }

    return changed;
  }

  function normalizeFeatureOptions(target: any) {
    if (!target?.features || !Array.isArray(target.features)) {
      return false;
    }

    let changed = false;
    target.features.forEach((feature: any) => {
      if (!feature?.options || !Array.isArray(feature.options)) {
        return;
      }

      feature.options.forEach((option: any) => {
        if (normalizeFeatureOption(feature.type, option)) {
          changed = true;
        }
      });
    });

    return changed;
  }

  function normalizeEditableConfig(target: any) {
    if (!target || typeof target !== 'object') {
      return false;
    }

    let changed = false;

    if (syncVCManagerRoutes(target)) {
      changed = true;
    }

    if (!target.features && Object.keys(target).length > 0) {
      target.features = [];
      changed = true;
    }

    if (normalizeFeatureOptions(target)) {
      changed = true;
    }

    if (changed) {
      target._booleanConverted = true;
    }

    return changed;
  }

  // Initialize from server data
  $effect(() => {
    if (data && data.server && !config) {
      // Use config from data, or create empty object if null/undefined
      const configData = data.config ?? {};

      // Deep clone config data
      const clonedConfig = JSON.parse(JSON.stringify(configData));
      normalizeEditableConfig(clonedConfig);
      config = clonedConfig;
      server = data.server;
      botNotificationsChannelId = data.botNotifications?.botNotificationsChannelId ?? '';
      // Set originalConfig to the same cloned data BEFORE any transformations
      originalConfig = JSON.parse(JSON.stringify(clonedConfig));
      
      // Reset category filter so it defaults to "All" when metadata loads (like ai/usage)
      categoryFilterInitialized = false;
      
      // Ensure status is null on initial load
      saveStatus = null;
      
      // After all transformations, ensure originalConfig matches config exactly
      // This prevents false positives for hasChanges on initial load
      // Do this BEFORE setting isLoading to false so the effect doesn't run prematurely
      originalConfig = JSON.parse(JSON.stringify(config));
      
      // Initialize expanded state: load from localStorage (per server) or default to enabled features with options
      if (config?.features?.length && expandedFeatures.length === 0) {
        const storageKey = `dashboard-edit-expanded-${data.serverId}`;
        try {
          const stored = typeof localStorage !== 'undefined' && localStorage.getItem(storageKey);
          if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.every((i: unknown) => typeof i === 'number' && i >= 0 && i < config.features.length)) {
              expandedFeatures = [...parsed];
            }
          }
        } catch (_) { /* ignore invalid stored state */ }
        if (expandedFeatures.length === 0) {
          config.features.forEach((f: any, idx: number) => {
            if (f?.enabled && f?.options?.length) expandedFeatures.push(idx);
          });
          expandedFeatures = [...expandedFeatures];
        }
      }
      
      // Now set loading to false - originalConfig is already synced
      isLoading = false;
      
      // Set filtered features immediately after config is set - NO FILTERING, just show all
      if (config?.features && Array.isArray(config.features)) {
        filteredFeatures = config.features
          .map((feature: any, idx: number) => ({ feature, idx }))
          .filter((item: any) => isFeatureVisible(item.feature.type))
          .sort((a: any, b: any) => (a.feature.type || '').localeCompare(b.feature.type || ''));
      }
      
      // Load heavy data only once
      if (!heavyDataLoaded) {
        heavyDataLoaded = true;
        loadHeavyData();
      }
    }
  });

  $effect(() => {
    if (!config || !originalConfig) {
      return;
    }

    let configChanged = false;
    let originalChanged = false;

    if (normalizeFeatureOptions(config)) {
      config._booleanConverted = true;
      configChanged = true;
    }

    if (normalizeFeatureOptions(originalConfig)) {
      originalConfig._booleanConverted = true;
      originalChanged = true;
    }

    if (configChanged) {
      config = { ...config };
    }

    if (originalChanged) {
      originalConfig = { ...originalConfig };
    }
  });

  // Function to update filtered features
  function updateFilteredFeatures() {
    if (!config || !config.features || !Array.isArray(config.features)) {
      filteredFeatures = [];
      return;
    }
    
    const features = config.features;
    const hasMetadata = Object.keys(metadata).length > 0;
    
    const result = features
      .map((feature: any, idx: number) => ({ feature, idx }))
      .filter((item: any) => {
        if (!isFeatureVisible(item.feature.type)) return false;

        // Filter by tag if one is selected (only if metadata is loaded)
        if (selectedTag && hasMetadata) {
          const featureMeta = metadata?.[item.feature.type];
          if (!featureMeta?.tags?.includes(selectedTag)) return false;
        }
        
        if (showEnabledOnly && !item.feature.enabled) return false;
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        
        // Get feature metadata for search
        const featureMeta = metadata?.[item.feature.type];
        
        return item.feature.type?.toLowerCase().includes(q) ||
               featureMeta?.name?.toLowerCase().includes(q) ||
               featureMeta?.description?.toLowerCase().includes(q) ||
               featureMeta?.tags?.some((tag: string) => tag.toLowerCase().includes(q)) ||
               item.feature.options?.some((o: any) => 
                 o.name?.toLowerCase().includes(q) || o.type?.toLowerCase().includes(q)
               );
      })
      .sort((a: any, b: any) => (a.feature.type || '').localeCompare(b.feature.type || ''));
    
    filteredFeatures = result;
  }

  // Update filtered features when filters change
  $effect(() => {
    // Only update if config is already initialized (not during initial load)
    if (config && !isLoading) {
      updateFilteredFeatures();
    }
  });

  // Load heavy data client-side (only called once)
  async function loadHeavyData() {
    // Load feature metadata
    try {
      loadingMetadata = true;
      const metadataRes = await fetch('/api/feature-metadata');
      if (metadataRes.ok) {
        const metadataData = await metadataRes.json();
        metadata = metadataData.metadata || {};
      }
    } catch (error) {
      console.error('Error loading feature metadata:', error);
      metadata = {};
    } finally {
      loadingMetadata = false;
    }

    // Load full server data if needed
    if (!server?.textChannels && !server?.voiceChannels && !server?.roles) {
      try {
        loadingFullServer = true;
        const fullServerRes = await fetch('/api/guild-full', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ serverId: data.serverId })
        });
        if (fullServerRes.ok) {
          const fullServerData = await fullServerRes.json();
          server = {
            ...server,
            ...fullServerData.data
          };
        }
      } catch (error) {
        console.error('Error loading full server data:', error);
      } finally {
        loadingFullServer = false;
      }
    } else {
      loadingFullServer = false;
    }
  }

  // Get all unique tags from feature metadata
  let allTags = $derived.by(() => {
    if (!metadata) return [];
    const tags = new Set<string>();
    Object.entries(metadata).forEach(([featureType, feature]: [string, any]) => {
      if (!isFeatureVisible(featureType)) {
        return;
      }
      if (feature.tags) {
        feature.tags.forEach((tag: string) => tags.add(tag));
      }
    });
    return Array.from(tags).sort();
  });

  // Category filter: all-by-default (like ai/usage) — set to "All" when tags first become available
  $effect(() => {
    const tags = allTags;
    if (tags.length > 0 && !categoryFilterInitialized) {
      selectedTag = '';
      categoryFilterInitialized = true;
    }
  });

  // Filter and sort features - use reactive statement to ensure it runs
  let filteredFeatures = $state<Array<{ feature: any; idx: number }>>([]);
  
  $effect(() => {
    if (!config || !config.features || !Array.isArray(config.features)) {
      filteredFeatures = [];
      return;
    }
    
    const features = config.features;
    const hasMetadata = Object.keys(metadata).length > 0;
    
    const result = features
      .map((feature: any, idx: number) => ({ feature, idx }))
      .filter((item: any) => {
        if (!isFeatureVisible(item.feature.type)) return false;

        // Filter by tag if one is selected (only if metadata is loaded)
        if (selectedTag && hasMetadata) {
          const featureMeta = metadata?.[item.feature.type];
          if (!featureMeta?.tags?.includes(selectedTag)) return false;
        }
        
        if (showEnabledOnly && !item.feature.enabled) return false;
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        
        // Get feature metadata for search
        const featureMeta = metadata?.[item.feature.type];
        
        return item.feature.type?.toLowerCase().includes(q) ||
               featureMeta?.name?.toLowerCase().includes(q) ||
               featureMeta?.description?.toLowerCase().includes(q) ||
               featureMeta?.tags?.some((tag: string) => tag.toLowerCase().includes(q)) ||
               item.feature.options?.some((o: any) => 
                 o.name?.toLowerCase().includes(q) || o.type?.toLowerCase().includes(q)
               );
      })
      .sort((a: any, b: any) => (a.feature.type || '').localeCompare(b.feature.type || ''));
    
    filteredFeatures = result;
  });

  // Get feature metadata for display
  function getFeatureMetadata(featureType: string) {
    return metadata?.[featureType] || {
      name: featureType,
      description: 'No description available',
      tags: [],
      options: []
    };
  }

  // Get option metadata for display
  function getOptionMetadata(featureType: string, optionName: string) {
    const featureMeta = metadata?.[featureType];
    const result = featureMeta?.options?.find((opt: any) => 
      opt.name.toLowerCase().replace(/_/g, '') === optionName.toLowerCase().replace(/_/g, '')
    ) || {
      description: 'No description available'
    };
    return result;
  }

  /**
   * Use multi-select editors when metadata says so, when the saved config has allowMultiple,
   * or when multiple values are already stored (feature_metadata from the API can omit isMultiple).
   */
  function isFeatureOptionMultiSelect(featureType: string, option: any) {
    if (!option || typeof option !== 'object') return false;
    const optionMeta = getOptionMetadata(featureType, option.name);
    if (optionMeta?.isMultiple) return true;
    if (option.allowMultiple === true) return true;
    const values = getOptionValues(option);
    if (
      values.length > 1 &&
      (option.type === 'CHANNEL' || option.type === 'ROLE' || option.type === 'STRING')
    ) {
      return true;
    }
    return false;
  }

  function toggleFeature(idx: number) {
    if (expandedFeatures.includes(idx)) {
      expandedFeatures = expandedFeatures.filter(i => i !== idx);
    } else {
      expandedFeatures = [...expandedFeatures, idx];
    }
  }

  // Persist expanded feature indices to localStorage (per server)
  $effect(() => {
    const serverId = data?.serverId;
    const expanded = expandedFeatures;
    if (typeof localStorage !== 'undefined' && serverId && Array.isArray(expanded)) {
      localStorage.setItem(`dashboard-edit-expanded-${serverId}`, JSON.stringify(expanded));
    }
  });

  // Helper functions to get dropdown options
  function getTextChannels() {
    return server?.textChannels || [];
  }

  function getVoiceChannels() {
    return server?.voiceChannels || [];
  }

  function getCategoryChannels() {
    return server?.categoryChannels || [];
  }

  function getVoiceChannelsForCategory(categoryId: string) {
    if (!categoryId) return [];
    return getVoiceChannels().filter((channel: any) => channel.parent_category_id === categoryId);
  }

  /** Text + forum channels for RAG (embedding_channels, rag_channels); forum channels can be selected from dashboard. */
  function getTextAndForumChannels() {
    const text = server?.textChannels || [];
    const forum = server?.forumChannels || [];
    return [...text, ...forum];
  }

  function getRoles() {
    return server?.roles || [];
  }

  function getAllChannels() {
    return server?.channels || [];
  }

  /** optionName: when 'embedding_channels' or 'rag_channels', use text+forum channel list. */
  function getOptionsForType(type: string, channelType?: string, optionName?: string) {
    switch (type) {
      case 'CHANNEL':
        if (optionName === 'embedding_channels' || optionName === 'rag_channels') {
          return getTextAndForumChannels();
        }
        switch (channelType) {
          case 'TEXT':
            return getTextChannels();
          case 'VOICE':
            return getVoiceChannels();
          case 'CATEGORY':
            return getCategoryChannels();
          default:
            return getAllChannels();
        }
      case 'ROLE':
        return getRoles();
      default:
        return [];
    }
  }

  function getFeatureOptionsForDisplay(feature: any) {
    return getFeatureOptionEntriesForDisplay(feature).map((entry: any) => entry.option);
  }

  function getPickerOptionsForType(type: string, channelType?: string, optionName?: string): DiscordEntityOption[] {
    const options = getOptionsForType(type, channelType, optionName);

    if (type === 'ROLE') {
      return options.map((role: any) => ({
        id: String(role.object_id ?? role.id ?? ''),
        label: String(role.object_name ?? role.name ?? ''),
        color: role.object_color ?? role.colorRaw ?? role.color ?? null,
        kind: 'role'
      })).filter((role: DiscordEntityOption) => role.id && role.label);
    }

    return options.map((channel: any) => ({
      id: String(channel.object_id ?? channel.id ?? ''),
      label: String(channel.object_name ?? channel.name ?? ''),
      subtitle: `#${String(channel.object_name ?? channel.name ?? '')}`,
      kind: channelType === 'CATEGORY' ? 'category' : 'channel'
    })).filter((channel: DiscordEntityOption) => channel.id && channel.label);
  }

  function getFeatureOptionEntriesForDisplay(feature: any) {
    if (!feature?.options || !Array.isArray(feature.options)) {
      return [];
    }
    return feature.options
      .map((option: any, index: number) => ({ option, originalIndex: index }))
      .filter((entry: any) => feature.type !== 'VCMAN' || (entry.option.name !== 'category' && entry.option.name !== 'voice_channel'));
  }

  function featureHasConfigEditor(feature: any) {
    return feature?.type === 'VCMAN' || getFeatureOptionsForDisplay(feature).length > 0;
  }

  function getVCManagerRoutes() {
    return readVCManagerRoutes(config);
  }

  function getMutableVCManagerRoutes() {
    if (!config || typeof config !== 'object') {
      return [];
    }
    return normalizeVCManagerRoutes(config);
  }

  function addVCManagerRoute() {
    const routes = getMutableVCManagerRoutes();
    routes.push({ categoryId: '', joinChannelId: '' });
    config = { ...config };
  }

  function removeVCManagerRoute(index: number) {
    const routes = getMutableVCManagerRoutes();
    routes.splice(index, 1);
    config = { ...config };
  }

  function updateVCManagerRouteCategory(index: number, categoryId: string) {
    const routes = getMutableVCManagerRoutes();
    if (!routes[index]) return;
    routes[index].categoryId = categoryId;
    const validVoiceIds = new Set(getVoiceChannelsForCategory(categoryId).map((channel: any) => channel.object_id));
    if (!validVoiceIds.has(routes[index].joinChannelId)) {
      routes[index].joinChannelId = '';
    }
    config = { ...config };
  }

  function updateVCManagerRouteChannel(index: number, joinChannelId: string) {
    const routes = getMutableVCManagerRoutes();
    if (!routes[index]) return;
    routes[index].joinChannelId = joinChannelId;
    config = { ...config };
  }

  function isVCManagerRouteComplete(route: VCManagerRoute | undefined) {
    return !!route?.categoryId && !!route?.joinChannelId;
  }

  function isVCManagerRouteValid(route: VCManagerRoute | undefined) {
    if (!route) return false;
    if (!route.categoryId && !route.joinChannelId) return true;
    if (!isVCManagerRouteComplete(route)) return false;
    return getVoiceChannelsForCategory(route.categoryId).some((channel: any) => channel.object_id === route.joinChannelId);
  }

  function isVCManagerConfigured() {
    const routes = getVCManagerRoutes();
    const completeRoutes = routes.filter((route: VCManagerRoute) => isVCManagerRouteComplete(route));
    return completeRoutes.length > 0 && routes.every((route: VCManagerRoute) => isVCManagerRouteValid(route));
  }

  function isOptionFilled(option: any, featureType: string) {
    if (featureType === 'VCMAN' && (option.name === 'category' || option.name === 'voice_channel')) {
      return isVCManagerConfigured();
    }
    if (option.type === 'BOOLEAN') return true;
    
    const shouldBeMultiSelect = isFeatureOptionMultiSelect(featureType, option);
    const values = getOptionValues(option);
    
    // Handle array values (multi-select)
    if (shouldBeMultiSelect) {
      return values.length > 0 && 
             !values.includes('DEFAULT_VALUE') &&
             !values.includes('') &&
             !values.includes('unknown') &&
             !values.includes('null') &&
             !values.includes('undefined');
    }
    
    // Handle single values
    const value = values[0];
    if (option.type === 'INTEGER') return value !== '' && value !== null && value !== undefined;
    
    const hasInvalidValue = !value || 
                           value === '' || 
                           value === 'DEFAULT_VALUE' || 
                           value === 'unknown' ||
                           value === 'null' ||
                           value === 'undefined';
    
    if (hasInvalidValue) return false;
    
    if (option.type === 'CHANNEL' || option.type === 'ROLE') {
      return value !== `Select ${option.type.toLowerCase()}`;
    }
    if (option.type === 'TEXT' || option.type === 'STRING') {
      return typeof value === 'string' ? value.trim() !== '' : !!value;
    }
    return true;
  }

  function isOptionRequired(feature: any, option: any) {
    if (!feature.enabled) return false;
    
    const optionMeta = getOptionMetadata(feature.type, option.name);
    
    if (optionMeta.isOptional !== undefined) {
      return !optionMeta.isOptional;
    }
    
    return option.required || false;
  }

  // Change detection
  function hasValueChanged(path: string, currentValue: any) {
    const originalValue = getNestedValue(originalConfig, path);
    return JSON.stringify(originalValue) !== JSON.stringify(currentValue);
  }

  function getNestedValue(obj: any, path: string) {
    return path.split('.').reduce((current: any, key: string) => current?.[key], obj);
  }

  // Validation
  function validateConfig() {
    if (!config?.features) return true;
    for (const feature of config.features) {
      if (feature.type === 'VCMAN' && feature.enabled) {
        if (!isVCManagerConfigured()) {
          return false;
        }
      }
      if (feature.enabled && feature.options) {
        for (const option of feature.options) {
          if (feature.type === 'VCMAN' && (option.name === 'category' || option.name === 'voice_channel')) {
            continue;
          }
          if (isOptionRequired(feature, option) && !isOptionFilled(option, feature.type)) {
            return false;
          }
        }
      }
    }
    return true;
  }

  // Create submission config with boolean values converted back to strings
  let submissionConfig = $derived.by(() => {
    if (!config?.features) return config;
    
    const submissionConfig = JSON.parse(JSON.stringify(config));
    sanitizeVCManagerRoutes(submissionConfig);
    submissionConfig.features.forEach((feature: any) => {
      if (feature?.options) {
        feature.options.forEach((option: any) => {
          if (feature.type === 'VCMAN' && (option.name === 'category' || option.name === 'voice_channel')) {
            return;
          }
          if (option.type === 'BOOLEAN' && typeof option.values?.[0] === 'boolean') {
            option.values[0] = option.values[0].toString();
          }
          // Filter out invalid values for multi-select fields
          if (option.allowMultiple && option.values) {
            option.values = option.values.filter((v: any) => 
              v && v !== 'DEFAULT_VALUE' && v !== '' && v !== 'unknown' && v !== 'null' && v !== 'undefined'
            );
          }
        });
      }
    });
    return submissionConfig;
  });

  // Form validation
  let hasChanges = $derived.by(() => {
    if (!config || !originalConfig) return false;
    // Deep comparison - remove internal flags that don't count as changes
    const cleanConfig = JSON.parse(JSON.stringify(config));
    const cleanOriginal = JSON.parse(JSON.stringify(originalConfig));
    // Remove internal conversion flags
    delete cleanConfig._booleanConverted;
    delete cleanOriginal._booleanConverted;
    return JSON.stringify(cleanConfig) !== JSON.stringify(cleanOriginal);
  });
  
  // Track if we've done initial comparison to avoid false positives
  let hasDoneInitialCheck = $state(false);
  
  // Update save status based on changes (but not while saving)
  $effect(() => {
    // Don't check for changes until both config and originalConfig are set and we're done loading
    if (!config || !originalConfig || isLoading) {
      // During loading, keep status null (but don't override 'no-changes' if already set)
      if (saveStatus !== null && saveStatus !== 'saving' && saveStatus !== 'no-changes') {
        saveStatus = null;
      }
      return;
    }
    
    // On first check after loading, ensure status is null if no changes
    if (!hasDoneInitialCheck) {
      hasDoneInitialCheck = true;
      // Wait a tick to ensure all transformations and syncing are complete
      setTimeout(() => {
        // Manually compute hasChanges in setTimeout since we're outside reactive context
        if (!config || !originalConfig) {
          saveStatus = null;
          return;
        }
        const cleanConfig = JSON.parse(JSON.stringify(config));
        const cleanOriginal = JSON.parse(JSON.stringify(originalConfig));
        delete cleanConfig._booleanConverted;
        delete cleanOriginal._booleanConverted;
        const stillHasChanges = JSON.stringify(cleanConfig) !== JSON.stringify(cleanOriginal);

        if (!stillHasChanges) {
          saveStatus = 'no-changes';
        } else {
          saveStatus = 'not-saved';
        }
      }, 50);
      return;
    }
    
    if (isSubmitting || saveStatus === 'saving') return; // Don't change status while saving
    
    // Don't change 'saved' or 'no-changes' statuses - they persist forever
    if (saveStatus === 'saved' || saveStatus === 'no-changes') {
      // Only change if user makes changes
      if (hasChanges) {
        saveStatus = 'not-saved';
      }
      return;
    }
    
    if (hasChanges) {
      if (saveStatus !== 'not-saved' && saveStatus !== 'saving') {
        saveStatus = 'not-saved';
      }
    } else {
      // No changes - if we were not-saved, change to saved (and persist forever)
      if (saveStatus === 'not-saved') {
        saveStatus = 'saved';
      } else if (saveStatus === null && !hasChanges) {
        // On initial load or when no changes, show no-changes status
        saveStatus = 'no-changes';
      }
    }
  });

  let requiredFields = $derived.by(() => {
    return filteredFeatures.flatMap((item: any) => {
      const fields = getFeatureOptionsForDisplay(item.feature)
        .filter((o: any) => isOptionRequired(item.feature, o))
        .map((opt: any) => ({
          ...opt,
          featureName: item.feature.type
        }));

      if (item.feature.type === 'VCMAN' && item.feature.enabled) {
        fields.push({
          name: 'routes',
          type: 'VCMAN_ROUTE',
          featureName: item.feature.type
        });
      }

      return fields;
    });
  });

  let missingRequired = $derived.by(() => {
    return requiredFields.filter((opt: any) => {
      if (opt.type === 'VCMAN_ROUTE') {
        return !isVCManagerConfigured();
      }
      return !isOptionFilled(opt, opt.featureName);
    });
  });

  // Save configuration
  async function saveConfig() {
    if (!validateConfig()) {
      errorMessage = 'Please fill in all required fields for enabled features';
      setTimeout(() => { errorMessage = ''; }, 5000);
      return;
    }

    isSubmitting = true;
    saveStatus = 'saving';
    errorMessage = '';

    try {
      // Get the actual config value
      // submissionConfig is a $derived.by() which returns the value directly in Svelte 5
      let configToSend = submissionConfig;
      
      // Fallback to config if submissionConfig is not available
      if (!configToSend) {
        configToSend = config;
      }
      
      // Validate we have a valid config object - fail if not
      if (!configToSend) {
        errorMessage = 'Configuration data is not loaded. Please refresh the page and try again.';
        saveStatus = null;
        isSubmitting = false;
        return;
      }
      
      // Ensure it's an object (not null, not array, not function)
      if (typeof configToSend !== 'object' || configToSend === null || Array.isArray(configToSend)) {
        errorMessage = `Configuration data is invalid. Expected an object but got: ${Array.isArray(configToSend) ? 'array' : typeof configToSend}. Please refresh the page and try again.`;
        saveStatus = null;
        isSubmitting = false;
        return;
      }
      
      const response = await fetch('/api/guild-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serverId: data.serverId,
          config: configToSend
        })
      });

      if (!response.ok) {
        let errorText = 'Failed to update configuration';
        try {
          const errorData = await response.json();
          errorText = extractConfigSaveError(errorData, errorText);
        } catch {
          try {
            errorText = (await response.text()) || errorText;
          } catch {
            // Keep default error message
          }
        }

        if (missingRequired.length > 0) {
          errorText += `\n\nMissing required fields:\n${missingRequired.map(opt =>
            opt.type === 'VCMAN_ROUTE'
              ? `- ${opt.featureName}: configure at least one valid join-to-create route`
              : `- ${opt.featureName}: ${opt.name} (${opt.type})`
          ).join('\n')}`;
        }

        errorMessage = errorText;
        saveStatus = 'not-saved';
      } else {
        // Mirror the backend's persisted vcManagerRoutes shape locally after save.
        const savedConfig = JSON.parse(JSON.stringify(config));
        sanitizeVCManagerRoutes(savedConfig);
        config = savedConfig;
        originalConfig = JSON.parse(JSON.stringify(savedConfig));
        
        // Update cached server config in serverStore immediately
        serverStore.updateData({
          config: JSON.parse(JSON.stringify(configToSend))
        });
        
        // Show saved status immediately and persist forever
        saveStatus = 'saved';
      }
    } catch (error) {
      errorMessage = error instanceof Error && error.message
        ? error.message
        : 'Network error. Please try again.';
      saveStatus = 'not-saved';
    } finally {
      isSubmitting = false;
    }
  }

  function extractConfigSaveError(errorData: unknown, fallback: string): string {
    if (typeof errorData === 'string' && errorData.trim()) return errorData.trim();
    if (!errorData || typeof errorData !== 'object') return fallback;
    const body = errorData as Record<string, unknown>;
    const error = body.error;
    if (typeof error === 'string' && error.trim()) return error.trim();
    if (error && typeof error === 'object') {
      const nested = error as Record<string, unknown>;
      if (typeof nested.message === 'string' && nested.message.trim()) return nested.message.trim();
      if (typeof nested.error === 'string' && nested.error.trim()) return nested.error.trim();
    }
    if (typeof body.message === 'string' && body.message.trim()) return body.message.trim();
    return fallback;
  }

  function handleRolePermissionsApply(nextConfig: any) {
    if (!nextConfig || typeof nextConfig !== 'object') {
      return;
    }

    normalizeEditableConfig(nextConfig);
    config = nextConfig;
  }
</script>

{#if isLoading}
  <Page>
    <PageState variant="loading" skeleton="form" />
  </Page>
{:else}
  <Page>
    <PageToolbar>
      <div class="relative w-64">
        <Search class="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="text"
          placeholder="Search features..."
          bind:value={searchQuery}
          class="h-8 pl-8"
        />
      </div>
      <select
        bind:value={selectedTag}
        aria-label="Category"
        class="flex h-8 w-44 rounded-md border border-input bg-background px-2 py-1 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <option value="">All Categories</option>
        {#each allTags as tag}
          <option value={tag}>{tag}</option>
        {/each}
      </select>
      <Button
        variant={showEnabledOnly ? 'default' : 'outline'}
        size="sm"
        class="h-8"
        onclick={() => showEnabledOnly = !showEnabledOnly}
      >
        Enabled
      </Button>
      <Button
        variant="outline"
        size="sm"
        class="h-8"
        onclick={() => {
          searchQuery = '';
          showEnabledOnly = false;
          selectedTag = '';
        }}
      >
        Clear
      </Button>
      <span class="text-sm text-muted-foreground tabular-nums">
        {filteredFeatures.length} / {config?.features?.length || 0} features
      </span>
      {#if missingRequired.length > 0}
        <Badge variant="danger">
          {missingRequired.length} required {missingRequired.length === 1 ? 'field' : 'fields'} missing
        </Badge>
      {/if}
      {#snippet actions()}
        {#if saveStatus && saveStatus !== null}
          <div class="flex items-center gap-2 text-sm text-muted-foreground">
            {#if saveStatus === 'saving'}
              <Loader2 class="h-4 w-4 animate-spin" />
              <span>Saving...</span>
            {:else if saveStatus === 'saved'}
              <CheckCircle2 class="h-4 w-4 text-success" />
              <span>Saved</span>
            {:else if saveStatus === 'no-changes'}
              <CheckCircle2 class="h-4 w-4 text-success" />
              <span>No changes made</span>
            {:else if saveStatus === 'not-saved'}
              <AlertCircle class="h-4 w-4 text-warning" />
              <span>Unsaved changes</span>
            {/if}
          </div>
        {/if}
        <Button variant="outline" size="sm" onclick={() => (showServerProfile = true)}>
          <span class="flex items-center gap-2">
            <Palette class="h-4 w-4" />
            Server profile
          </span>
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!config || loadingFullServer}
          onclick={() => {
            showRolePermissionsModal = true;
          }}
        >
          <span class="flex items-center gap-2">
            <Shield class="h-4 w-4" />
            Role Permissions
          </span>
        </Button>
        <Button
          size="sm"
          onclick={saveConfig}
          disabled={isSubmitting || !hasChanges || missingRequired.length > 0}
          class="min-w-[100px]"
        >
          <span class="flex items-center gap-2">
            <Save class="h-4 w-4" />
            Save
          </span>
        </Button>
        <Button variant="outline" size="sm" href={`/${data.basePath}/dash`}>
          Cancel
        </Button>
      {/snippet}
    </PageToolbar>

    <PageBody width="full" flush class="config-edit-page">
      <div class="space-y-3 px-4 pt-4 empty:hidden md:px-6">
        {#if errorMessage}
          <Callout variant="danger">
            <pre class="whitespace-pre-wrap font-sans text-sm">{errorMessage}</pre>
          </Callout>
        {/if}

        {#if missingRequired.length > 0}
          <Callout variant="danger">
            <p class="mb-2 text-sm font-semibold">Needs Attention</p>
            <div class="space-y-1">
              {#each missingRequired as option}
                <div class="text-xs">
                  <span class="font-semibold text-danger">{option.featureName}</span>
                  <span class="text-muted-foreground">
                    :
                    {option.type === 'VCMAN_ROUTE'
                      ? ' configure at least one valid join-to-create route'
                      : ` ${option.name} (${option.type})`}
                  </span>
                </div>
              {/each}
            </div>
          </Callout>
        {/if}

      </div>

      <!-- Features list (directly under the search/filter toolbar) -->
      <div>
        {#if !config || !config.features || !Array.isArray(config.features) || config.features.length === 0}
          <PageState variant="empty" title="No features available" message="No features available in configuration." />
        {:else if filteredFeatures.length === 0}
          <PageState
            variant="empty"
            title="No matching features"
            message="Showing {filteredFeatures.length} of {config.features.length} features.{searchQuery ? ` Search: &quot;${searchQuery}&quot;.` : ''}{showEnabledOnly ? ' Filter: Enabled only.' : ''}{selectedTag ? ` Tag: &quot;${selectedTag}&quot;.` : ''}"
          >
            <Button variant="outline" size="sm" onclick={() => {
              searchQuery = '';
              showEnabledOnly = false;
              selectedTag = '';
            }}>
              Clear All Filters
            </Button>
          </PageState>
        {:else}
          <div class="[&>div]:overflow-visible">
          <Table>
            <TableHeader class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
              <TableRow>
                <TableHead class="w-14">Enable</TableHead>
                <TableHead>Feature</TableHead>
                <TableHead class="w-40 hidden sm:table-cell">Tags</TableHead>
                <TableHead class="w-10 px-2"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
            {#each filteredFeatures as item}
              {@const featureMeta = getFeatureMetadata(item.feature.type)}
              {@const visibleOptionEntries = getFeatureOptionEntriesForDisplay(item.feature)}
              {@const visibleOptions = visibleOptionEntries.map((entry: any) => entry.option)}
              {@const hasOptions = featureHasConfigEditor(item.feature)}
              <TableRow
                class="{hasValueChanged(`features.${item.idx}.enabled`, item.feature.enabled) || (item.feature.type === 'VCMAN' && hasValueChanged('vcManagerRoutes', config.vcManagerRoutes)) ? 'border-l-4 border-l-success' : ''} {hasOptions ? 'cursor-pointer' : ''}"
                role={hasOptions ? 'button' : undefined}
                tabindex={hasOptions ? 0 : undefined}
                onclick={(e) => {
                  if (hasOptions && !(e.target instanceof HTMLElement && (e.target.closest('button') || e.target.closest('[role="switch"]') || e.target.closest('input') || e.target.closest('select')))) {
                    if (expandedFeatures.includes(item.idx)) {
                      expandedFeatures = expandedFeatures.filter(i => i !== item.idx);
                    } else {
                      expandedFeatures = [...expandedFeatures, item.idx];
                    }
                  }
                }}
                onkeydown={(e) => {
                  if (hasOptions && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    if (expandedFeatures.includes(item.idx)) {
                      expandedFeatures = expandedFeatures.filter(i => i !== item.idx);
                    } else {
                      expandedFeatures = [...expandedFeatures, item.idx];
                    }
                  }
                }}
              >
                <TableCell class="align-middle" onclick={(e) => e.stopPropagation()}>
                  <Switch
                    checked={item.feature.enabled}
                    onCheckedChange={(checked) => {
                      item.feature.enabled = checked;
                      config = { ...config };
                    }}
                    disabled={featureMeta.status === 'DISABLED' && !item.feature.enabled}
                  />
                </TableCell>
                <TableCell class="align-middle">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-medium">{featureMeta.name}</span>
                    {#if featureMeta.status === 'DISABLED'}
                      <Badge variant="danger" class="text-xs">Disabled</Badge>
                    {:else if featureMeta.status === 'DEPRECATED'}
                      <Badge variant="warning" class="text-xs">Deprecated</Badge>
                    {/if}
                  </div>
                  {#if featureMeta.description}
                    <div class="text-sm text-muted-foreground line-clamp-2 mt-0.5">{featureMeta.description}</div>
                  {/if}
                  {#if featureMeta.statusMessage}
                    <div class="text-xs text-muted-foreground mt-1 text-warning">{featureMeta.statusMessage}</div>
                  {/if}
                </TableCell>
                <TableCell class="align-middle hidden sm:table-cell">
                  {#if featureMeta.tags?.length}
                    <div class="flex flex-wrap gap-1">
                      {#each featureMeta.tags as tag}
                        <Badge variant="outline" class="text-xs">{tag}</Badge>
                      {/each}
                    </div>
                  {:else}
                    <span class="text-muted-foreground text-xs">—</span>
                  {/if}
                </TableCell>
                <TableCell class="align-middle px-2">
                  {#if hasOptions}
                    <ChevronRight
                      class="h-4 w-4 text-muted-foreground transition-transform {expandedFeatures.includes(item.idx) ? 'rotate-90' : ''}"
                    />
                  {/if}
                </TableCell>
              </TableRow>
              {#if expandedFeatures.includes(item.idx) && hasOptions}
                <TableRow class="hover:bg-transparent">
                  <TableCell colspan={4} class="p-0 align-top bg-muted/20">
                    <div class="p-4">
                      {#if item.feature.type === 'VCMAN'}
                        {@const vcManagerRoutes = getVCManagerRoutes()}
                        <div class="mb-4 rounded-lg border border-border bg-background p-4 space-y-4">
                          <div class="flex items-start justify-between gap-4">
                            <div>
                              <div class="font-medium text-sm">Join-to-Create Routes</div>
                              <div class="text-xs text-muted-foreground mt-1">
                                Pick a category first, then choose one of the voice channels inside that category as the join-to-create channel.
                              </div>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              onclick={(e) => {
                                e.stopPropagation();
                                addVCManagerRoute();
                              }}
                              disabled={!item.feature.enabled}
                            >
                              <Plus class="h-4 w-4 mr-1" />
                              Add Route
                            </Button>
                          </div>

                          {#if vcManagerRoutes.length === 0}
                            <div class="rounded-md border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                              No routes configured yet. Add at least one route to use VC Manager.
                            </div>
                          {:else}
                            <div class="space-y-3">
                              {#each vcManagerRoutes as route, routeIndex}
                                {@const routeVoiceChannels = getVoiceChannelsForCategory(route.categoryId)}
                                {@const routeInvalid = !isVCManagerRouteValid(route)}
                                <div class="grid gap-3 rounded-md border p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] {routeInvalid ? 'border-destructive bg-destructive/5' : 'border-border bg-background'}">
                                  <div class="space-y-2">
                                    <Label class="text-xs font-medium">Category</Label>
                                    <DiscordEntityPicker
                                      kind="category"
                                      options={getPickerOptionsForType('CHANNEL', 'CATEGORY')}
                                      value={route.categoryId}
                                      disabled={!item.feature.enabled}
                                      onchange={(value) => {
                                        updateVCManagerRouteCategory(routeIndex, value);
                                      }}
                                      placeholder="Select category"
                                      emptyLabel="No categories available"
                                      searchPlaceholder="Search categories..."
                                    />
                                  </div>

                                  <div class="space-y-2">
                                    <Label class="text-xs font-medium">Join-to-create voice channel</Label>
                                    <DiscordEntityPicker
                                      kind="channel"
                                      options={routeVoiceChannels.map((channel: any) => ({ id: String(channel.object_id ?? channel.id ?? ''), label: String(channel.object_name ?? channel.name ?? ''), subtitle: `#${String(channel.object_name ?? channel.name ?? '')}`, kind: 'channel' as const }))}
                                      value={route.joinChannelId}
                                      disabled={!item.feature.enabled || !route.categoryId}
                                      onchange={(value) => {
                                        updateVCManagerRouteChannel(routeIndex, value);
                                      }}
                                      placeholder={route.categoryId ? 'Select voice channel' : 'Select a category first'}
                                      emptyLabel={route.categoryId ? 'No voice channels available' : 'Select a category first'}
                                      searchPlaceholder="Search voice channels..."
                                    />
                                  </div>

                                  <div class="flex items-end">
                                    <Button
                                      variant="destructive"
                                      size="sm"
                                      onclick={(e) => {
                                        e.stopPropagation();
                                        removeVCManagerRoute(routeIndex);
                                      }}
                                      disabled={!item.feature.enabled}
                                    >
                                      <Trash2 class="h-4 w-4" />
                                    </Button>
                                  </div>

                                  {#if routeInvalid}
                                    <div class="md:col-span-3 text-xs text-destructive">
                                      Complete both fields, and make sure the selected voice channel belongs to the selected category.
                                    </div>
                                  {/if}
                                </div>
                              {/each}
                            </div>
                          {/if}
                        </div>
                      {/if}

                      {#if visibleOptions.length > 0}
                      <Table class="options-table">
                        <TableHeader>
                          <TableRow>
                            <TableHead class="options-table-option-col">Option</TableHead>
                            <TableHead class="options-table-type-col hidden sm:table-cell">Type</TableHead>
                            <TableHead class="options-table-value-col">Value</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                        {#each visibleOptionEntries as entry, optionIndex}
                          {@const option = entry.option}
                          {@const optionMeta = getOptionMetadata(item.feature.type, option.name)}
                          {@const useEntityMultiSelect = isFeatureOptionMultiSelect(item.feature.type, option)}
                          <TableRow class={ (isOptionRequired(item.feature, option) && !isOptionFilled(option, item.feature.type)) ? 'border-l-4 border-l-destructive' : hasValueChanged(`features.${item.idx}.options.${entry.originalIndex}.values`, option.values) ? 'border-l-4 border-l-success' : '' }>
                            <TableCell class="align-top py-3">
                              <div class="font-medium text-sm">{option.name}</div>
                              {#if optionMeta.description && optionMeta.description !== option.name}
                                <div class="text-xs text-muted-foreground mt-0.5 line-clamp-2">{optionMeta.description}</div>
                              {/if}
                              <div class="flex flex-wrap gap-1 mt-1.5 sm:hidden">
                                <Badge variant="outline" class="text-xs">{option.type}</Badge>
                                {#if option.type === 'CHANNEL' && option.channelType}
                                  <Badge variant="outline" class="text-xs">{option.channelType}</Badge>
                                {/if}
                                {#if useEntityMultiSelect}
                                  <Badge variant="outline" class="text-xs bg-blue-500/10 text-blue-600 dark:text-blue-400">MULTI</Badge>
                                {/if}
                              </div>
                              {#if isOptionRequired(item.feature, option)}
                                <Badge variant="destructive" class="text-xs mt-1.5">Required</Badge>
                              {/if}
                            </TableCell>
                            <TableCell class="align-top py-3 hidden sm:table-cell options-table-type-cell">
                              <div class="flex flex-wrap gap-1">
                                <Badge variant="outline" class="text-xs">{option.type}</Badge>
                                {#if option.type === 'CHANNEL' && option.channelType}
                                  <Badge variant="outline" class="text-xs">{option.channelType}</Badge>
                                {/if}
                                {#if useEntityMultiSelect}
                                  <Badge variant="outline" class="text-xs bg-blue-500/10 text-blue-600 dark:text-blue-400">MULTI</Badge>
                                {/if}
                                {#if (optionMeta.isOptional !== undefined ? optionMeta.isOptional : !option.required) && option.type !== 'BOOLEAN'}
                                  <Badge variant="warning" class="text-xs">OPTIONAL</Badge>
                                {/if}
                              </div>
                            </TableCell>
                            <TableCell class="align-top py-3 min-w-0 options-table-value-cell">
                              {#if option.type === 'BOOLEAN'}
                                <div class="flex items-center gap-2">
                                  <Switch
                                    checked={option.values[0]}
                                    onCheckedChange={(checked) => {
                                      option.values[0] = checked;
                                      config = { ...config };
                                    }}
                                    disabled={!item.feature.enabled}
                                  />
                                  <Label>{option.values[0] ? 'Enabled' : 'Disabled'}</Label>
                                </div>
                              {:else if option.type === 'INTEGER'}
                                {@const intValue = (option.values && Array.isArray(option.values) && option.values[0] !== undefined) ? option.values[0] : ''}
                                <div class="space-y-2">
                                  {#if optionMeta.min !== undefined || optionMeta.max !== undefined}
                                    <p class="text-xs text-muted-foreground">
                                      {optionMeta.min !== undefined ? `min: ${optionMeta.min}` : ''}
                                      {optionMeta.min !== undefined && optionMeta.max !== undefined ? ' • ' : ''}
                                      {optionMeta.max !== undefined ? `max: ${optionMeta.max}` : ''}
                                    </p>
                                  {/if}
                                  <Input
                                    type="number"
                                    value={intValue}
                                    oninput={(e) => {
                                      const target = e.target as HTMLInputElement;
                                      if (!option.values) option.values = [];
                                      option.values[0] = target.value;
                                      config = { ...config };
                                    }}
                                    min={optionMeta.min}
                                    max={optionMeta.max}
                                    disabled={!item.feature.enabled}
                                    class={(isOptionRequired(item.feature, option) && !isOptionFilled(option, item.feature.type)) 
                                      ? 'border-destructive' 
                                      : hasValueChanged(`features.${item.idx}.options.${entry.originalIndex}.values`, option.values)
                                        ? 'border-success'
                                        : ''}
                                  />
                                </div>
                              {:else if option.type === 'CHANNEL'}
                                {#if useEntityMultiSelect}

                                  <MultiSelectField
                                    options={getOptionsForType('CHANNEL', option.channelType, option.name)}
                                    bind:selectedValues={option.values}
                                    disabled={!item.feature.enabled}
                                    placeholder="Select {option.name === 'embedding_channels' || option.name === 'rag_channels' ? 'text or forum channels' : option.channelType === 'TEXT' ? 'text channels' : option.channelType === 'VOICE' ? 'voice channels' : option.channelType === 'CATEGORY' ? 'categories' : 'channels'}..."
                                    type="channel"
                                    class={(isOptionRequired(item.feature, option) && !isOptionFilled(option, item.feature.type)) ? 'required' : ''}
                                  />
                                {:else}
                                  {@const currentChannelValue = (option.values && Array.isArray(option.values) ? option.values[0] : option.values) || ''}
                                  <DiscordEntityPicker
                                    kind={option.channelType === 'CATEGORY' ? 'category' : 'channel'}
                                    options={getPickerOptionsForType('CHANNEL', option.channelType, option.name)}
                                    value={currentChannelValue}
                                    disabled={!item.feature.enabled}
                                    onchange={(value) => {
                                      if (value) {
                                        option.values = [value];
                                        config = { ...config };
                                      } else {
                                        option.values = [];
                                        config = { ...config };
                                      }
                                    }}
                                    placeholder={`Select ${option.name === 'embedding_channels' || option.name === 'rag_channels' ? 'text or forum channel' : option.channelType === 'TEXT' ? 'text channel' : option.channelType === 'VOICE' ? 'voice channel' : option.channelType === 'CATEGORY' ? 'category' : 'channel'}`}
                                    emptyLabel="No channels available"
                                    searchPlaceholder="Search channels..."
                                    class={(isOptionRequired(item.feature, option) && !isOptionFilled(option, item.feature.type)) ? 'border-destructive' : ''}
                                  />
                                {/if}
                              {:else if option.type === 'ROLE'}
                                {#if useEntityMultiSelect}

                                  <MultiSelectField
                                    options={getOptionsForType('ROLE')}
                                    bind:selectedValues={option.values}
                                    disabled={!item.feature.enabled}
                                    placeholder="Select roles..."
                                    type="role"
                                    class={(isOptionRequired(item.feature, option) && !isOptionFilled(option, item.feature.type)) ? 'required' : ''}
                                  />
                                {:else}
                                  {@const currentRoleValue = (option.values && Array.isArray(option.values) ? option.values[0] : option.values) || ''}
                                  <DiscordEntityPicker
                                    kind="role"
                                    options={getPickerOptionsForType('ROLE')}
                                    value={currentRoleValue}
                                    disabled={!item.feature.enabled}
                                    onchange={(value) => {
                                      if (value) {
                                        option.values = [value];
                                        config = { ...config };
                                      } else {
                                        option.values = [];
                                        config = { ...config };
                                      }
                                    }}
                                    placeholder="Select role"
                                    emptyLabel="No roles available"
                                    searchPlaceholder="Search roles..."
                                    class={(isOptionRequired(item.feature, option) && !isOptionFilled(option, item.feature.type)) ? 'border-destructive' : ''}
                                  />
                                {/if}
                              {:else if option.type === 'STRING'}
                                {#if useEntityMultiSelect}

                                  <div class="space-y-2">
                                    {#each option.values as value, valueIndex}
                                      <div class="flex gap-2">
                                        <Input
                                          type="text"
                                          value={value}
                                          oninput={(e) => {
                                            const target = e.target as HTMLInputElement;
                                            option.values[valueIndex] = target.value;
                                            config = { ...config };
                                          }}
                                          placeholder="Enter string value"
                                          disabled={!item.feature.enabled}
                                          class="flex-1"
                                        />
                                        <Button
                                          variant="destructive"
                                          size="sm"
                                          onclick={() => {
                                            option.values.splice(valueIndex, 1);
                                            config = { ...config };
                                          }}
                                          disabled={!item.feature.enabled}
                                        >
                                          <X class="h-4 w-4" />
                                        </Button>
                                      </div>
                                    {/each}
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onclick={() => {
                                        if (!option.values) option.values = [];
                                        option.values.push('');
                                        config = { ...config };
                                      }}
                                      disabled={!item.feature.enabled}
                                      class="w-full"
                                    >
                                      Add String
                                    </Button>
                                  </div>
                                {:else}
                                  {@const stringValue = (option.values && Array.isArray(option.values) && option.values[0] !== undefined) ? option.values[0] : ''}
                                  <Input
                                    type="text"
                                    value={stringValue}
                                    oninput={(e) => {
                                      const target = e.target as HTMLInputElement;
                                      if (!option.values) option.values = [];
                                      option.values[0] = target.value;
                                      config = { ...config };
                                    }}
                                    placeholder="Enter string value"
                                    disabled={!item.feature.enabled}
                                    class={(isOptionRequired(item.feature, option) && !isOptionFilled(option, item.feature.type)) 
                                      ? 'border-destructive' 
                                      : hasValueChanged(`features.${item.idx}.options.${entry.originalIndex}.values`, option.values)
                                        ? 'border-success'
                                        : ''}
                                  />
                                {/if}
                              {:else}
                                {@const textValue = (option.values && Array.isArray(option.values) && option.values[0] !== undefined) ? option.values[0] : ''}
                                <Input
                                  type="text"
                                  value={textValue}
                                  oninput={(e) => {
                                    const target = e.target as HTMLInputElement;
                                    if (!option.values) option.values = [];
                                    option.values[0] = target.value;
                                    config = { ...config };
                                  }}
                                  placeholder="Enter value"
                                  disabled={!item.feature.enabled}
                                  class={(isOptionRequired(item.feature, option) && !isOptionFilled(option, item.feature.type)) 
                                    ? 'border-destructive' 
                                    : hasValueChanged(`features.${item.idx}.options.${entry.originalIndex}.values`, option.values)
                                      ? 'border-success'
                                      : ''}
                                />
                              {/if}
                            </TableCell>
                          </TableRow>
                        {/each}
                        </TableBody>
                      </Table>
                      {/if}
                    </div>
                  </TableCell>
                </TableRow>
              {/if}
            {/each}
            </TableBody>
          </Table>
          </div>
        {/if}
      </div>
    </PageBody>

    <Dialog.Root bind:open={showServerProfile}>
      <Dialog.Content class="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <Dialog.Header>
          <Dialog.Title>Server profile</Dialog.Title>
        </Dialog.Header>
        <div class="space-y-6">
          <ServerBrandingSection
            serverId={data.serverId}
            initialBranding={data.branding}
          />

          <div id="bot-notifications" class="scroll-mt-24 space-y-3 border-t border-border pt-6">
            <h3 class="font-serif text-base font-semibold">Bot notification channel</h3>
            {#if form?.botNotifMessage}
              <p
                class="text-xs {form?.botNotifSuccess
                  ? 'text-success'
                  : 'text-danger'}">
                {form.botNotifMessage}
              </p>
            {/if}
            <form method="POST" action="?/saveBotNotifications" use:enhance>
              <input type="hidden" name="botNotificationsChannelId" bind:value={botNotificationsChannelId} />
              <div class="space-y-2">
                <Label for="bot-notif-ch" class="text-sm">Text channel</Label>
                <DiscordEntityPicker
                  id="bot-notif-ch"
                  options={getPickerOptionsForType('CHANNEL', 'TEXT')}
                  bind:value={botNotificationsChannelId}
                  placeholder="Use server default"
                  emptyLabel="No text channels — open this page after the server list loads"
                  searchPlaceholder="Search channels…"
                  clearable={true}
                />
              </div>
              <Button type="submit" class="mt-4" variant="secondary" size="sm">Save notification channel</Button>
            </form>
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Root>

    <RolePermissionsModal
      bind:open={showRolePermissionsModal}
      config={config}
      metadata={metadata}
      roles={getRoles()}
      loadingRoles={loadingFullServer}
      disabled={isSubmitting}
      onApply={handleRolePermissionsApply}
    />
  </Page>
{/if}

<style>
  /* Must use :global so styles apply to <table> and <th>/<td> rendered by Table/TableHead/TableCell components */
  :global(.options-table) {
    table-layout: fixed;
    width: 100%;
  }
  :global(.options-table th),
  :global(.options-table td) {
    min-width: 0;
  }
  :global(.options-table .options-table-option-col) {
    width: 40%;
  }
  :global(.options-table .options-table-type-col),
  :global(.options-table .options-table-type-cell) {
    width: 15%;
  }
  :global(.options-table .options-table-value-col),
  :global(.options-table .options-table-value-cell) {
    width: 45%;
  }
  /* Force value cell content (multi-select, picker, input) to fill the column */
  :global(.options-table .options-table-value-cell) > :global(*) {
    width: 100%;
    min-width: 0;
    max-width: 100%;
  }
</style>