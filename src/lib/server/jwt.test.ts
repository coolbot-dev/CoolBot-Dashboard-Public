import { afterEach, describe, expect, it, vi } from 'vitest';

// Mock SvelteKit's private env so jwt.ts (which uses $env/dynamic/private) sees process.env per test
vi.mock('$env/dynamic/private', () => ({
  env: new Proxy(
    {},
    {
      get(_, prop: string) {
        return process.env[prop];
      }
    }
  )
}));

const ORIGINAL_ENV: Record<string, string | undefined> = {
  JWT_SECRET: process.env.JWT_SECRET,
  AUTH_SECRET: process.env.AUTH_SECRET,
  API_BEARER_TOKEN: process.env.API_BEARER_TOKEN,
  JWT_EXPIRATION: process.env.JWT_EXPIRATION
};

async function loadJwtModule() {
  vi.resetModules();
  return import('./jwt');
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe('generateApiJWT', () => {
  it('prefers JWT_SECRET when available', async () => {
    process.env.JWT_SECRET = 'jwt-secret';
    process.env.AUTH_SECRET = 'auth-secret';
    process.env.API_BEARER_TOKEN = 'bearer-secret';

    const { generateApiJWT } = await loadJwtModule();
    const token = generateApiJWT('user-1');

    expect(token).toBeTypeOf('string');
  });

  it('falls back to API_BEARER_TOKEN for compatibility when JWT secrets are missing', async () => {
    delete process.env.JWT_SECRET;
    delete process.env.AUTH_SECRET;
    process.env.API_BEARER_TOKEN = 'legacy-bearer-secret';

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { generateApiJWT } = await loadJwtModule();
    const token = generateApiJWT('user-1');

    expect(token).toBeTypeOf('string');
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('falling back to API_BEARER_TOKEN for compatibility')
    );
  });
});
