import { NextRequest } from 'next/server';
import {
  handleRouteError,
  jsonOk,
  parseEngineParam,
  parseJsonBody,
} from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { createMemberSchema } from '@/lib/validators/member.schema';
import { getRepositories } from '@/repos/factory';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ db: string }> }
) {
  let engine = 'sql' as const;
  try {
    const { db } = await params;
    const parsedEngine = parseEngineParam(db);
    engine = parsedEngine as typeof engine;
    const auth = await requireAuth(request, parsedEngine);
    if (auth.errorResponse) return auth.errorResponse;

    const search = request.nextUrl.searchParams.get('search') ?? undefined;
    const status = request.nextUrl.searchParams.get('status') ?? undefined;

    const start = performance.now();
    const members = await getRepositories(parsedEngine).members.list({ search, status });
    return jsonOk(parsedEngine, members, {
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
  let engine = 'sql' as const;
  try {
    const { db } = await params;
    const parsedEngine = parseEngineParam(db);
    engine = parsedEngine as typeof engine;
    const auth = await requireAuth(request, parsedEngine);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await parseJsonBody(request, createMemberSchema);
    const start = performance.now();
    const created = await getRepositories(parsedEngine).members.create(body);
    return jsonOk(parsedEngine, created, {
      status: 201,
      executionMs: Math.max(1, Math.round(performance.now() - start)),
    });
  } catch (error) {
    return handleRouteError(error, engine);
  }
}
