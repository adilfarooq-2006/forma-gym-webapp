import type { ObjectId } from 'mongodb';
import { getMongoDb, toObjectId } from '@/db/mongo';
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

interface SponsorDoc {
  _id: ObjectId;
  company_name: string;
  contact_email: string;
  contact_phone: string;
  tax_id: string;
}

interface PaymentAggDoc {
  _id: ObjectId;
  payer_type: PayerType;
  payer_ref_id: ObjectId;
  plan_id: ObjectId;
  billing_month: number;
  billing_year: number;
  amount: number;
  payment_date: Date;
  payment_method: PaymentMethod | null;
  status: PaymentStatus;
  payer_display_name?: string;
  plan_name?: string;
}

function mapSponsor(doc: SponsorDoc): CorporateSponsorDTO {
  return {
    id: doc._id.toHexString(),
    companyName: doc.company_name,
    contactEmail: doc.contact_email,
    contactPhone: doc.contact_phone,
    taxId: doc.tax_id,
  };
}

function mapPayment(doc: PaymentAggDoc): PaymentDTO {
  const refId = doc.payer_ref_id.toHexString();
  return {
    id: doc._id.toHexString(),
    payerId: refId,
    payerType: doc.payer_type,
    payerDisplayName: doc.payer_display_name,
    memberId: doc.payer_type === 'MEMBER' ? refId : null,
    sponsorId: doc.payer_type === 'CORPORATE_SPONSOR' ? refId : null,
    planId: doc.plan_id.toHexString(),
    planName: doc.plan_name,
    billingMonth: Number(doc.billing_month),
    billingYear: Number(doc.billing_year),
    amount: Number(doc.amount),
    paymentDate: new Date(doc.payment_date).toISOString(),
    paymentMethod: doc.payment_method ?? null,
    status: doc.status,
  };
}

const PAYMENT_LOOKUP_STAGES = [
  {
    $lookup: {
      from: 'membership_plans',
      localField: 'plan_id',
      foreignField: '_id',
      as: 'planDoc',
    },
  },
  {
    $lookup: {
      from: 'persons',
      localField: 'payer_ref_id',
      foreignField: '_id',
      as: 'memberDoc',
    },
  },
  {
    $lookup: {
      from: 'corporate_sponsors',
      localField: 'payer_ref_id',
      foreignField: '_id',
      as: 'sponsorDoc',
    },
  },
  {
    $addFields: {
      plan_name: { $arrayElemAt: ['$planDoc.plan_name', 0] },
      payer_display_name: {
        $cond: [
          { $eq: ['$payer_type', 'MEMBER'] },
          { $arrayElemAt: ['$memberDoc.full_name', 0] },
          { $arrayElemAt: ['$sponsorDoc.company_name', 0] },
        ],
      },
    },
  },
  { $project: { planDoc: 0, memberDoc: 0, sponsorDoc: 0 } },
];

export class MongoPaymentsRepo implements IPaymentsRepo {
  async listSponsors(): Promise<CorporateSponsorDTO[]> {
    const db = await getMongoDb();
    const docs = await db
      .collection<SponsorDoc>('corporate_sponsors')
      .find()
      .sort({ company_name: 1 })
      .toArray();
    return docs.map(mapSponsor);
  }

  async getSponsorById(id: string): Promise<CorporateSponsorDTO | null> {
    const db = await getMongoDb();
    const doc = await db
      .collection<SponsorDoc>('corporate_sponsors')
      .findOne({ _id: toObjectId(id, 'sponsorId') });
    return doc ? mapSponsor(doc) : null;
  }

  async createSponsor(input: CreateSponsorInput): Promise<CorporateSponsorDTO> {
    const db = await getMongoDb();
    const res = await db.collection('corporate_sponsors').insertOne({
      company_name: input.companyName,
      contact_email: input.contactEmail,
      contact_phone: input.contactPhone,
      tax_id: input.taxId,
    });
    return (await this.getSponsorById(res.insertedId.toHexString()))!;
  }

