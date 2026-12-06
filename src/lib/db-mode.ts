import type { DbEngine } from '@/types/gym';

export type { DbEngine };

export const DB_ENGINES: readonly DbEngine[] = ['sql', 'mongo'] as const;

export const DEFAULT_DB_ENGINE: DbEngine = 'sql';

export function isValidDbEngine(value: string): value is DbEngine {
  return value === 'sql' || value === 'mongo';
}

export function parseDbEngine(value: string | null | undefined): DbEngine | null {
  if (!value) return null;
  return isValidDbEngine(value) ? value : null;
}

export function getDbEngineLabel(engine: DbEngine): string {
  return engine === 'sql' ? 'PostgreSQL (SQL)' : 'MongoDB (NoSQL)';
}
