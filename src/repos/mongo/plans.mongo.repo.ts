import type { ObjectId } from 'mongodb';
import { getMongoDb, toObjectId } from '@/db/mongo';
import { AppError } from '@/lib/errors';
import type { CreatePlanInput, UpdatePlanInput } from '@/lib/validators/plan.schema';
import type { MembershipPlanDTO } from '@/types/gym';
import type { IPlansRepo } from '@/repos/types';

interface PlanDoc {
  _id: ObjectId;
  plan_name: string;
  duration_months: number;
  monthly_fee: number;
  includes_classes: boolean;
  description?: string | null;
}

function mapPlan(doc: PlanDoc): MembershipPlanDTO {
  return {
    id: doc._id.toHexString(),
    planName: doc.plan_name,
    durationMonths: Number(doc.duration_months),
    monthlyFee: Number(doc.monthly_fee),
    includesClasses: Boolean(doc.includes_classes),
    ...(doc.description ? { description: doc.description } : {}),
  };
}

export class MongoPlansRepo implements IPlansRepo {
  async list(): Promise<MembershipPlanDTO[]> {
    const db = await getMongoDb();
    const docs = await db
      .collection<PlanDoc>('membership_plans')
      .find()
      .sort({ monthly_fee: 1, _id: 1 })
      .toArray();
    return docs.map(mapPlan);
  }

  async getById(id: string): Promise<MembershipPlanDTO | null> {
    const db = await getMongoDb();
    const doc = await db
      .collection<PlanDoc>('membership_plans')
      .findOne({ _id: toObjectId(id, 'planId') });
    return doc ? mapPlan(doc) : null;
  }

  async create(input: CreatePlanInput): Promise<MembershipPlanDTO> {
    const db = await getMongoDb();
    const doc = {
      plan_name: input.planName,
      duration_months: input.durationMonths,
      monthly_fee: input.monthlyFee,
      includes_classes: input.includesClasses,
      description: input.description ?? null,
    };
    const res = await db.collection('membership_plans').insertOne(doc);
    return (await this.getById(res.insertedId.toHexString()))!;
  }

  async update(id: string, input: UpdatePlanInput): Promise<MembershipPlanDTO> {
    const db = await getMongoDb();
    const planOid = toObjectId(id, 'planId');

    const updateFields: Record<string, unknown> = {};
    if (input.planName !== undefined) updateFields.plan_name = input.planName;
    if (input.durationMonths !== undefined) updateFields.duration_months = input.durationMonths;
    if (input.monthlyFee !== undefined) updateFields.monthly_fee = input.monthlyFee;
    if (input.includesClasses !== undefined) updateFields.includes_classes = input.includesClasses;
    if (input.description !== undefined) updateFields.description = input.description;

    const updated = await db
      .collection<PlanDoc>('membership_plans')
      .findOneAndUpdate(
        { _id: planOid },
        { $set: updateFields },
        { returnDocument: 'after' }
      );

    if (!updated) {
      throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${id} not found.`);
    }
    return mapPlan(updated);
  }

  async delete(id: string): Promise<void> {
    const db = await getMongoDb();
    const planOid = toObjectId(id, 'planId');

    const [memberCount, paymentCount] = await Promise.all([
      db.collection('persons').countDocuments({ 'member_profile.plan_id': planOid }),
      db.collection('payments').countDocuments({ plan_id: planOid }),
    ]);

    if (memberCount > 0 || paymentCount > 0) {
      throw new AppError(
        409,
        'PLAN_IN_USE',
        `Cannot delete plan ${id}: referenced by ${memberCount} member(s) and ${paymentCount} payment(s).`
      );
    }

    const res = await db.collection('membership_plans').deleteOne({ _id: planOid });
    if (res.deletedCount === 0) {
      throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${id} not found.`);
    }
  }
}
