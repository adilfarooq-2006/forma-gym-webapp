import { queryPg, withPgTransaction } from '@/db/postgres';
import { AppError } from '@/lib/errors';
import type { CreateStaffInput, UpdateStaffInput } from '@/lib/validators/staff.schema';
import type { StaffDTO, StaffRole } from '@/types/gym';
import type { IStaffRepo } from '@/repos/types';
import { parsePgIntId } from '@/repos/sql/auth.sql.repo';

interface StaffRow {
  person_id: number;
  full_name: string;
  email: string;
  cnic: string;
  date_of_birth: string;
  phones: string[] | null;
  hire_date: string;
  base_salary: string | number;
  staff_role: StaffRole;
  specialization: string | null;
  hourly_rate: string | number | null;
  certifications: Array<{ name: string; issuedYear: number }> | null;
  shift_timing: 'MORNING' | 'EVENING' | 'NIGHT' | null;
  desk_number: string | null;
  managed_zone: string | null;
  budget_limit: string | number | null;
  is_also_member: boolean;
  employee_discount_pct: number | null;
}

function mapStaff(row: StaffRow): StaffDTO {
  return {
    id: String(row.person_id),
    fullName: row.full_name,
    email: row.email,
    cnic: row.cnic,
    dateOfBirth: row.date_of_birth,
    phones: Array.isArray(row.phones) ? row.phones : [],
    hireDate: row.hire_date,
    baseSalary: Number(row.base_salary),
    staffRole: row.staff_role,
    specialization: row.specialization ?? null,
    hourlyRate: row.hourly_rate !== null && row.hourly_rate !== undefined ? Number(row.hourly_rate) : null,
    certifications: Array.isArray(row.certifications) ? row.certifications : [],
    shiftTiming: row.shift_timing ?? null,
    deskNumber: row.desk_number ?? null,
    managedZone: row.managed_zone ?? null,
    budgetLimit: row.budget_limit !== null && row.budget_limit !== undefined ? Number(row.budget_limit) : null,
    isAlsoMember: Boolean(row.is_also_member),
    employeeDiscountPct:
      row.employee_discount_pct !== null && row.employee_discount_pct !== undefined
        ? Number(row.employee_discount_pct)
        : null,
  };
}

const STAFF_SELECT_SQL = `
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
    TO_CHAR(s.hire_date, 'YYYY-MM-DD') AS hire_date,
    s.base_salary,
    s.staff_role,
    t.specialization,
    t.hourly_rate,
    COALESCE(
      (SELECT JSON_AGG(
         JSON_BUILD_OBJECT('name', tc.certification_name, 'issuedYear', tc.issued_year)
         ORDER BY tc.issued_year DESC, tc.certification_name ASC
       )
       FROM trainer_certifications tc WHERE tc.trainer_id = t.person_id),
      '[]'::JSON
    ) AS certifications,
    r.shift_timing,
    r.desk_number,
    fm.managed_zone,
    fm.budget_limit,
    (m.person_id IS NOT NULL) AS is_also_member,
    sm.employee_discount_pct
  FROM staff s
  JOIN persons p ON p.person_id = s.person_id
  LEFT JOIN trainers t ON t.person_id = s.person_id
  LEFT JOIN receptionists r ON r.person_id = s.person_id
  LEFT JOIN facility_managers fm ON fm.person_id = s.person_id
  LEFT JOIN members m ON m.person_id = s.person_id
  LEFT JOIN staff_members sm ON sm.person_id = s.person_id
`;

export class SqlStaffRepo implements IStaffRepo {
  async list(filters?: { role?: StaffRole | string }): Promise<StaffDTO[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters?.role && filters.role !== 'ALL') {
      conditions.push(`s.staff_role = $1`);
      params.push(filters.role);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await queryPg<StaffRow>(
      `${STAFF_SELECT_SQL} ${where} ORDER BY p.person_id DESC`,
      params
    );
    return res.rows.map(mapStaff);
  }

  async getById(id: string): Promise<StaffDTO | null> {
    const personId = parsePgIntId(id, 'staffId');
    const res = await queryPg<StaffRow>(
      `${STAFF_SELECT_SQL} WHERE s.person_id = $1`,
      [personId]
    );
    return res.rows[0] ? mapStaff(res.rows[0]) : null;
  }

