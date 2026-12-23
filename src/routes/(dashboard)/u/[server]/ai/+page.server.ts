import type { PageServerLoad, Actions } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';
import { AI_DISABLED_MESSAGE, areAiFeaturesEnabled } from '$lib/server/aiKillSwitch';

export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    throw new Error('Unauthorized');
  }

  const guildId = params.server;
  const userId = session.user.id;
  const aiGloballyDisabled = !areAiFeaturesEnabled();

  // Get server, permissions, and owner info from parent layout
  const { server, permissions } = await parent();

  // Enforce AI permission
  enforcePermission(permissions, 'ai', guildId);

  try {
    // Fetch AI-specific configuration in parallel
    const [stateRes, openRouterModelsRes] = await Promise.all([
      apiFetch(
        fetch,
        `/guilds/ai/state?guild=${guildId}`,
        session,
        {},
        cookies
      ),
      // Fetch OpenRouter models (global)
      apiFetch(
        fetch,
        `/openrouter/models`,
        session,
        {},
        cookies
      ),
    ]);

    let aiConfig, openRouterModels, models, imageModels, prompts, aiScenarios;

    try {
      const stateText = await stateRes.text();
      const stateResponse = JSON.parse(stateText);
      const stateData = stateResponse.data || stateResponse || {};
      aiConfig = stateData.aiConfig || null;
      models = stateData.models || [];
      imageModels = stateData.imageModels || [];
      prompts = stateData.prompts || {};
      aiScenarios = Array.isArray(stateData.aiScenarios) ? stateData.aiScenarios : [];
    } catch (e) {
      console.error('Failed to parse AI state response:', e);
      aiConfig = null;
      models = [];
      imageModels = [];
      prompts = {};
      aiScenarios = [];
    }

    try {
      const openRouterModelsText = await openRouterModelsRes.text();
      const openRouterModelsResponse = JSON.parse(openRouterModelsText);
      openRouterModels = openRouterModelsResponse.data?.models || openRouterModelsResponse.data || [];

      // If no models returned, use fallback test models
      if (!openRouterModels || openRouterModels.length === 0) {
        openRouterModels = [
          { id: 'openai/gpt-3.5-turbo', name: 'GPT-3.5 Turbo', multiplier: 1.0 },
          { id: 'openai/gpt-4', name: 'GPT-4', multiplier: 90.0 },
          { id: 'anthropic/claude-3-haiku', name: 'Claude 3 Haiku', multiplier: 6.0 }
        ];
      }
    } catch (e) {
      console.error('Failed to parse OpenRouter Models response:', e);
      // Provide fallback test models on error
      openRouterModels = [
        { id: 'openai/gpt-3.5-turbo', name: 'GPT-3.5 Turbo', multiplier: 1.0 },
        { id: 'openai/gpt-4', name: 'GPT-4', multiplier: 90.0 },
        { id: 'anthropic/claude-3-haiku', name: 'Claude 3 Haiku', multiplier: 6.0 }
      ];
    }

    return {
      guildId,
      server,
      aiConfig,
      openRouterModels,
      models,
      imageModels,
      prompts,
      aiScenarios,
      permissions,
      globalAiDisabled: aiGloballyDisabled,
      disabledReason: aiGloballyDisabled ? AI_DISABLED_MESSAGE : '',
      basePath: 'u'
    };
  } catch (e) {
    return {
      guildId,
      server,
      aiConfig: null,
      openRouterModels: [],
      models: [],
      imageModels: [],
      prompts: {},
      aiScenarios: [],
      error: e instanceof Error ? e.message : 'Failed to load AI configuration',
      globalAiDisabled: aiGloballyDisabled,
      disabledReason: aiGloballyDisabled ? AI_DISABLED_MESSAGE : '',
      basePath: 'u'
    };
  }
};

