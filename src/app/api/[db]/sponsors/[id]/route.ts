import { NextRequest } from 'next/server';
import {
  handleRouteError,
  jsonError,
  jsonOk,
  parseEngineParam,
  parseJsonBody,
} from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { updateSponsorSchema } from '@/lib/validators/payment.schema';
import { getRepositories } from '@/repos/factory';
import type { DbEngine } from '@/types/gym';

export async function GET(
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
    const sponsor = await getRepositories(engine).payments.getSponsorById(id);
    if (!sponsor) {
      return jsonError(engine, 404, 'SPONSOR_NOT_FOUND', `Corporate sponsor ${id} not found.`);
    }
    return jsonOk(engine, sponsor, {
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}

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

    const body = await parseJsonBody(request, updateSponsorSchema);
    const start = performance.now();
    const updated = await getRepositories(engine).payments.updateSponsor(id, body);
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
    await getRepositories(engine).payments.deleteSponsor(id);
    return jsonOk(engine, { deleted: true, id }, {
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}