  async updateSponsor(id: string, input: UpdateSponsorInput): Promise<CorporateSponsorDTO> {
    const db = await getMongoDb();
    const sponsorOid = toObjectId(id, 'sponsorId');
    const setFields: Record<string, unknown> = {};

    if (input.companyName !== undefined) setFields.company_name = input.companyName;
    if (input.contactEmail !== undefined) setFields.contact_email = input.contactEmail;
    if (input.contactPhone !== undefined) setFields.contact_phone = input.contactPhone;
    if (input.taxId !== undefined) setFields.tax_id = input.taxId;

    const updated = await db
      .collection<SponsorDoc>('corporate_sponsors')
      .findOneAndUpdate(
        { _id: sponsorOid },
        { $set: setFields },
        { returnDocument: 'after' }
      );
    if (!updated) {
      throw new AppError(404, 'SPONSOR_NOT_FOUND', `Corporate sponsor ${id} not found.`);
    }
    return mapSponsor(updated);
  }

  async deleteSponsor(id: string): Promise<void> {
    const db = await getMongoDb();
    const sponsorOid = toObjectId(id, 'sponsorId');
    const res = await db.collection('corporate_sponsors').deleteOne({ _id: sponsorOid });
    if (res.deletedCount === 0) {
      throw new AppError(404, 'SPONSOR_NOT_FOUND', `Corporate sponsor ${id} not found.`);
    }
    await db
      .collection('payments')
      .deleteMany({ payer_type: 'CORPORATE_SPONSOR', payer_ref_id: sponsorOid });
  }

  async listPayments(filters?: {
    month?: number;
    year?: number;
    status?: string;
  }): Promise<PaymentDTO[]> {
    const db = await getMongoDb();
    const match: Record<string, unknown> = {};

    if (filters?.month !== undefined) match.billing_month = filters.month;
    if (filters?.year !== undefined) match.billing_year = filters.year;
    if (filters?.status && filters.status !== 'ALL') match.status = filters.status;

    const docs = await db
      .collection('payments')
      .aggregate<PaymentAggDoc>([
        ...(Object.keys(match).length > 0 ? [{ $match: match }] : []),
        ...PAYMENT_LOOKUP_STAGES,
        { $sort: { billing_year: -1, billing_month: -1, _id: -1 } },
      ])
      .toArray();
    return docs.map(mapPayment);
  }

  async getPaymentById(id: string): Promise<PaymentDTO | null> {
    const db = await getMongoDb();
    const paymentOid = toObjectId(id, 'paymentId');
    const docs = await db
      .collection('payments')
      .aggregate<PaymentAggDoc>([{ $match: { _id: paymentOid } }, ...PAYMENT_LOOKUP_STAGES])
      .toArray();
    return docs[0] ? mapPayment(docs[0]) : null;
  }