export const actions: Actions = {
  updatePrompts: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    const formData = await request.formData();
    const chatPrompt = formData.get('chatPrompt') as string;
    const codePrompt = formData.get('codePrompt') as string;
    const answerPrompt = formData.get('answerPrompt') as string;

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/ai/prompts?guild=${params.server}`,
        session,
        {
          method: 'PUT',
          body: JSON.stringify({
            chat: chatPrompt,
            code: codePrompt,
            answer: answerPrompt
          })
        },
        cookies
      );

      await ApiResponseHandler.handleResponse(response);
      return { success: true, message: 'Prompts updated successfully' };
    } catch (e) {
      return { 
        success: false, 
        error: e instanceof Error ? e.message : 'Failed to update prompts' 
      };
    }
  },

  addModel: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    const formData = await request.formData();
    const openRouterId = formData.get('openRouterId') as string;

    if (!openRouterId) {
      return { success: false, error: 'OpenRouter ID is required' };
    }

    const modelData = {
      openRouterId: openRouterId,
      enabled: true, // Always enable when adding
      maxTokens: parseInt(formData.get('maxTokens') as string) || 4096
    };

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/ai/models?guild=${params.server}`,
        session,
        {
          method: 'POST',
          body: JSON.stringify(modelData)
        },
        cookies
      );

      await ApiResponseHandler.handleResponse(response);
      return { success: true, message: 'Model added successfully' };
    } catch (e) {
      return { 
        success: false, 
        error: e instanceof Error ? e.message : 'Failed to add model' 
      };
    }
  },

  addImageModel: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    const formData = await request.formData();
    const modelData = {
      id: formData.get('modelId') as string,
      displayName: formData.get('displayName') as string,
      openRouterId: formData.get('openRouterId') as string,
      enabled: formData.get('enabled') === 'true',
      defaultSize: formData.get('defaultSize') as string,
      parameters: {}
    };

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/ai/image-models?guild=${params.server}`,
        session,
        {
          method: 'POST',
          body: JSON.stringify(modelData)
        },
        cookies
      );

      await ApiResponseHandler.handleResponse(response);
      return { success: true, message: 'Image model added successfully' };
    } catch (e) {
      return { 
        success: false, 
        error: e instanceof Error ? e.message : 'Failed to add image model' 
      };
    }
  },

  updateModel: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    const formData = await request.formData();
    const modelData = {
      id: formData.get('modelId') as string,
      displayName: formData.get('displayName') as string,
      openRouterId: formData.get('openRouterId') as string,
      enabled: formData.get('enabled') === 'true',
      maxTokens: parseInt(formData.get('maxTokens') as string) || 4096,
      parameters: {}
    };

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/ai/models/${modelData.id}?guild=${params.server}`,
        session,
        {
          method: 'PUT',
          body: JSON.stringify(modelData)
        },
        cookies
      );

      await ApiResponseHandler.handleResponse(response);
      return { success: true, message: 'Model updated successfully' };
    } catch (e) {
      return { 
        success: false, 
        error: e instanceof Error ? e.message : 'Failed to update model' 
      };
    }
  },

  updateImageModel: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    const formData = await request.formData();
    const modelData = {
      id: formData.get('modelId') as string,
      displayName: formData.get('displayName') as string,
      openRouterId: formData.get('openRouterId') as string,
      enabled: formData.get('enabled') === 'true',
      defaultSize: formData.get('defaultSize') as string,
      parameters: {}
    };

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/ai/image-models/${modelData.id}?guild=${params.server}`,
        session,
        {
          method: 'PUT',
          body: JSON.stringify(modelData)
        },
        cookies
      );

      await ApiResponseHandler.handleResponse(response);
      return { success: true, message: 'Image model updated successfully' };
    } catch (e) {
      return { 
        success: false, 
        error: e instanceof Error ? e.message : 'Failed to update image model' 
      };
    }
  },

  deleteModel: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    const formData = await request.formData();
    const modelId = formData.get('modelId') as string;

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/ai/models/${modelId}?guild=${params.server}`,
        session,
        { method: 'DELETE' },
        cookies
      );

      await ApiResponseHandler.handleResponse(response);
      return { success: true, message: 'Model deleted successfully' };
    } catch (e) {
      return { 
        success: false, 
        error: e instanceof Error ? e.message : 'Failed to delete model' 
      };
    }
  },

  deleteImageModel: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    const formData = await request.formData();
    const modelId = formData.get('modelId') as string;

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/ai/image-models/${modelId}?guild=${params.server}`,
        session,
        { method: 'DELETE' },
        cookies
      );

      await ApiResponseHandler.handleResponse(response);
      return { success: true, message: 'Image model deleted successfully' };
    } catch (e) {
      return { 
        success: false, 
        error: e instanceof Error ? e.message : 'Failed to delete image model' 
      };
    }
  },

  addPrompt: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    const formData = await request.formData();
    const promptKey = formData.get('promptKey') as string;
    const promptValue = formData.get('promptValue') as string;

    try {
      const existingPromptsResponse = await apiFetch(
        fetch,
        `/guilds/ai/prompts?guild=${params.server}`,
        session,
        {},
        cookies
      );

      let existingPrompts = {};
      if (existingPromptsResponse.ok) {
        const existingData = await ApiResponseHandler.handleResponse(existingPromptsResponse);
        existingPrompts = existingData.data || existingData || {};
      }

      const updatedPrompts = {
        ...existingPrompts,
        [promptKey]: promptValue
      };

      const response = await apiFetch(
        fetch,
        `/guilds/ai/prompts?guild=${params.server}`,
        session,
        {
          method: 'PUT',
          body: JSON.stringify(updatedPrompts)
        },
        cookies
      );

      await ApiResponseHandler.handleResponse(response);
      return { success: true, message: 'System message added successfully' };
    } catch (e) {
      return { 
        success: false, 
        error: 'Failed to add system message' 
      };
    }
  },

  updatePrompt: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    const formData = await request.formData();
    const promptKey = formData.get('promptKey') as string;
    const promptValue = formData.get('promptValue') as string;

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/ai/prompts?guild=${params.server}`,
        session,
        {
          method: 'PUT',
          body: JSON.stringify({ [promptKey]: promptValue })
        },
        cookies
      );

      await ApiResponseHandler.handleResponse(response);
      return { success: true, message: 'System message updated successfully' };
    } catch (e) {
      return { 
        success: false, 
        error: e instanceof Error ? e.message : 'Failed to update system message' 
      };
    }
  },

  deletePrompt: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    const formData = await request.formData();
    const promptKey = formData.get('promptKey') as string;

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/ai/prompts/${promptKey}?guild=${params.server}`,
        session,
        { method: 'DELETE' },
        cookies
      );

      await ApiResponseHandler.handleResponse(response);
      return { success: true, message: 'System message deleted successfully' };
    } catch (e) {
      return { 
        success: false, 
        error: e instanceof Error ? e.message : 'Failed to delete system message' 
      };
    }
  },

  setDefaultModel: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    const formData = await request.formData();
    const modelId = formData.get('modelId') as string;

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/ai/default-model?guild=${params.server}&model=${modelId}`,
        session,
        { method: 'PUT' },
        cookies
      );

      await response.text();
      return { success: true, message: 'Default model set successfully' };
    } catch (e) {
      return { 
        success: false, 
        error: e instanceof Error ? e.message : 'Failed to set default model' 
      };
    }
  },

  setDefaultSystemPrompt: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    const formData = await request.formData();
    const promptKey = formData.get('promptKey') as string;

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/ai/default-prompt?guild=${params.server}&prompt=${promptKey}`,
        session,
        { method: 'PUT' },
        cookies
      );

      await response.text();
      return { success: true, message: 'Default system prompt set successfully' };
    } catch (e) {
      return { 
        success: false, 
        error: e instanceof Error ? e.message : 'Failed to set default system prompt' 
      };
    }
  },

  backfillEmbeddings: async ({ params, locals, cookies }) => {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/ai/embeddings/backfill?guild=${params.server}`,
        session,
        { method: 'POST' },
        cookies
      );

      const data = await ApiResponseHandler.handleResponse(response);
      const indexed = (data as any)?.indexed ?? 0;
      const processed = (data as any)?.processed ?? 0;
      return { success: true, message: `Backfill complete: indexed ${indexed} messages (${processed} processed)` };
    } catch (e) {
      return {
        success: false,
        error: e instanceof Error ? e.message : 'Failed to run backfill'
      };
    }
  }
};

