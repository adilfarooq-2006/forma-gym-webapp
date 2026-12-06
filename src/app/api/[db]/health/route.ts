import { NextRequest } from 'next/server';
import { handleRouteError, jsonOk, parseEngineParam } from '@/lib/api-helpers';
import { getRepositories } from '@/repos/factory';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ db: string }> }
) {
  try {
    const { db } = await params;
    const engine = parseEngineParam(db);
    const health = await getRepositories(engine).auth.checkHealth();
    return jsonOk(engine, health, {
      status: health.connected ? 200 : 503,
      executionMs: health.latencyMs,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
