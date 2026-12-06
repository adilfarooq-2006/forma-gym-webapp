import { NextRequest } from 'next/server';
import {
  handleRouteError,
  jsonError,
  jsonOk,
  parseEngineParam,
  parseJsonBody,
} from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { createEnrollmentSchema } from '@/lib/validators/class.schema';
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

    const classId = request.nextUrl.searchParams.get('classId') ?? undefined;
    const memberId = request.nextUrl.searchParams.get('memberId') ?? undefined;

    const start = performance.now();
    const enrollments = await getRepositories(engine).classes.listEnrollments({
      classId,
      memberId,
    });
    return jsonOk(engine, enrollments, {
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

    const body = await parseJsonBody(request, createEnrollmentSchema);
    const start = performance.now();
    const created = await getRepositories(engine).classes.enrollMember(body);
    return jsonOk(engine, created, {
      status: 201,
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ db: string }> }
) {
  let engine: DbEngine = 'sql';
  try {
    const { db } = await params;
    engine = parseEngineParam(db);
    const auth = await requireAuth(request, engine);
    if (auth.errorResponse) return auth.errorResponse;

    const memberId = request.nextUrl.searchParams.get('memberId');
    const classId = request.nextUrl.searchParams.get('classId');
    if (!memberId || !classId) {
      return jsonError(
        engine,
        400,
        'MISSING_QUERY_PARAMS',
        'Both memberId and classId query parameters are required.'
      );
    }

    const start = performance.now();
    await getRepositories(engine).classes.dropEnrollment(memberId, classId);
    return jsonOk(engine, { dropped: true, memberId, classId }, {
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}
