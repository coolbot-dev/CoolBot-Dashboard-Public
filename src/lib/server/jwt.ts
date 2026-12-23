import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import jwt from 'jsonwebtoken';

type JwtExpiresIn = NonNullable<jwt.SignOptions['expiresIn']>;

export interface GenerateApiJwtOptions {
  expiresIn?: JwtExpiresIn;
  audience?: string;
  additionalClaims?: Record<string, unknown>;
}

const loggedWarnings = new Set<string>();

function warnOnce(key: string, message: string): void {
  if (loggedWarnings.has(key)) {
    return;
  }

  loggedWarnings.add(key);
  console.warn(message);
}

function getTrimmedEnvValue(
  name: 'JWT_SECRET' | 'AUTH_SECRET' | 'JWT_EXPIRATION' | 'API_BEARER_TOKEN'
): string | null {
  const rawValue = env[name];
  if (typeof rawValue !== 'string') {
    return null;
  }

  const trimmed = rawValue.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getJwtSecret(): string {
  const configuredSecret = getTrimmedEnvValue('JWT_SECRET') ?? getTrimmedEnvValue('AUTH_SECRET');
  if (configuredSecret) {
    return configuredSecret;
  }

  const bearerFallback = getTrimmedEnvValue('API_BEARER_TOKEN');
  if (bearerFallback) {
    warnOnce(
      'jwt-secret-api-bearer-fallback',
      'JWT secret is not configured; falling back to API_BEARER_TOKEN for compatibility. Configure JWT_SECRET or AUTH_SECRET.'
    );
    return bearerFallback;
  }

  if (dev) {
    warnOnce(
      'jwt-secret-dev-fallback',
      'JWT secret is not configured; using a local development fallback secret. Configure JWT_SECRET or AUTH_SECRET.'
    );
    return 'local-dev-jwt-secret-change-me';
  }

  throw new Error('JWT secret is not configured');
}

function getDefaultJwtExpiration(): JwtExpiresIn {
  return (getTrimmedEnvValue('JWT_EXPIRATION') ?? '1h') as JwtExpiresIn;
}

export function generateApiJWT(userId: string, options: GenerateApiJwtOptions = {}): string {
  if (!userId) {
    throw new Error('User ID is required to generate JWT');
  }

  const payload = {
    userId,
    iat: Math.floor(Date.now() / 1000),
    ...(options.additionalClaims ?? {})
  };

  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: options.expiresIn ?? getDefaultJwtExpiration(),
    ...(options.audience ? { audience: options.audience } : {})
  });
}

export function getApiJWTFromSession(
  session: { user?: { id?: string | null } } | null | undefined,
  options: GenerateApiJwtOptions = {}
): string | null {
  if (!session?.user?.id) {
    return null;
  }

  try {
    return generateApiJWT(session.user.id, options);
  } catch (error) {
    if (error instanceof Error && error.message === 'JWT secret is not configured') {
      warnOnce(
        'jwt-secret-missing-runtime',
        'JWT secret is not configured; API JWT generation is disabled until JWT_SECRET or AUTH_SECRET is set.'
      );
      return null;
    }

    console.error('Error generating JWT from session:', error);
    return null;
  }
}