  async create(input: CreateStaffInput): Promise<StaffDTO> {
    const createdId = await withPgTransaction(async (client) => {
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
        `INSERT INTO staff (person_id, hire_date, base_salary, staff_role)
         VALUES ($1, COALESCE($2::date, CURRENT_DATE), $3, $4)`,
        [personId, input.hireDate ?? null, input.baseSalary, input.staffRole]
      );

      if (input.staffRole === 'TRAINER') {
        await client.query(
          `INSERT INTO trainers (person_id, staff_role, specialization, hourly_rate)
           VALUES ($1, 'TRAINER', $2, $3)`,
          [personId, input.specialization!, input.hourlyRate!]
        );
        for (const cert of input.certifications ?? []) {
          await client.query(
            `INSERT INTO trainer_certifications (trainer_id, certification_name, issued_year)
             VALUES ($1, $2, $3)`,
            [personId, cert.name, cert.issuedYear]
          );
        }
      } else if (input.staffRole === 'RECEPTIONIST') {
        await client.query(
          `INSERT INTO receptionists (person_id, staff_role, shift_timing, desk_number)
           VALUES ($1, 'RECEPTIONIST', $2, $3)`,
          [personId, input.shiftTiming!, input.deskNumber!]
        );
      } else if (input.staffRole === 'FACILITY_MANAGER') {
        await client.query(
          `INSERT INTO facility_managers (person_id, staff_role, managed_zone, budget_limit)
           VALUES ($1, 'FACILITY_MANAGER', $2, $3)`,
          [personId, input.managedZone!, input.budgetLimit!]
        );
      }

      if (input.isAlsoMember) {
        const planId = parsePgIntId(input.planId!, 'planId');
        const planCheck = await client.query(
          'SELECT 1 FROM membership_plans WHERE plan_id = $1',
          [planId]
        );
        if (planCheck.rowCount === 0) {
          throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${input.planId} not found.`);
        }

        let managerId: number | null = null;
        if (input.approvedByManagerId) {
          managerId = parsePgIntId(input.approvedByManagerId, 'approvedByManagerId');
          const mgrCheck = await client.query(
            'SELECT 1 FROM facility_managers WHERE person_id = $1',
            [managerId]
          );
          if (mgrCheck.rowCount === 0) {
            throw new AppError(
              404,
              'MANAGER_NOT_FOUND',
              `Approving facility manager ${input.approvedByManagerId} not found.`
            );
          }
        }

        await client.query(
          `INSERT INTO members (person_id, plan_id, join_date, membership_status)
           VALUES ($1, $2, CURRENT_DATE, 'ACTIVE')`,
          [personId, planId]
        );
        await client.query(
          `INSERT INTO payers (payer_type, member_id, sponsor_id)
           VALUES ('MEMBER', $1, NULL)`,
          [personId]
        );
        await client.query(
          `INSERT INTO staff_members (person_id, employee_discount_pct, approved_by_manager_id)
           VALUES ($1, $2, $3)`,
          [personId, input.employeeDiscountPct ?? 25, managerId]
        );
      }

      return personId;
    });

    return (await this.getById(String(createdId)))!;
  }

  async update(id: string, input: UpdateStaffInput): Promise<StaffDTO> {
    const personId = parsePgIntId(id, 'staffId');

    await withPgTransaction(async (client) => {
      const existingRes = await client.query<{ staff_role: StaffRole }>(
        'SELECT staff_role FROM staff WHERE person_id = $1',
        [personId]
      );
      if (!existingRes.rows[0]) {
        throw new AppError(404, 'STAFF_NOT_FOUND', `Staff member ${id} not found.`);
      }

      const currentRole = existingRes.rows[0].staff_role;
      if (input.staffRole !== undefined && input.staffRole !== currentRole) {
        throw new AppError(
          409,
          'DISJOINT_ROLE_IMMUTABLE',
          `Cannot mutate disjoint staffRole from ${currentRole} to ${input.staffRole} in-place.`
        );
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

      const staffSets: string[] = [];
      const staffValues: unknown[] = [];
      let sIdx = 1;
      if (input.hireDate !== undefined) {
        staffSets.push(`hire_date = $${sIdx++}::date`);
        staffValues.push(input.hireDate);
      }
      if (input.baseSalary !== undefined) {
        staffSets.push(`base_salary = $${sIdx++}`);
        staffValues.push(input.baseSalary);
      }
      if (staffSets.length > 0) {
        staffValues.push(personId);
        await client.query(
          `UPDATE staff SET ${staffSets.join(', ')} WHERE person_id = $${sIdx}`,
          staffValues
        );
      }

      if (currentRole === 'TRAINER') {
        const tSets: string[] = [];
        const tVals: unknown[] = [];
        let tIdx = 1;
        if (input.specialization !== undefined && input.specialization !== null) {
          tSets.push(`specialization = $${tIdx++}`);
          tVals.push(input.specialization);
        }
        if (input.hourlyRate !== undefined && input.hourlyRate !== null) {
          tSets.push(`hourly_rate = $${tIdx++}`);
          tVals.push(input.hourlyRate);
        }
        if (tSets.length > 0) {
          tVals.push(personId);
          await client.query(
            `UPDATE trainers SET ${tSets.join(', ')} WHERE person_id = $${tIdx}`,
            tVals
          );
        }
        if (input.certifications !== undefined) {
          await client.query('DELETE FROM trainer_certifications WHERE trainer_id = $1', [personId]);
          for (const cert of input.certifications) {
            await client.query(
              `INSERT INTO trainer_certifications (trainer_id, certification_name, issued_year)
               VALUES ($1, $2, $3)`,
              [personId, cert.name, cert.issuedYear]
            );
          }
        }
      } else if (currentRole === 'RECEPTIONIST') {
        const rSets: string[] = [];
        const rVals: unknown[] = [];
        let rIdx = 1;
        if (input.shiftTiming !== undefined && input.shiftTiming !== null) {
          rSets.push(`shift_timing = $${rIdx++}`);
          rVals.push(input.shiftTiming);
        }
        if (input.deskNumber !== undefined && input.deskNumber !== null) {
          rSets.push(`desk_number = $${rIdx++}`);
          rVals.push(input.deskNumber);
        }
        if (rSets.length > 0) {
          rVals.push(personId);
          await client.query(
            `UPDATE receptionists SET ${rSets.join(', ')} WHERE person_id = $${rIdx}`,
            rVals
          );
        }
      } else if (currentRole === 'FACILITY_MANAGER') {
        const fSets: string[] = [];
        const fVals: unknown[] = [];
        let fIdx = 1;
        if (input.managedZone !== undefined && input.managedZone !== null) {
          fSets.push(`managed_zone = $${fIdx++}`);
          fVals.push(input.managedZone);
        }
        if (input.budgetLimit !== undefined && input.budgetLimit !== null) {
          fSets.push(`budget_limit = $${fIdx++}`);
          fVals.push(input.budgetLimit);
        }
        if (fSets.length > 0) {
          fVals.push(personId);
          await client.query(
            `UPDATE facility_managers SET ${fSets.join(', ')} WHERE person_id = $${fIdx}`,
            fVals
          );
        }
      }

      if (input.isAlsoMember !== undefined || input.employeeDiscountPct !== undefined) {
        const memberExists = await client.query(
          'SELECT 1 FROM members WHERE person_id = $1',
          [personId]
        );
        const alreadyMember = (memberExists.rowCount ?? 0) > 0;

        if (input.isAlsoMember === true && !alreadyMember) {
          if (!input.planId) {
            throw new AppError(
              400,
              'PLAN_REQUIRED',
              'planId is required when enabling isAlsoMember.'
            );
          }
          const planId = parsePgIntId(input.planId, 'planId');
          await client.query(
            `INSERT INTO members (person_id, plan_id, join_date, membership_status)
             VALUES ($1, $2, CURRENT_DATE, 'ACTIVE')`,
            [personId, planId]
          );
          await client.query(
            `INSERT INTO payers (payer_type, member_id, sponsor_id)
             VALUES ('MEMBER', $1, NULL)
             ON CONFLICT (member_id) DO NOTHING`,
            [personId]
          );
          await client.query(
            `INSERT INTO staff_members (person_id, employee_discount_pct, approved_by_manager_id)
             VALUES ($1, $2, NULL)`,
            [personId, input.employeeDiscountPct ?? 25]
          );
        } else if (input.isAlsoMember === false && alreadyMember) {
          await client.query(
            'UPDATE lockers SET assigned_member_id = NULL WHERE assigned_member_id = $1',
            [personId]
          );
          await client.query('DELETE FROM payers WHERE member_id = $1', [personId]);
          await client.query('DELETE FROM members WHERE person_id = $1', [personId]);
        } else if (
          alreadyMember &&
          input.employeeDiscountPct !== undefined &&
          input.employeeDiscountPct !== null
        ) {
          await client.query(
            `INSERT INTO staff_members (person_id, employee_discount_pct)
             VALUES ($1, $2)
             ON CONFLICT (person_id) DO UPDATE SET employee_discount_pct = EXCLUDED.employee_discount_pct`,
            [personId, input.employeeDiscountPct]
          );
        }
      }
    });

    return (await this.getById(id))!;
  }

  async delete(id: string): Promise<void> {
    const personId = parsePgIntId(id, 'staffId');

    await withPgTransaction(async (client) => {
      const existing = await client.query(
        'SELECT 1 FROM staff WHERE person_id = $1',
        [personId]
      );
      if (existing.rowCount === 0) {
        throw new AppError(404, 'STAFF_NOT_FOUND', `Staff member ${id} not found.`);
      }

      const classCheck = await client.query<{ cnt: number }>(
        'SELECT COUNT(*)::INT AS cnt FROM workout_classes WHERE trainer_id = $1',
        [personId]
      );
      if (classCheck.rows[0].cnt > 0) {
        throw new AppError(
          409,
          'TRAINER_HAS_CLASSES',
          `Cannot delete staff member ${id}: assigned as instructor to ${classCheck.rows[0].cnt} workout class(es).`
        );
      }

      const memberCheck = await client.query(
        'SELECT 1 FROM members WHERE person_id = $1',
        [personId]
      );
      if ((memberCheck.rowCount ?? 0) > 0) {
        await client.query('DELETE FROM staff WHERE person_id = $1', [personId]);
      } else {
        await client.query('DELETE FROM persons WHERE person_id = $1', [personId]);
      }
    });
  }
}
