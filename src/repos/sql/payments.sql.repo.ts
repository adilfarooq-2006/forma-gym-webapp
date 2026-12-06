import { queryPg, withPgTransaction } from '@/db/postgres';
import { AppError } from '@/lib/errors';
import type {
  CreatePaymentInput,
  CreateSponsorInput,
  GenerateMonthlyFeesInput,
  UpdatePaymentInput,
  UpdateSponsorInput,
} from '@/lib/validators/payment.schema';
import type {
  CorporateSponsorDTO,
  GenerateMonthlyFeesResultDTO,
  PayerType,
  PaymentDTO,
  PaymentMethod,
  PaymentStatus,
} from '@/types/gym';
import type { IPaymentsRepo } from '@/repos/types';
import { parsePgIntId } from '@/repos/sql/auth.sql.repo';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

interface SponsorRow {
  sponsor_id: number;
  company_name: string;
  contact_email: string;
  contact_phone: string;
  tax_id: string;
}

interface PaymentRow {
  payment_id: number;
  payer_id: number;
  payer_type: PayerType;
  member_id: number | null;
  sponsor_id: number | null;
  payer_display_name: string;
  plan_id: number;
  plan_name: string;
  billing_month: number;
  billing_year: number;
  amount: string | number;
  payment_date: Date | string;
  payment_method: PaymentMethod | null;
  status: PaymentStatus;
}

function mapSponsor(row: SponsorRow): CorporateSponsorDTO {
  return {
    id: String(row.sponsor_id),
    companyName: row.company_name,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    taxId: row.tax_id,
  };
}

function mapPayment(row: PaymentRow): PaymentDTO {
  return {
    id: String(row.payment_id),
    payerId: String(row.payer_id),
    payerType: row.payer_type,
    payerDisplayName: row.payer_display_name,
    memberId: row.member_id !== null ? String(row.member_id) : null,
    sponsorId: row.sponsor_id !== null ? String(row.sponsor_id) : null,
    planId: String(row.plan_id),
    planName: row.plan_name,
    billingMonth: Number(row.billing_month),
    billingYear: Number(row.billing_year),
    amount: Number(row.amount),
    paymentDate:
      row.payment_date instanceof Date
        ? row.payment_date.toISOString()
        : new Date(row.payment_date).toISOString(),
    paymentMethod: row.payment_method ?? null,
    status: row.status,
  };
}

const PAYMENT_SELECT_SQL = `
  SELECT
    pay.payment_id,
    pay.payer_id,
    py.payer_type,
    py.member_id,
    py.sponsor_id,
    COALESCE(p.full_name, cs.company_name) AS payer_display_name,
    pay.plan_id,
    pl.plan_name,
    pay.billing_month,
    pay.billing_year,
    pay.amount,
    pay.payment_date,
    pay.payment_method,
    pay.status
  FROM payments pay
  JOIN payers py ON py.payer_id = pay.payer_id
  JOIN membership_plans pl ON pl.plan_id = pay.plan_id
  LEFT JOIN persons p ON p.person_id = py.member_id
  LEFT JOIN corporate_sponsors cs ON cs.sponsor_id = py.sponsor_id
`;

export class SqlPaymentsRepo implements IPaymentsRepo {
  async listSponsors(): Promise<CorporateSponsorDTO[]> {
    const res = await queryPg<SponsorRow>(
      `SELECT sponsor_id, company_name, contact_email, contact_phone, tax_id
       FROM corporate_sponsors
       ORDER BY company_name ASC`
    );
    return res.rows.map(mapSponsor);
  }

  async getSponsorById(id: string): Promise<CorporateSponsorDTO | null> {
    const sponsorId = parsePgIntId(id, 'sponsorId');
    const res = await queryPg<SponsorRow>(
      `SELECT sponsor_id, company_name, contact_email, contact_phone, tax_id
       FROM corporate_sponsors WHERE sponsor_id = $1`,
      [sponsorId]
    );
    return res.rows[0] ? mapSponsor(res.rows[0]) : null;
  }

  async createSponsor(input: CreateSponsorInput): Promise<CorporateSponsorDTO> {
    const sponsor = await withPgTransaction(async (client) => {
      const res = await client.query<SponsorRow>(
        `INSERT INTO corporate_sponsors (company_name, contact_email, contact_phone, tax_id)
         VALUES ($1, $2, $3, $4)
         RETURNING sponsor_id, company_name, contact_email, contact_phone, tax_id`,
        [input.companyName, input.contactEmail, input.contactPhone, input.taxId]
      );
      const row = res.rows[0];
      await client.query(
        `INSERT INTO payers (payer_type, member_id, sponsor_id)
         VALUES ('CORPORATE_SPONSOR', NULL, $1)`,
        [row.sponsor_id]
      );
      return mapSponsor(row);
    });
    return sponsor;
  }

