export async function voiceRequest<T>(guild: string, path = '', method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/voice-coordination/${encodeURIComponent(guild)}${path}`, { method, signal, headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error?.message ?? result.error ?? 'Voice coordination is unavailable.');
  return result.data as T;
}
