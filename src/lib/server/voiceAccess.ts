import { apiFetch } from '$lib/server/apiClient';

/** Additive dashboard capability; an unavailable voice service never grants delegated access. */
export async function withVoiceAccess(fetchImpl: typeof fetch, session: any, guildId: string, permissions: any, config?: any): Promise<any> {
  const features = config?.features;
  const feature = Array.isArray(features) ? features.find((item: any) => item?.type === 'VOICE_COORDINATION') : undefined;
  const enabled = Array.isArray(features) ? feature?.enabled === true : undefined;
  if (enabled === false) return { ...permissions, voiceCoordinationEnabled: false, voiceCoordination: false, voiceCoordinationManage: false };
  if (enabled === true && permissions?.manage === true) return { ...permissions, voiceCoordinationEnabled: true, voiceCoordination: true, voiceCoordinationManage: true };
  try {
    const response=await apiFetch(fetchImpl,`/voice-coordination/${guildId}/access`,session,{useV2:true});
    const result=response.ok?await response.json():null;
    const access = result?.success === true ? result.data : null;
    const voiceCoordinationEnabled = enabled ?? (access?.enabled === true);
    return {
      ...permissions,
      voiceCoordinationEnabled,
      voiceCoordination: voiceCoordinationEnabled && access?.view === true,
      voiceCoordinationManage: voiceCoordinationEnabled && access?.configure === true
    };
  } catch {
    return { ...permissions, voiceCoordinationEnabled: enabled === true, voiceCoordination: false, voiceCoordinationManage: false };
  }
}