  async updateSponsor(id: string, input: UpdateSponsorInput): Promise<CorporateSponsorDTO> {
    const sponsorId = parsePgIntId(id, 'sponsorId');
    const sets: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (input.companyName !== undefined) {
      sets.push(`company_name = $${idx++}`);
      values.push(input.companyName);
    }
    if (input.contactEmail !== undefined) {
      sets.push(`contact_email = $${idx++}`);
      values.push(input.contactEmail);
    }
    if (input.contactPhone !== undefined) {
      sets.push(`contact_phone = $${idx++}`);
      values.push(input.contactPhone);
    }
    if (input.taxId !== undefined) {
      sets.push(`tax_id = $${idx++}`);
      values.push(input.taxId);
    }

    values.push(sponsorId);
    const res = await queryPg<SponsorRow>(
      `UPDATE corporate_sponsors SET ${sets.join(', ')}
       WHERE sponsor_id = $${idx}
       RETURNING sponsor_id, company_name, contact_email, contact_phone, tax_id`,
      values
    );
    if (!res.rows[0]) {
      throw new AppError(404, 'SPONSOR_NOT_FOUND', `Corporate sponsor ${id} not found.`);
    }
    return mapSponsor(res.rows[0]);
  }

  async deleteSponsor(id: string): Promise<void> {
    const sponsorId = parsePgIntId(id, 'sponsorId');
    const res = await queryPg('DELETE FROM corporate_sponsors WHERE sponsor_id = $1', [sponsorId]);
    if (res.rowCount === 0) {
      throw new AppError(404, 'SPONSOR_NOT_FOUND', `Corporate sponsor ${id} not found.`);
    }
  }

  async listPayments(filters?: {
    month?: number;
    year?: number;
    status?: string;
  }): Promise<PaymentDTO[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    let idx = 1;

    if (filters?.month !== undefined) {
      conditions.push(`pay.billing_month = $${idx++}`);
      params.push(filters.month);
    }
    if (filters?.year !== undefined) {
      conditions.push(`pay.billing_year = $${idx++}`);
      params.push(filters.year);
    }
    if (filters?.status && filters.status !== 'ALL') {
      conditions.push(`pay.status = $${idx++}`);
      params.push(filters.status);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await queryPg<PaymentRow>(
      `${PAYMENT_SELECT_SQL} ${where} ORDER BY pay.billing_year DESC, pay.billing_month DESC, pay.payment_id DESC`,
      params
    );
    return res.rows.map(mapPayment);
  }

  async getPaymentById(id: string): Promise<PaymentDTO | null> {
    const paymentId = parsePgIntId(id, 'paymentId');
    const res = await queryPg<PaymentRow>(
      `${PAYMENT_SELECT_SQL} WHERE pay.payment_id = $1`,
      [paymentId]
    );
    return res.rows[0] ? mapPayment(res.rows[0]) : null;
  }

  async createPayment(input: CreatePaymentInput): Promise<PaymentDTO> {
    const entityId = parsePgIntId(input.payerEntityId, 'payerEntityId');
    const planId = parsePgIntId(input.planId, 'planId');

    const planCheck = await queryPg('SELECT 1 FROM membership_plans WHERE plan_id = $1', [planId]);
    if (planCheck.rowCount === 0) {
      throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${input.planId} not found.`);
    }

    const payerRes =
      input.payerType === 'MEMBER'
        ? await queryPg<{ payer_id: number }>(
            `SELECT payer_id FROM payers WHERE payer_type = 'MEMBER' AND member_id = $1`,
            [entityId]
          )
        : await queryPg<{ payer_id: number }>(
            `SELECT payer_id FROM payers WHERE payer_type = 'CORPORATE_SPONSOR' AND sponsor_id = $1`,
            [entityId]
          );

    if (!payerRes.rows[0]) {
      throw new AppError(
        404,
        'PAYER_NOT_FOUND',
        `${input.payerType} ${input.payerEntityId} not found in payers.`
      );
    }

    const dup = await queryPg(
      `SELECT 1 FROM payments WHERE payer_id = $1 AND billing_month = $2 AND billing_year = $3`,
      [payerRes.rows[0].payer_id, input.billingMonth, input.billingYear]
    );
    if ((dup.rowCount ?? 0) > 0) {
      const label = `${MONTH_NAMES[input.billingMonth - 1]} ${input.billingYear}`;
      throw new AppError(
        409,
        'DUPLICATE_BILLING_PERIOD',
        `A fee record for this payer already exists for ${label} (unique constraint).`
      );
    }

    const res = await queryPg<{ payment_id: number }>(
      `INSERT INTO payments (payer_id, plan_id, billing_month, billing_year, amount, payment_method, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING payment_id`,
      [
        payerRes.rows[0].payer_id,
        planId,
        input.billingMonth,
        input.billingYear,
        input.amount,
        input.paymentMethod,
        input.status,
      ]
    );

    return (await this.getPaymentById(String(res.rows[0].payment_id)))!;
  }

  async generateMonthlyFees(
    input: GenerateMonthlyFeesInput
  ): Promise<GenerateMonthlyFeesResultDTO> {
    const { billingMonth, billingYear } = input;
    const periodLabel = `${MONTH_NAMES[billingMonth - 1]} ${billingYear}`;

    const generatedIds = await withPgTransaction(async (client) => {
      const activeMembersRes = await client.query<{
        payer_id: number;
        plan_id: number;
        monthly_fee: string | number;
        employee_discount_pct: number | null;
      }>(
        `SELECT
           py.payer_id,
           m.plan_id,
           pl.monthly_fee,
           sm.employee_discount_pct
         FROM members m
         JOIN payers py ON py.member_id = m.person_id AND py.payer_type = 'MEMBER'
         JOIN membership_plans pl ON pl.plan_id = m.plan_id
         LEFT JOIN staff_members sm ON sm.person_id = m.person_id
         WHERE m.membership_status = 'ACTIVE'
         ORDER BY m.person_id ASC`
      );

      if (activeMembersRes.rows.length === 0) {
        throw new AppError(
          400,
          'NO_ACTIVE_MEMBERS',
          'No active members found to generate monthly fees.'
        );
      }

      const existingCheck = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::INT AS cnt
         FROM payments pay
         JOIN payers py ON py.payer_id = pay.payer_id
         WHERE py.payer_type = 'MEMBER'
           AND pay.billing_month = $1
           AND pay.billing_year = $2`,
        [billingMonth, billingYear]
      );

      if (existingCheck.rows[0].cnt > 0) {
        throw new AppError(
          409,
          'DUPLICATE_BILLING_PERIOD',
          `Monthly fees for ${periodLabel} have already been generated (unique constraint prevents duplicate fees for the same month).`
        );
      }

      const ids: number[] = [];
      for (const row of activeMembersRes.rows) {
        const baseFee = Number(row.monthly_fee);
        const discount = row.employee_discount_pct ? Number(row.employee_discount_pct) : 0;
        const netFee = Math.max(1, Math.round(baseFee * (1 - discount / 100) * 100) / 100);

        const inserted = await client.query<{ payment_id: number }>(
          `INSERT INTO payments (payer_id, plan_id, billing_month, billing_year, amount, payment_method, status)
           VALUES ($1, $2, $3, $4, $5, NULL, 'UNPAID')
           RETURNING payment_id`,
          [row.payer_id, row.plan_id, billingMonth, billingYear, netFee]
        );
        ids.push(inserted.rows[0].payment_id);
      }
      return ids;
    });

    const paymentsRes = await queryPg<PaymentRow>(
      `${PAYMENT_SELECT_SQL} WHERE pay.payment_id = ANY($1::INT[]) ORDER BY pay.payment_id ASC`,
      [generatedIds]
    );
    const payments = paymentsRes.rows.map(mapPayment);
    const totalAmount = payments.reduce((sum, p) => sum + p.amount, 0);

    return {
      billingMonth,
      billingYear,
      generatedCount: payments.length,
      totalAmount,
      payments,
    };
  }

