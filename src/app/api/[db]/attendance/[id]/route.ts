import { NextRequest } from 'next/server';
import {
  handleRouteError,
  jsonOk,
  parseEngineParam,
  parseJsonBody,
} from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { updateAttendanceSchema } from '@/lib/validators/attendance.schema';
import { getRepositories } from '@/repos/factory';
import type { DbEngine } from '@/types/gym';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ db: string; id: string }> }
) {
  let engine: DbEngine = 'sql';
  try {
    const { db, id } = await params;
    engine = parseEngineParam(db);
    const auth = await requireAuth(request, engine);
    if (auth.errorResponse) return auth.errorResponse;

    await parseJsonBody(request, updateAttendanceSchema);
    const start = performance.now();
    const updated = await getRepositories(engine).attendance.checkOut(id);
    return jsonOk(engine, updated, {
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ db: string; id: string }> }
) {
  let engine: DbEngine = 'sql';
  try {
    const { db, id } = await params;
    engine = parseEngineParam(db);
    const auth = await requireAuth(request, engine);
    if (auth.errorResponse) return auth.errorResponse;

    const start = performance.now();
    await getRepositories(engine).attendance.delete(id);
    return jsonOk(engine, { deleted: true, id }, {
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}
