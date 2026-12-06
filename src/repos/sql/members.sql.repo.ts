import { queryPg, withPgTransaction } from '@/db/postgres';
import { AppError } from '@/lib/errors';
import type { CreateMemberInput, UpdateMemberInput } from '@/lib/validators/member.schema';
import type { MemberDTO } from '@/types/gym';
import type { IMembersRepo } from '@/repos/types';
import { parsePgIntId } from '@/repos/sql/auth.sql.repo';

interface MemberRow {
  person_id: number;
  full_name: string;
  email: string;
  cnic: string;
  date_of_birth: string;
  phones: string[] | null;
  plan_id: number;
  plan_name: string;
  join_date: string;
  membership_status: 'ACTIVE' | 'EXPIRED' | 'FROZEN';
  locker_number: string | null;
  is_also_staff: boolean;
  employee_discount_pct: number | null;
}

function mapMember(row: MemberRow): MemberDTO {
  return {
    id: String(row.person_id),
    fullName: row.full_name,
    email: row.email,
    cnic: row.cnic,
    dateOfBirth: row.date_of_birth,
    phones: Array.isArray(row.phones) ? row.phones : [],
    planId: String(row.plan_id),
    planName: row.plan_name,
    joinDate: row.join_date,
    membershipStatus: row.membership_status,
    lockerNumber: row.locker_number ?? null,
    isAlsoStaff: Boolean(row.is_also_staff),
    employeeDiscountPct:
      row.employee_discount_pct !== null && row.employee_discount_pct !== undefined
        ? Number(row.employee_discount_pct)
        : null,
  };
}

const MEMBER_SELECT_SQL = `
  SELECT
    p.person_id,
    p.full_name,
    p.email,
    p.cnic,
    TO_CHAR(p.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
    COALESCE(
      (SELECT ARRAY_AGG(pp.phone_number ORDER BY pp.phone_number)
       FROM person_phones pp WHERE pp.person_id = p.person_id),
      ARRAY[]::VARCHAR[]
    ) AS phones,
    m.plan_id,
    pl.plan_name,
    TO_CHAR(m.join_date, 'YYYY-MM-DD') AS join_date,
    m.membership_status,
    l.locker_number,
    (s.person_id IS NOT NULL) AS is_also_staff,
    sm.employee_discount_pct
  FROM members m
  JOIN persons p ON p.person_id = m.person_id
  JOIN membership_plans pl ON pl.plan_id = m.plan_id
  LEFT JOIN lockers l ON l.assigned_member_id = m.person_id
  LEFT JOIN staff s ON s.person_id = m.person_id
  LEFT JOIN staff_members sm ON sm.person_id = m.person_id
`;

