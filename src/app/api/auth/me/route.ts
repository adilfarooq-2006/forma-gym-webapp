import { NextRequest } from 'next/server';
import { DEFAULT_DB_ENGINE, parseDbEngine } from '@/lib/db-mode';
import { jsonOk } from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const engineParam = request.nextUrl.searchParams.get('engine');
  const engine = parseDbEngine(engineParam) ?? DEFAULT_DB_ENGINE;

  const auth = await requireAuth(request, engine);
  if (auth.errorResponse) return auth.errorResponse;

  return jsonOk(engine, auth.user);
}
