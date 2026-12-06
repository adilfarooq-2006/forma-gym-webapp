import { NextRequest } from 'next/server';
import { handleRouteError, jsonOk, parseEngineParam } from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { getRepositories } from '@/repos/factory';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ db: string }> }
) {
  try {
    const { db } = await params;
    const engine = parseEngineParam(db);
    const auth = await requireAuth(request, engine);
    if (auth.errorResponse) return auth.errorResponse;

    const start = performance.now();
    const summary = await getRepositories(engine).auth.getDashboardSummary();
    return jsonOk(engine, summary, {
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
