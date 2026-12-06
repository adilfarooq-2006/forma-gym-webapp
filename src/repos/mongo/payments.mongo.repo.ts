import type { ObjectId } from 'mongodb';
import { getMongoDb, toObjectId } from '@/db/mongo';
import { AppError } from '@/lib/errors';
import type {
  CreatePaymentInput,
  CreateSponsorInput,
  UpdatePaymentInput,
  UpdateSponsorInput,
} from '@/lib/validators/payment.schema';
import type { CorporateSponsorDTO, PayerType, PaymentDTO } from '@/types/gym';
import type { IPaymentsRepo } from '@/repos/types';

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
  amount: number;
  payment_date: Date;
  payment_method: 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'RAAST';
  status: 'PAID' | 'PENDING' | 'REFUNDED';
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
    amount: Number(doc.amount),
    paymentDate: new Date(doc.payment_date).toISOString(),
    paymentMethod: doc.payment_method,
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

  async listPayments(): Promise<PaymentDTO[]> {
    const db = await getMongoDb();
    const docs = await db
      .collection('payments')
      .aggregate<PaymentAggDoc>([...PAYMENT_LOOKUP_STAGES, { $sort: { payment_date: -1, _id: -1 } }])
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

    const res = await db.collection('payments').insertOne({
      payer_type: input.payerType,
      payer_ref_id: entityOid,
      plan_id: planOid,
      amount: input.amount,
      payment_date: new Date(),
      payment_method: input.paymentMethod,
      status: input.status,
    });
    return (await this.getPaymentById(res.insertedId.toHexString()))!;
  }

  async updatePayment(id: string, input: UpdatePaymentInput): Promise<PaymentDTO> {
    const db = await getMongoDb();
    const paymentOid = toObjectId(id, 'paymentId');
    const setFields: Record<string, unknown> = {};

    if (input.status !== undefined) setFields.status = input.status;
    if (input.paymentMethod !== undefined) setFields.payment_method = input.paymentMethod;
    if (input.amount !== undefined) setFields.amount = input.amount;

    const res = await db
      .collection('payments')
      .updateOne({ _id: paymentOid }, { $set: setFields });
    if (res.matchedCount === 0) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', `Payment ${id} not found.`);
    }
    return (await this.getByIdSafe(id))!;
  }

  private async getByIdSafe(id: string): Promise<PaymentDTO | null> {
    return this.getPaymentById(id);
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
