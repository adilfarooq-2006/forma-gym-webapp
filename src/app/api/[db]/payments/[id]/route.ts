import { NextRequest } from 'next/server';
import {
  handleRouteError,
  jsonError,
  jsonOk,
  parseEngineParam,
  parseJsonBody,
} from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { updatePaymentSchema } from '@/lib/validators/payment.schema';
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
    const payment = await getRepositories(engine).payments.getPaymentById(id);
    if (!payment) {
      return jsonError(engine, 404, 'PAYMENT_NOT_FOUND', `Payment ${id} not found.`);
    }
    return jsonOk(engine, payment, {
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

    const body = await parseJsonBody(request, updatePaymentSchema);
    const start = performance.now();
    const updated = await getRepositories(engine).payments.updatePayment(id, body);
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
    await getRepositories(engine).payments.deletePayment(id);
    return jsonOk(engine, { deleted: true, id }, {
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}