  async updatePayment(id: string, input: UpdatePaymentInput): Promise<PaymentDTO> {
    const paymentId = parsePgIntId(id, 'paymentId');
    const existing = await this.getPaymentById(id);
    if (!existing) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', `Payment ${id} not found.`);
    }

    const nextStatus = input.status ?? existing.status;
    let nextMethod: PaymentMethod | null =
      input.paymentMethod !== undefined ? input.paymentMethod : existing.paymentMethod;

    if (nextStatus === 'UNPAID') {
      nextMethod = null;
    } else if (nextStatus === 'PAID' && !nextMethod) {
      throw new AppError(
        400,
        'PAYMENT_METHOD_REQUIRED',
        'Select a payment method (CASH, CARD, BANK_TRANSFER, or RAAST) when marking a payment PAID.'
      );
    }

    const sets: string[] = [`status = $1`, `payment_method = $2`];
    const values: unknown[] = [nextStatus, nextMethod];
    let idx = 3;

    if (input.amount !== undefined) {
      sets.push(`amount = $${idx++}`);
      values.push(input.amount);
    }
    if (nextStatus === 'PAID' && existing.status !== 'PAID') {
      sets.push(`payment_date = NOW()`);
    }

    values.push(paymentId);
    await queryPg(
      `UPDATE payments SET ${sets.join(', ')} WHERE payment_id = $${idx}`,
      values
    );

    return (await this.getPaymentById(id))!;
  }

  async deletePayment(id: string): Promise<void> {
    const paymentId = parsePgIntId(id, 'paymentId');
    const res = await queryPg('DELETE FROM payments WHERE payment_id = $1', [paymentId]);
    if (res.rowCount === 0) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', `Payment ${id} not found.`);
    }
  }
}
