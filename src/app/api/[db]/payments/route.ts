import { NextRequest } from 'next/server';
import {
  handleRouteError,
  jsonOk,
  parseEngineParam,
  parseJsonBody,
} from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { createPaymentSchema } from '@/lib/validators/payment.schema';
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

    const monthParam = request.nextUrl.searchParams.get('month');
    const yearParam = request.nextUrl.searchParams.get('year');
    const statusParam = request.nextUrl.searchParams.get('status') ?? undefined;

    const month = monthParam ? Number(monthParam) : undefined;
    const year = yearParam ? Number(yearParam) : undefined;

    const start = performance.now();
    const payments = await getRepositories(engine).payments.listPayments({
      month: month && !Number.isNaN(month) ? month : undefined,
      year: year && !Number.isNaN(year) ? year : undefined,
      status: statusParam,
    });
    return jsonOk(engine, payments, {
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

    const body = await parseJsonBody(request, createPaymentSchema);
    const start = performance.now();
    const created = await getRepositories(engine).payments.createPayment(body);
    return jsonOk(engine, created, {
      status: 201,
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}
