import { NextRequest } from 'next/server';
import {
  handleRouteError,
  jsonOk,
  parseEngineParam,
  parseJsonBody,
} from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { createStaffSchema } from '@/lib/validators/staff.schema';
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

    const role = request.nextUrl.searchParams.get('role') ?? undefined;
    const start = performance.now();
    const staff = await getRepositories(engine).staff.list({ role });
    return jsonOk(engine, staff, {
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

    const body = await parseJsonBody(request, createStaffSchema);
    const start = performance.now();
    const created = await getRepositories(engine).staff.create(body);
    return jsonOk(engine, created, {
      status: 201,
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}
