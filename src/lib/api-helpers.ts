import { NextResponse } from 'next/server';
import { ZodError, type ZodType } from 'zod';
import type { ApiResponse, DbEngine } from '@/types/gym';
import { DEFAULT_DB_ENGINE, parseDbEngine } from '@/lib/db-mode';
import { AppError, isAppError } from '@/lib/errors';

export function parseEngineParam(rawDb: string): DbEngine {
  const engine = parseDbEngine(rawDb);
  if (!engine) {
    throw new AppError(
      400,
      'INVALID_DB_ENGINE',
      `Invalid database engine "${rawDb}". Expected "sql" or "mongo".`
    );
  }
  return engine;
}

export function jsonOk<T>(
  engine: DbEngine,
  data: T,
  options?: { status?: number; count?: number; executionMs?: number }
): NextResponse<ApiResponse<T>> {
  const meta: ApiResponse<T>['meta'] = {};
  if (options?.count !== undefined) meta.count = options.count;
  else if (Array.isArray(data)) meta.count = data.length;
  if (options?.executionMs !== undefined) meta.executionMs = options.executionMs;

  const body: ApiResponse<T> = {
    success: true,
    engine,
    data,
    ...(Object.keys(meta).length > 0 ? { meta } : {}),
  };

  return NextResponse.json(body, { status: options?.status ?? 200 });
}

export function jsonError(
  engine: DbEngine,
  status: number,
  code: string,
  message: string,
  details?: unknown
): NextResponse<ApiResponse<never>> {
  return NextResponse.json(
    {
      success: false,
      engine,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status }
  );
}

export async function parseJsonBody<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new AppError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }
  return schema.parse(raw);
}

interface DbLikeError {
  code?: string | number;
  message?: string;
  constraint?: string;
  detail?: string;
  keyPattern?: Record<string, unknown>;
}

export function handleRouteError(
  error: unknown,
  engine: DbEngine = DEFAULT_DB_ENGINE
): NextResponse<ApiResponse<never>> {
  if (isAppError(error)) {
    return jsonError(engine, error.status, error.code, error.message, error.details);
  }

  if (error instanceof ZodError) {
    return jsonError(engine, 400, 'VALIDATION_ERROR', 'Request validation failed.', {
      issues: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  const dbErr = error as DbLikeError;
  if (dbErr && typeof dbErr === 'object' && dbErr.code !== undefined) {
    const codeStr = String(dbErr.code);

    // PostgreSQL constraint violations
    if (codeStr === '23505') {
      return jsonError(
        engine,
        409,
        'UNIQUE_VIOLATION',
        'A record with the same unique identifier already exists.',
        { constraint: dbErr.constraint, detail: dbErr.detail }
      );
    }
    if (codeStr === '23503') {
      return jsonError(
        engine,
        409,
        'FOREIGN_KEY_VIOLATION',
        'Operation blocked by a related record reference.',
        { constraint: dbErr.constraint, detail: dbErr.detail }
      );
    }
    if (codeStr === '23514' || codeStr === '23502' || codeStr === '22P02') {
      return jsonError(
        engine,
        400,
        'CONSTRAINT_VIOLATION',
        dbErr.detail || dbErr.message || 'Database constraint validation failed.',
        { constraint: dbErr.constraint }
      );
    }

    // MongoDB error codes
    if (codeStr === '11000') {
      return jsonError(
        engine,
        409,
        'DUPLICATE_KEY',
        'A document with the same unique value already exists.',
        { keyPattern: dbErr.keyPattern }
      );
    }
    if (codeStr === '121') {
      return jsonError(
        engine,
        400,
        'DOCUMENT_VALIDATION_FAILED',
        'MongoDB $jsonSchema validation failed for this document.'
      );
    }
  }

  console.error(`[API:${engine}] Unhandled error:`, error);
  return jsonError(
    engine,
    500,
    'INTERNAL_SERVER_ERROR',
    error instanceof Error ? error.message : 'An unexpected internal error occurred.'
  );
}
