import { queryPg } from '@/db/postgres';
import { AppError } from '@/lib/errors';
import type { AuthRole, DashboardSummaryDTO, EngineHealthDTO } from '@/types/gym';
import type { AuthAccountRecord, IAuthRepo } from '@/repos/types';

export function parsePgIntId(id: string, fieldName = 'id'): number {
  if (!/^\d+$/.test(id)) {
    throw new AppError(400, 'INVALID_ID', `Invalid numeric ${fieldName}: "${id}".`);
  }
  const num = Number(id);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new AppError(400, 'INVALID_ID', `Invalid positive integer ${fieldName}: "${id}".`);
  }
  return num;
}

interface AuthRow {
  account_id: number;
  person_id: number;
  username: string;
  password_hash: string;
  role: AuthRole;
  is_active: boolean;
  full_name: string;
  email: string;
}

function mapAuthRow(row: AuthRow): AuthAccountRecord {
  return {
    passwordHash: row.password_hash,
    isActive: row.is_active,
    user: {
      accountId: String(row.account_id),
      personId: String(row.person_id),
      username: row.username,
      fullName: row.full_name,
      email: row.email,
      role: row.role,
    },
  };
}

export class SqlAuthRepo implements IAuthRepo {
  async findAccountByUsername(username: string): Promise<AuthAccountRecord | null> {
    const res = await queryPg<AuthRow>(
      `SELECT ua.account_id, ua.person_id, ua.username, ua.password_hash, ua.role, ua.is_active,
              p.full_name, p.email
       FROM user_accounts ua
       JOIN staff s ON s.person_id = ua.person_id
       JOIN persons p ON p.person_id = s.person_id
       WHERE ua.username = $1`,
      [username]
    );
    return res.rows[0] ? mapAuthRow(res.rows[0]) : null;
  }

  async findAccountById(accountId: string): Promise<AuthAccountRecord | null> {
    const numId = parsePgIntId(accountId, 'accountId');
    const res = await queryPg<AuthRow>(
      `SELECT ua.account_id, ua.person_id, ua.username, ua.password_hash, ua.role, ua.is_active,
              p.full_name, p.email
       FROM user_accounts ua
       JOIN staff s ON s.person_id = ua.person_id
       JOIN persons p ON p.person_id = s.person_id
       WHERE ua.account_id = $1`,
      [numId]
    );
    return res.rows[0] ? mapAuthRow(res.rows[0]) : null;
  }

  async checkHealth(): Promise<EngineHealthDTO> {
    const start = performance.now();
    try {
      await queryPg('SELECT 1 AS ok');
      return {
        connected: true,
        engine: 'sql',
        latencyMs: Math.max(1, Math.round(performance.now() - start)),
      };
    } catch {
      return {
        connected: false,
        engine: 'sql',
        latencyMs: Math.round(performance.now() - start),
      };
    }
  }

  async getDashboardSummary(): Promise<DashboardSummaryDTO> {
    const res = await queryPg<{
      total_members: number;
      active_members: number;
      total_staff: number;
      checked_in_today: number;
      occupied_lockers: number;
      total_lockers: number;
      total_revenue: string | number;
      active_classes: number;
    }>(`
      SELECT
        (SELECT COUNT(*)::INT FROM members) AS total_members,
        (SELECT COUNT(*)::INT FROM members WHERE membership_status = 'ACTIVE') AS active_members,
        (SELECT COUNT(*)::INT FROM staff) AS total_staff,
        (SELECT COUNT(*)::INT FROM attendance_logs WHERE check_in_time::date = CURRENT_DATE) AS checked_in_today,
        (SELECT COUNT(*)::INT FROM lockers WHERE assigned_member_id IS NOT NULL) AS occupied_lockers,
        (SELECT COUNT(*)::INT FROM lockers) AS total_lockers,
        (SELECT COALESCE(SUM(amount), 0)::FLOAT FROM payments WHERE status = 'PAID') AS total_revenue,
        (SELECT COUNT(*)::INT FROM workout_classes) AS active_classes
    `);

    const row = res.rows[0];
    return {
      totalMembers: Number(row.total_members),
      activeMembers: Number(row.active_members),
      totalStaff: Number(row.total_staff),
      checkedInToday: Number(row.checked_in_today),
      occupiedLockers: Number(row.occupied_lockers),
      totalLockers: Number(row.total_lockers),
      totalRevenue: Number(row.total_revenue),
      activeClasses: Number(row.active_classes),
    };
  }
}
