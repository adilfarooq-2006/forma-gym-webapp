import { DEFAULT_DB_ENGINE } from '@/lib/db-mode';
import { jsonOk } from '@/lib/api-helpers';
import { clearAuthCookie } from '@/lib/auth';

export async function POST() {
  const response = jsonOk(DEFAULT_DB_ENGINE, { loggedOut: true });
  clearAuthCookie(response);
  return response;
}
