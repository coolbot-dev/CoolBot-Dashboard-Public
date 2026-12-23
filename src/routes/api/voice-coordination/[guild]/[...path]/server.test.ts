import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './+server';
const { apiFetch }=vi.hoisted(()=>({apiFetch:vi.fn()}));
vi.mock('$lib/server/apiClient',()=>({apiFetch}));
const event=(options:Record<string,unknown>={})=>({params:{guild:'123',path:''},locals:{getSession:vi.fn().mockResolvedValue({user:{id:'user'}})},request:new Request('http://localhost/api/voice-coordination/123'),fetch:vi.fn(),...options});
beforeEach(()=>apiFetch.mockReset());
describe('voice coordination session boundary',()=>{
  it('requires a signed-in session',async()=>{const response=await GET(event({locals:{getSession:vi.fn().mockResolvedValue(null)}}) as never);expect(response.status).toBe(401);expect(apiFetch).not.toHaveBeenCalled();});
  it('blocks cross-origin mutation before reaching the bot',async()=>{const response=await POST(event({request:new Request('http://localhost/api/voice-coordination/123',{method:'POST',headers:{origin:'https://other.example'},body:'{}'})}) as never);expect(response.status).toBe(403);expect(apiFetch).not.toHaveBeenCalled();});
  it('rejects path injection',async()=>{const response=await GET(event({params:{guild:'123',path:'../secrets'}}) as never);expect(response.status).toBe(400);expect(apiFetch).not.toHaveBeenCalled();});
  it('preserves authoritative backend denial and never caches private state',async()=>{apiFetch.mockResolvedValue(new Response(JSON.stringify({success:false,error:{message:'Forbidden'}}),{status:403}));const response=await GET(event() as never);expect(response.status).toBe(403);expect(response.headers.get('cache-control')).toBe('no-store');});
});
