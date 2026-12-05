export type MockEngine = "sql" | "mongo";

export function getMockRows(engine: MockEngine, resource: string, fallback: string[][]): string[][] {
  const saved = localStorage.getItem(`gym_demo_rows_${engine}_${resource}`);
  if (!saved) return fallback;
  try { return JSON.parse(saved) as string[][]; } catch { return fallback; }
}

export function saveMockRows(engine: MockEngine, resource: string, rows: string[][]): void {
  localStorage.setItem(`gym_demo_rows_${engine}_${resource}`, JSON.stringify(rows));
}

export function mockLogin(displayName: string, engine: MockEngine): void {
  localStorage.setItem("gym_demo_session", JSON.stringify({ displayName: displayName || "Admin user", engine }));
  localStorage.setItem("gym_db_engine", engine);
}

export function mockLogout(): void { localStorage.removeItem("gym_demo_session"); }
