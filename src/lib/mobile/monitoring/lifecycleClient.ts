export async function loadLifecyclePayload(serverId: string): Promise<unknown> {
  const response = await fetch(
    `/api/lifecycle?path=${encodeURIComponent(`/guilds/${serverId}/lifecycle`)}`
  );
  const nextPayload = (await response.json().catch(() => ({}))) as {
    error?: { message?: string } | string;
    message?: string;
  };
  if (!response.ok) {
    const err = nextPayload?.error;
    const errMsg =
      (typeof err === 'object' && err?.message) ||
      (typeof err === 'string' ? err : null) ||
      nextPayload?.message ||
      'Failed to load lifecycle';
    throw new Error(errMsg);
  }
  return nextPayload;
}
