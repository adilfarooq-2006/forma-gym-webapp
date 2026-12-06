import { queryPg } from '@/db/postgres';
import { AppError } from '@/lib/errors';
import type { CreatePlanInput, UpdatePlanInput } from '@/lib/validators/plan.schema';
import type { MembershipPlanDTO } from '@/types/gym';
import type { IPlansRepo } from '@/repos/types';
import { parsePgIntId } from '@/repos/sql/auth.sql.repo';

interface PlanRow {
  plan_id: number;
  plan_name: string;
  duration_months: number;
  monthly_fee: string | number;
  includes_classes: boolean;
  description: string | null;
}

function mapPlan(row: PlanRow): MembershipPlanDTO {
  return {
    id: String(row.plan_id),
    planName: row.plan_name,
    durationMonths: Number(row.duration_months),
    monthlyFee: Number(row.monthly_fee),
    includesClasses: Boolean(row.includes_classes),
    ...(row.description !== null ? { description: row.description } : {}),
  };
}

export class SqlPlansRepo implements IPlansRepo {
  async list(): Promise<MembershipPlanDTO[]> {
    const res = await queryPg<PlanRow>(
      `SELECT plan_id, plan_name, duration_months, monthly_fee, includes_classes, description
       FROM membership_plans
       ORDER BY monthly_fee ASC, plan_id ASC`
    );
    return res.rows.map(mapPlan);
  }

  async getById(id: string): Promise<MembershipPlanDTO | null> {
    const planId = parsePgIntId(id, 'planId');
    const res = await queryPg<PlanRow>(
      `SELECT plan_id, plan_name, duration_months, monthly_fee, includes_classes, description
       FROM membership_plans
       WHERE plan_id = $1`,
      [planId]
    );
    return res.rows[0] ? mapPlan(res.rows[0]) : null;
  }

  async create(input: CreatePlanInput): Promise<MembershipPlanDTO> {
    const res = await queryPg<PlanRow>(
      `INSERT INTO membership_plans (plan_name, duration_months, monthly_fee, includes_classes, description)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING plan_id, plan_name, duration_months, monthly_fee, includes_classes, description`,
      [
        input.planName,
        input.durationMonths,
        input.monthlyFee,
        input.includesClasses,
        input.description ?? null,
      ]
    );
    return mapPlan(res.rows[0]);
  }

  async update(id: string, input: UpdatePlanInput): Promise<MembershipPlanDTO> {
    const planId = parsePgIntId(id, 'planId');
    const sets: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (input.planName !== undefined) {
      sets.push(`plan_name = $${idx++}`);
      values.push(input.planName);
    }
    if (input.durationMonths !== undefined) {
      sets.push(`duration_months = $${idx++}`);
      values.push(input.durationMonths);
    }
    if (input.monthlyFee !== undefined) {
      sets.push(`monthly_fee = $${idx++}`);
      values.push(input.monthlyFee);
    }
    if (input.includesClasses !== undefined) {
      sets.push(`includes_classes = $${idx++}`);
      values.push(input.includesClasses);
    }
    if (input.description !== undefined) {
      sets.push(`description = $${idx++}`);
      values.push(input.description);
    }

    values.push(planId);
    const res = await queryPg<PlanRow>(
      `UPDATE membership_plans
       SET ${sets.join(', ')}
       WHERE plan_id = $${idx}
       RETURNING plan_id, plan_name, duration_months, monthly_fee, includes_classes, description`,
      values
    );

    if (!res.rows[0]) {
      throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${id} not found.`);
    }
    return mapPlan(res.rows[0]);
  }

  async delete(id: string): Promise<void> {
    const planId = parsePgIntId(id, 'planId');

    const refCheck = await queryPg<{ member_count: number; payment_count: number }>(
      `SELECT
        (SELECT COUNT(*)::INT FROM members WHERE plan_id = $1) AS member_count,
        (SELECT COUNT(*)::INT FROM payments WHERE plan_id = $1) AS payment_count`,
      [planId]
    );

    const { member_count, payment_count } = refCheck.rows[0];
    if (member_count > 0 || payment_count > 0) {
      throw new AppError(
        409,
        'PLAN_IN_USE',
        `Cannot delete plan ${id}: referenced by ${member_count} member(s) and ${payment_count} payment(s).`
      );
    }

    const res = await queryPg('DELETE FROM membership_plans WHERE plan_id = $1', [planId]);
    if (res.rowCount === 0) {
      throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${id} not found.`);
    }
  }
}
