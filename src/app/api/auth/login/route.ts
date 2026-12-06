import { NextRequest } from 'next/server';
import { DEFAULT_DB_ENGINE } from '@/lib/db-mode';
import { handleRouteError, jsonError, jsonOk, parseJsonBody } from '@/lib/api-helpers';
import { setAuthCookie, signAuthToken, verifyPassword } from '@/lib/auth';
import { loginSchema } from '@/lib/validators/auth.schema';
import { getRepositories } from '@/repos/factory';
import type { AuthSessionDTO } from '@/types/gym';

export async function POST(request: NextRequest) {
  const start = performance.now();
  let engine = DEFAULT_DB_ENGINE;

  try {
    const body = await parseJsonBody(request, loginSchema);
    engine = body.engine ?? DEFAULT_DB_ENGINE;

    const repos = getRepositories(engine);
    const account = await repos.auth.findAccountByUsername(body.username);

    if (!account || !account.isActive) {
      return jsonError(engine, 401, 'INVALID_CREDENTIALS', 'Invalid username or password.');
    }

    const passwordValid = await verifyPassword(body.password, account.passwordHash);
    if (!passwordValid) {
      return jsonError(engine, 401, 'INVALID_CREDENTIALS', 'Invalid username or password.');
    }

    const token = await signAuthToken(account.user);
    const session: AuthSessionDTO = {
      user: account.user,
      token,
    };

    const response = jsonOk(engine, session, {
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
    setAuthCookie(response, token);
    return response;
  } catch (error) {
    return handleRouteError(error, engine);
  }
}
