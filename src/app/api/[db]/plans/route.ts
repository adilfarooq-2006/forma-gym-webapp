import { NextRequest } from 'next/server';
import {
  handleRouteError,
  jsonOk,
  parseEngineParam,
  parseJsonBody,
} from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { createPlanSchema } from '@/lib/validators/plan.schema';
import { getRepositories } from '@/repos/factory';
import type { DbEngine } from '@/types/gym';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ db: string }> }
) {
  let engine: DbEngine = 'sql';
  try {
    const { db } = await params;
    engine = parseEngineParam(db);
    const auth = await requireAuth(request, engine);
    if (auth.errorResponse) return auth.errorResponse;

    const start = performance.now();
    const plans = await getRepositories(engine).plans.list();
    return jsonOk(engine, plans, {
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ db: string }> }
) {
  let engine: DbEngine = 'sql';
  try {
    const { db } = await params;
    engine = parseEngineParam(db);
    const auth = await requireAuth(request, engine);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await parseJsonBody(request, createPlanSchema);
    const start = performance.now();
    const created = await getRepositories(engine).plans.create(body);
    return jsonOk(engine, created, {
      status: 201,
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}
