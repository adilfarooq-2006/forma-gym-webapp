import { queryPg } from '@/db/postgres';
import { AppError } from '@/lib/errors';
import type { CreateLockerInput, UpdateLockerInput } from '@/lib/validators/locker.schema';
import type { LockerDTO } from '@/types/gym';
import type { ILockersRepo } from '@/repos/types';
import { parsePgIntId } from '@/repos/sql/auth.sql.repo';

interface LockerRow {
  locker_id: number;
  locker_number: string;
  zone: 'MENS' | 'WOMENS' | 'VIP';
  monthly_rent: string | number;
  assigned_member_id: number | null;
  assigned_member_name: string | null;
}

function mapLocker(row: LockerRow): LockerDTO {
  return {
    id: String(row.locker_id),
    lockerNumber: row.locker_number,
    zone: row.zone,
    monthlyRent: Number(row.monthly_rent),
    assignedMemberId:
      row.assigned_member_id !== null ? String(row.assigned_member_id) : null,
    assignedMemberName: row.assigned_member_name ?? null,
  };
}

export class SqlLockersRepo implements ILockersRepo {
  async list(): Promise<LockerDTO[]> {
    const res = await queryPg<LockerRow>(
      `SELECT l.locker_id, l.locker_number, l.zone, l.monthly_rent, l.assigned_member_id,
              p.full_name AS assigned_member_name
       FROM lockers l
       LEFT JOIN persons p ON p.person_id = l.assigned_member_id
       ORDER BY l.locker_number ASC`
    );
    return res.rows.map(mapLocker);
  }

  async getById(id: string): Promise<LockerDTO | null> {
    const lockerId = parsePgIntId(id, 'lockerId');
    const res = await queryPg<LockerRow>(
      `SELECT l.locker_id, l.locker_number, l.zone, l.monthly_rent, l.assigned_member_id,
              p.full_name AS assigned_member_name
       FROM lockers l
       LEFT JOIN persons p ON p.person_id = l.assigned_member_id
       WHERE l.locker_id = $1`,
      [lockerId]
    );
    return res.rows[0] ? mapLocker(res.rows[0]) : null;
  }

  async create(input: CreateLockerInput): Promise<LockerDTO> {
    const res = await queryPg<{ locker_id: number }>(
      `INSERT INTO lockers (locker_number, zone, monthly_rent, assigned_member_id)
       VALUES ($1, $2, $3, NULL)
       RETURNING locker_id`,
      [input.lockerNumber, input.zone, input.monthlyRent]
    );
    return (await this.getById(String(res.rows[0].locker_id)))!;
  }

  async update(id: string, input: UpdateLockerInput): Promise<LockerDTO> {
    const lockerId = parsePgIntId(id, 'lockerId');

    const existing = await this.getById(id);
    if (!existing) {
      throw new AppError(404, 'LOCKER_NOT_FOUND', `Locker ${id} not found.`);
    }

    const sets: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (input.lockerNumber !== undefined) {
      sets.push(`locker_number = $${idx++}`);
      values.push(input.lockerNumber);
    }
    if (input.zone !== undefined) {
      sets.push(`zone = $${idx++}`);
      values.push(input.zone);
    }
    if (input.monthlyRent !== undefined) {
      sets.push(`monthly_rent = $${idx++}`);
      values.push(input.monthlyRent);
    }
    if (input.assignedMemberId !== undefined) {
      if (input.assignedMemberId === null) {
        sets.push(`assigned_member_id = NULL`);
      } else {
        const memberId = parsePgIntId(input.assignedMemberId, 'assignedMemberId');
        const memberExists = await queryPg(
          'SELECT 1 FROM members WHERE person_id = $1',
          [memberId]
        );
        if (memberExists.rowCount === 0) {
          throw new AppError(404, 'MEMBER_NOT_FOUND', `Member ${input.assignedMemberId} not found.`);
        }

        const otherLocker = await queryPg<{ locker_number: string }>(
          'SELECT locker_number FROM lockers WHERE assigned_member_id = $1 AND locker_id <> $2',
          [memberId, lockerId]
        );
        if (otherLocker.rows[0]) {
          throw new AppError(
            409,
            'LOCKER_1TO1_CONFLICT',
            `Member ${input.assignedMemberId} is already assigned to locker ${otherLocker.rows[0].locker_number} (1:1 constraint).`
          );
        }

        sets.push(`assigned_member_id = $${idx++}`);
        values.push(memberId);
      }
    }

    values.push(lockerId);
    await queryPg(
      `UPDATE lockers SET ${sets.join(', ')} WHERE locker_id = $${idx}`,
      values
    );

    return (await this.getById(id))!;
  }

  async delete(id: string): Promise<void> {
    const lockerId = parsePgIntId(id, 'lockerId');
    const res = await queryPg('DELETE FROM lockers WHERE locker_id = $1', [lockerId]);
    if (res.rowCount === 0) {
      throw new AppError(404, 'LOCKER_NOT_FOUND', `Locker ${id} not found.`);
    }
  }
}