  async createPayment(input: CreatePaymentInput): Promise<PaymentDTO> {
    const db = await getMongoDb();
    const entityOid = toObjectId(input.payerEntityId, 'payerEntityId');
    const planOid = toObjectId(input.planId, 'planId');

    const planDoc = await db.collection('membership_plans').findOne({ _id: planOid });
    if (!planDoc) {
      throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${input.planId} not found.`);
    }

    const payerDoc =
      input.payerType === 'MEMBER'
        ? await db.collection('persons').findOne({
            _id: entityOid,
            member_profile: { $exists: true, $ne: null },
          })
        : await db.collection('corporate_sponsors').findOne({ _id: entityOid });

    if (!payerDoc) {
      throw new AppError(
        404,
        'PAYER_NOT_FOUND',
        `${input.payerType} ${input.payerEntityId} not found.`
      );
    }

    const dup = await db.collection('payments').findOne({
      payer_type: input.payerType,
      payer_ref_id: entityOid,
      billing_month: input.billingMonth,
      billing_year: input.billingYear,
    });
    if (dup) {
      const label = `${MONTH_NAMES[input.billingMonth - 1]} ${input.billingYear}`;
      throw new AppError(
        409,
        'DUPLICATE_BILLING_PERIOD',
        `A fee record for this payer already exists for ${label} (unique constraint).`
      );
    }

    const res = await db.collection('payments').insertOne({
      payer_type: input.payerType,
      payer_ref_id: entityOid,
      plan_id: planOid,
      billing_month: input.billingMonth,
      billing_year: input.billingYear,
      amount: input.amount,
      payment_date: new Date(),
      payment_method: input.paymentMethod,
      status: input.status,
    });
    return (await this.getPaymentById(res.insertedId.toHexString()))!;
  }

  async generateMonthlyFees(
    input: GenerateMonthlyFeesInput
  ): Promise<GenerateMonthlyFeesResultDTO> {
    const db = await getMongoDb();
    const { billingMonth, billingYear } = input;
    const periodLabel = `${MONTH_NAMES[billingMonth - 1]} ${billingYear}`;

    const activeMembers = await db
      .collection<{
        _id: ObjectId;
        member_profile: { plan_id: ObjectId };
        staff_member_perk?: { employee_discount_pct?: number } | null;
      }>('persons')
      .find({ 'member_profile.membership_status': 'ACTIVE' })
      .sort({ _id: 1 })
      .toArray();

    if (activeMembers.length === 0) {
      throw new AppError(
        400,
        'NO_ACTIVE_MEMBERS',
        'No active members found to generate monthly fees.'
      );
    }

    const existingCount = await db.collection('payments').countDocuments({
      payer_type: 'MEMBER',
      billing_month: billingMonth,
      billing_year: billingYear,
    });
    if (existingCount > 0) {
      throw new AppError(
        409,
        'DUPLICATE_BILLING_PERIOD',
        `Monthly fees for ${periodLabel} have already been generated (unique constraint prevents duplicate fees for the same month).`
      );
    }

    const plans = await db
      .collection<{ _id: ObjectId; monthly_fee: number }>('membership_plans')
      .find()
      .toArray();
    const planFeeMap = new Map(plans.map((p) => [p._id.toHexString(), Number(p.monthly_fee)]));

    const now = new Date();
    const docsToInsert = activeMembers.map((m) => {
      const baseFee = planFeeMap.get(m.member_profile.plan_id.toHexString()) ?? 0;
      const discount = m.staff_member_perk?.employee_discount_pct ?? 0;
      const netFee = Math.max(1, Math.round(baseFee * (1 - discount / 100) * 100) / 100);
      return {
        payer_type: 'MEMBER' as const,
        payer_ref_id: m._id,
        plan_id: m.member_profile.plan_id,
        billing_month: billingMonth,
        billing_year: billingYear,
        amount: netFee,
        payment_date: now,
        payment_method: null,
        status: 'UNPAID' as const,
      };
    });

    const insertRes = await db.collection('payments').insertMany(docsToInsert);
    const insertedIds = Object.values(insertRes.insertedIds);

    const aggDocs = await db
      .collection('payments')
      .aggregate<PaymentAggDoc>([
        { $match: { _id: { $in: insertedIds } } },
        ...PAYMENT_LOOKUP_STAGES,
        { $sort: { _id: 1 } },
      ])
      .toArray();

    const payments = aggDocs.map(mapPayment);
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
    const db = await getMongoDb();
    const paymentOid = toObjectId(id, 'paymentId');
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

    const setFields: Record<string, unknown> = {
      status: nextStatus,
      payment_method: nextMethod,
    };

    if (input.amount !== undefined) setFields.amount = input.amount;
    if (nextStatus === 'PAID' && existing.status !== 'PAID') {
      setFields.payment_date = new Date();
    }

    await db
      .collection('payments')
      .updateOne({ _id: paymentOid }, { $set: setFields });

    return (await this.getPaymentById(id))!;
  }

  async deletePayment(id: string): Promise<void> {
    const db = await getMongoDb();
    const res = await db
      .collection('payments')
      .deleteOne({ _id: toObjectId(id, 'paymentId') });
    if (res.deletedCount === 0) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', `Payment ${id} not found.`);
    }
  }
}
