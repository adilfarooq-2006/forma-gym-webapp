import { NextRequest } from 'next/server';
import { handleRouteError, jsonOk, parseEngineParam } from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { getRepositories } from '@/repos/factory';
import type { DbEngine } from '@/types/gym';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ db: string; queryKey: string }> }
) {
  let engine: DbEngine = 'sql';
  try {
    const { db, queryKey } = await params;
    engine = parseEngineParam(db);
    const auth = await requireAuth(request, engine);
    if (auth.errorResponse) return auth.errorResponse;

    const result = await getRepositories(engine).queries.runLabQuery(queryKey);
    return jsonOk(engine, result, {
      count: result.rows.length,
      executionMs: result.executionMs,
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}
