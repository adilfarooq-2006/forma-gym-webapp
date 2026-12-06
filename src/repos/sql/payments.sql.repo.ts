import { queryPg, withPgTransaction } from '@/db/postgres';
import { AppError } from '@/lib/errors';
import type {
  CreatePaymentInput,
  CreateSponsorInput,
  UpdatePaymentInput,
  UpdateSponsorInput,
} from '@/lib/validators/payment.schema';
import type { CorporateSponsorDTO, PayerType, PaymentDTO } from '@/types/gym';
import type { IPaymentsRepo } from '@/repos/types';
import { parsePgIntId } from '@/repos/sql/auth.sql.repo';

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
  amount: string | number;
  payment_date: Date | string;
  payment_method: 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'RAAST';
  status: 'PAID' | 'PENDING' | 'REFUNDED';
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
    amount: Number(row.amount),
    paymentDate:
      row.payment_date instanceof Date
        ? row.payment_date.toISOString()
        : new Date(row.payment_date).toISOString(),
    paymentMethod: row.payment_method,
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

  async listPayments(): Promise<PaymentDTO[]> {
    const res = await queryPg<PaymentRow>(
      `${PAYMENT_SELECT_SQL} ORDER BY pay.payment_date DESC, pay.payment_id DESC`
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

    const res = await queryPg<{ payment_id: number }>(
      `INSERT INTO payments (payer_id, plan_id, amount, payment_method, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING payment_id`,
      [payerRes.rows[0].payer_id, planId, input.amount, input.paymentMethod, input.status]
    );

    return (await this.getPaymentById(String(res.rows[0].payment_id)))!;
  }

  async updatePayment(id: string, input: UpdatePaymentInput): Promise<PaymentDTO> {
    const paymentId = parsePgIntId(id, 'paymentId');
    const sets: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (input.status !== undefined) {
      sets.push(`status = $${idx++}`);
      values.push(input.status);
    }
    if (input.paymentMethod !== undefined) {
      sets.push(`payment_method = $${idx++}`);
      values.push(input.paymentMethod);
    }
    if (input.amount !== undefined) {
      sets.push(`amount = $${idx++}`);
      values.push(input.amount);
    }

    values.push(paymentId);
    const res = await queryPg(
      `UPDATE payments SET ${sets.join(', ')} WHERE payment_id = $${idx}`,
      values
    );
    if (res.rowCount === 0) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', `Payment ${id} not found.`);
    }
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
