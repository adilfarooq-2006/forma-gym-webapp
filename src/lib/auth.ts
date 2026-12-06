import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import type { NextRequest, NextResponse } from 'next/server';
import type { ApiResponse, AuthRole, AuthUserDTO, DbEngine } from '@/types/gym';
import { DEFAULT_DB_ENGINE } from '@/lib/db-mode';
import { jsonError } from '@/lib/api-helpers';

export const AUTH_COOKIE_NAME = 'gym_auth_token';

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET || 'dev-fallback-gym-secret-change-in-production-32chars';
  return new TextEncoder().encode(secret);
}

function getJwtExpiresIn(): string {
  return process.env.JWT_EXPIRES_IN || '7d';
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function signAuthToken(user: AuthUserDTO): Promise<string> {
  return new SignJWT({
    personId: user.personId,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.accountId)
    .setIssuedAt()
    .setExpirationTime(getJwtExpiresIn())
    .sign(getJwtSecret());
}

export async function verifyAuthToken(token: string): Promise<AuthUserDTO | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    });

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.personId !== 'string' ||
      typeof payload.username !== 'string' ||
      typeof payload.fullName !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.role !== 'string'
    ) {
      return null;
    }

    return {
      accountId: payload.sub,
      personId: payload.personId,
      username: payload.username,
      fullName: payload.fullName,
      email: payload.email,
      role: payload.role as AuthRole,
    };
  } catch {
    return null;
  }
}

export function extractAuthToken(request: NextRequest): string | null {
  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieToken = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  return cookieToken || null;
}

export function setAuthCookie(response: NextResponse, token: string): void {
  response.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearAuthCookie(response: NextResponse): void {
  response.cookies.set(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 0,
  });
}

export async function requireAuth(
  request: NextRequest,
  engine: DbEngine = DEFAULT_DB_ENGINE
): Promise<
  | { user: AuthUserDTO; errorResponse?: never }
  | { user?: never; errorResponse: NextResponse<ApiResponse<never>> }
> {
  const token = extractAuthToken(request);
  if (!token) {
    return {
      errorResponse: jsonError(
        engine,
        401,
        'UNAUTHORIZED',
        'Authentication required. Please sign in.'
      ),
    };
  }

  const user = await verifyAuthToken(token);
  if (!user) {
    return {
      errorResponse: jsonError(
        engine,
        401,
        'INVALID_TOKEN',
        'Session token is invalid or expired.'
      ),
    };
  }

  return { user };
}
