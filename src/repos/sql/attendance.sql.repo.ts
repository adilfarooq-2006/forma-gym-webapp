import { queryPg } from '@/db/postgres';
import { AppError } from '@/lib/errors';
import type { CreateAttendanceInput } from '@/lib/validators/attendance.schema';
import type { AttendanceLogDTO } from '@/types/gym';
import type { IAttendanceRepo } from '@/repos/types';
import { parsePgIntId } from '@/repos/sql/auth.sql.repo';

interface AttendanceRow {
  log_id: number;
  member_id: number;
  member_name: string;
  check_in_time: Date | string;
  check_out_time: Date | string | null;
  entry_method: 'RFID' | 'BIOMETRIC' | 'MANUAL';
}

function toIso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapAttendance(row: AttendanceRow): AttendanceLogDTO {
  return {
    id: String(row.log_id),
    memberId: String(row.member_id),
    memberName: row.member_name,
    checkInTime: toIso(row.check_in_time)!,
    checkOutTime: toIso(row.check_out_time),
    entryMethod: row.entry_method,
  };
}

export class SqlAttendanceRepo implements IAttendanceRepo {
  async list(filters?: { date?: string; memberId?: string }): Promise<AttendanceLogDTO[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    let idx = 1;

    if (filters?.memberId) {
      conditions.push(`a.member_id = $${idx++}`);
      params.push(parsePgIntId(filters.memberId, 'memberId'));
    }

    if (filters?.date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(filters.date)) {
        throw new AppError(400, 'INVALID_DATE', 'date filter must be YYYY-MM-DD.');
      }
      conditions.push(`a.check_in_time::date = $${idx++}::date`);
      params.push(filters.date);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await queryPg<AttendanceRow>(
      `SELECT a.log_id, a.member_id, p.full_name AS member_name,
              a.check_in_time, a.check_out_time, a.entry_method
       FROM attendance_logs a
       JOIN members m ON m.person_id = a.member_id
       JOIN persons p ON p.person_id = m.person_id
       ${where}
       ORDER BY a.check_in_time DESC, a.log_id DESC`,
      params
    );
    return res.rows.map(mapAttendance);
  }

  async create(input: CreateAttendanceInput): Promise<AttendanceLogDTO> {
    const memberId = parsePgIntId(input.memberId, 'memberId');
    const memberCheck = await queryPg(
      'SELECT 1 FROM members WHERE person_id = $1',
      [memberId]
    );
    if (memberCheck.rowCount === 0) {
      throw new AppError(404, 'MEMBER_NOT_FOUND', `Member ${input.memberId} not found.`);
    }

    const res = await queryPg<{ log_id: number }>(
      `INSERT INTO attendance_logs (member_id, entry_method)
       VALUES ($1, $2)
       RETURNING log_id`,
      [memberId, input.entryMethod]
    );

    const fetched = await queryPg<AttendanceRow>(
      `SELECT a.log_id, a.member_id, p.full_name AS member_name,
              a.check_in_time, a.check_out_time, a.entry_method
       FROM attendance_logs a
       JOIN persons p ON p.person_id = a.member_id
       WHERE a.log_id = $1`,
      [res.rows[0].log_id]
    );
    return mapAttendance(fetched.rows[0]);
  }

  async checkOut(id: string): Promise<AttendanceLogDTO> {
    const logId = parsePgIntId(id, 'attendanceId');
    const existing = await queryPg<{ check_out_time: Date | null }>(
      'SELECT check_out_time FROM attendance_logs WHERE log_id = $1',
      [logId]
    );
    if (!existing.rows[0]) {
      throw new AppError(404, 'ATTENDANCE_NOT_FOUND', `Attendance log ${id} not found.`);
    }
    if (existing.rows[0].check_out_time !== null) {
      throw new AppError(409, 'ALREADY_CHECKED_OUT', `Attendance log ${id} is already checked out.`);
    }

    await queryPg(
      `UPDATE attendance_logs
       SET check_out_time = GREATEST(NOW(), check_in_time)
       WHERE log_id = $1`,
      [logId]
    );

    const fetched = await queryPg<AttendanceRow>(
      `SELECT a.log_id, a.member_id, p.full_name AS member_name,
              a.check_in_time, a.check_out_time, a.entry_method
       FROM attendance_logs a
       JOIN persons p ON p.person_id = a.member_id
       WHERE a.log_id = $1`,
      [logId]
    );
    return mapAttendance(fetched.rows[0]);
  }

  async delete(id: string): Promise<void> {
    const logId = parsePgIntId(id, 'attendanceId');
    const res = await queryPg('DELETE FROM attendance_logs WHERE log_id = $1', [logId]);
    if (res.rowCount === 0) {
      throw new AppError(404, 'ATTENDANCE_NOT_FOUND', `Attendance log ${id} not found.`);
    }
  }
}