export class SqlMembersRepo implements IMembersRepo {
  async list(filters?: { search?: string; status?: string }): Promise<MemberDTO[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    let idx = 1;

    if (filters?.status && filters.status !== 'ALL') {
      conditions.push(`m.membership_status = $${idx++}`);
      params.push(filters.status);
    }

    if (filters?.search && filters.search.trim()) {
      const pattern = `%${filters.search.trim()}%`;
      conditions.push(
        `(p.full_name ILIKE $${idx} OR p.email ILIKE $${idx} OR p.cnic ILIKE $${idx})`
      );
      params.push(pattern);
      idx++;
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await queryPg<MemberRow>(
      `${MEMBER_SELECT_SQL} ${where} ORDER BY p.person_id DESC`,
      params
    );
    return res.rows.map(mapMember);
  }

  async getById(id: string): Promise<MemberDTO | null> {
    const personId = parsePgIntId(id, 'memberId');
    const res = await queryPg<MemberRow>(
      `${MEMBER_SELECT_SQL} WHERE m.person_id = $1`,
      [personId]
    );
    return res.rows[0] ? mapMember(res.rows[0]) : null;
  }

  async create(input: CreateMemberInput): Promise<MemberDTO> {
    const planId = parsePgIntId(input.planId, 'planId');

    const createdId = await withPgTransaction(async (client) => {
      const planCheck = await client.query(
        'SELECT 1 FROM membership_plans WHERE plan_id = $1',
        [planId]
      );
      if (planCheck.rowCount === 0) {
        throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${input.planId} not found.`);
      }

      const personRes = await client.query<{ person_id: number }>(
        `INSERT INTO persons (full_name, email, cnic, date_of_birth)
         VALUES ($1, $2, $3, $4::date)
         RETURNING person_id`,
        [input.fullName, input.email, input.cnic, input.dateOfBirth]
      );
      const personId = personRes.rows[0].person_id;

      const uniquePhones = [...new Set(input.phones.map((p) => p.trim()).filter(Boolean))];
      for (const phone of uniquePhones) {
        await client.query(
          'INSERT INTO person_phones (person_id, phone_number) VALUES ($1, $2)',
          [personId, phone]
        );
      }

      await client.query(
        `INSERT INTO members (person_id, plan_id, join_date, membership_status)
         VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4)`,
        [personId, planId, input.joinDate ?? null, input.membershipStatus]
      );

      await client.query(
        `INSERT INTO payers (payer_type, member_id, sponsor_id)
         VALUES ('MEMBER', $1, NULL)`,
        [personId]
      );

      if (input.lockerId) {
        const lockerId = parsePgIntId(input.lockerId, 'lockerId');
        const lockerRes = await client.query<{ assigned_member_id: number | null }>(
          'SELECT assigned_member_id FROM lockers WHERE locker_id = $1',
          [lockerId]
        );
        if (!lockerRes.rows[0]) {
          throw new AppError(404, 'LOCKER_NOT_FOUND', `Locker ${input.lockerId} not found.`);
        }
        if (lockerRes.rows[0].assigned_member_id !== null) {
          throw new AppError(409, 'LOCKER_OCCUPIED', `Locker ${input.lockerId} is already assigned.`);
        }
        await client.query(
          'UPDATE lockers SET assigned_member_id = $1 WHERE locker_id = $2',
          [personId, lockerId]
        );
      }

      return personId;
    });

    return (await this.getById(String(createdId)))!;
  }

  async update(id: string, input: UpdateMemberInput): Promise<MemberDTO> {
    const personId = parsePgIntId(id, 'memberId');

    await withPgTransaction(async (client) => {
      const existing = await client.query<{ membership_status: string }>(
        'SELECT membership_status FROM members WHERE person_id = $1',
        [personId]
      );
      if (!existing.rows[0]) {
        throw new AppError(404, 'MEMBER_NOT_FOUND', `Member ${id} not found.`);
      }

      const currentStatus = existing.rows[0].membership_status;
      if (currentStatus === 'FROZEN' || currentStatus === 'EXPIRED') {
        const hasOtherFields =
          input.fullName !== undefined ||
          input.email !== undefined ||
          input.cnic !== undefined ||
          input.dateOfBirth !== undefined ||
          input.phones !== undefined ||
          input.planId !== undefined ||
          input.joinDate !== undefined ||
          input.lockerId !== undefined;
        if (hasOtherFields) {
          throw new AppError(
            409,
            'MEMBER_LOCKED',
            `Member is ${currentStatus}: profile details cannot be edited. Only membershipStatus can be changed.`
          );
        }
      }

      const personSets: string[] = [];
      const personValues: unknown[] = [];
      let pIdx = 1;
      if (input.fullName !== undefined) {
        personSets.push(`full_name = $${pIdx++}`);
        personValues.push(input.fullName);
      }
      if (input.email !== undefined) {
        personSets.push(`email = $${pIdx++}`);
        personValues.push(input.email);
      }
      if (input.cnic !== undefined) {
        personSets.push(`cnic = $${pIdx++}`);
        personValues.push(input.cnic);
      }
      if (input.dateOfBirth !== undefined) {
        personSets.push(`date_of_birth = $${pIdx++}::date`);
        personValues.push(input.dateOfBirth);
      }
      if (personSets.length > 0) {
        personValues.push(personId);
        await client.query(
          `UPDATE persons SET ${personSets.join(', ')} WHERE person_id = $${pIdx}`,
          personValues
        );
      }

      if (input.phones !== undefined) {
        await client.query('DELETE FROM person_phones WHERE person_id = $1', [personId]);
        const uniquePhones = [...new Set(input.phones.map((p) => p.trim()).filter(Boolean))];
        for (const phone of uniquePhones) {
          await client.query(
            'INSERT INTO person_phones (person_id, phone_number) VALUES ($1, $2)',
            [personId, phone]
          );
        }
      }

      const memberSets: string[] = [];
      const memberValues: unknown[] = [];
      let mIdx = 1;
      if (input.planId !== undefined) {
        const planId = parsePgIntId(input.planId, 'planId');
        const planCheck = await client.query(
          'SELECT 1 FROM membership_plans WHERE plan_id = $1',
          [planId]
        );
        if (planCheck.rowCount === 0) {
          throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${input.planId} not found.`);
        }
        memberSets.push(`plan_id = $${mIdx++}`);
        memberValues.push(planId);
      }
      if (input.joinDate !== undefined) {
        memberSets.push(`join_date = $${mIdx++}::date`);
        memberValues.push(input.joinDate);
      }
      if (input.membershipStatus !== undefined) {
        memberSets.push(`membership_status = $${mIdx++}`);
        memberValues.push(input.membershipStatus);
      }
      if (memberSets.length > 0) {
        memberValues.push(personId);
        await client.query(
          `UPDATE members SET ${memberSets.join(', ')} WHERE person_id = $${mIdx}`,
          memberValues
        );
      }

      if (input.lockerId !== undefined) {
        if (input.lockerId === null) {
          await client.query(
            'UPDATE lockers SET assigned_member_id = NULL WHERE assigned_member_id = $1',
            [personId]
          );
        } else {
          const lockerId = parsePgIntId(input.lockerId, 'lockerId');
          const lockerRes = await client.query<{ assigned_member_id: number | null }>(
            'SELECT assigned_member_id FROM lockers WHERE locker_id = $1',
            [lockerId]
          );
          if (!lockerRes.rows[0]) {
            throw new AppError(404, 'LOCKER_NOT_FOUND', `Locker ${input.lockerId} not found.`);
          }
          if (
            lockerRes.rows[0].assigned_member_id !== null &&
            lockerRes.rows[0].assigned_member_id !== personId
          ) {
            throw new AppError(
              409,
              'LOCKER_OCCUPIED',
              `Locker ${input.lockerId} is already assigned to another member.`
            );
          }
          await client.query(
            'UPDATE lockers SET assigned_member_id = NULL WHERE assigned_member_id = $1 AND locker_id <> $2',
            [personId, lockerId]
          );
          await client.query(
            'UPDATE lockers SET assigned_member_id = $1 WHERE locker_id = $2',
            [personId, lockerId]
          );
        }
      }
    });

    return (await this.getById(id))!;
  }

  async delete(id: string): Promise<void> {
    const personId = parsePgIntId(id, 'memberId');

    await withPgTransaction(async (client) => {
      const existing = await client.query(
        'SELECT 1 FROM members WHERE person_id = $1',
        [personId]
      );
      if (existing.rowCount === 0) {
        throw new AppError(404, 'MEMBER_NOT_FOUND', `Member ${id} not found.`);
      }

      const staffCheck = await client.query(
        'SELECT 1 FROM staff WHERE person_id = $1',
        [personId]
      );

      if ((staffCheck.rowCount ?? 0) > 0) {
        // Overlapping (O): remove only Member role & dependent member records, preserve Person + Staff
        await client.query(
          'UPDATE lockers SET assigned_member_id = NULL WHERE assigned_member_id = $1',
          [personId]
        );
        await client.query('DELETE FROM payers WHERE member_id = $1', [personId]);
        await client.query('DELETE FROM members WHERE person_id = $1', [personId]);
      } else {
        await client.query('DELETE FROM persons WHERE person_id = $1', [personId]);
      }
    });
  }
}
