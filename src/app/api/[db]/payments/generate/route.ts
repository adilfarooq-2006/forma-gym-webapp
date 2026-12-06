import { NextRequest } from 'next/server';
import {
  handleRouteError,
  jsonOk,
  parseEngineParam,
  parseJsonBody,
} from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { generateMonthlyFeesSchema } from '@/lib/validators/payment.schema';
import { getRepositories } from '@/repos/factory';
import type { DbEngine } from '@/types/gym';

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

    const body = await parseJsonBody(request, generateMonthlyFeesSchema);
    const start = performance.now();
    const result = await getRepositories(engine).payments.generateMonthlyFees(body);
    return jsonOk(engine, result, {
      status: 201,
      count: result.generatedCount,
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}
