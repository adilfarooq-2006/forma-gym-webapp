import type { ObjectId } from 'mongodb';
import { getMongoDb, toObjectId } from '@/db/mongo';
import { AppError } from '@/lib/errors';
import type { CreateMemberInput, UpdateMemberInput } from '@/lib/validators/member.schema';
import type { MemberDTO } from '@/types/gym';
import type { IMembersRepo } from '@/repos/types';

interface MemberAggDoc {
  _id: ObjectId;
  full_name: string;
  email: string;
  cnic: string;
  date_of_birth: string;
  phones: string[];
  member_profile: {
    plan_id: ObjectId;
    join_date: string;
    membership_status: 'ACTIVE' | 'EXPIRED' | 'FROZEN';
  };
  staff_profile?: unknown;
  staff_member_perk?: {
    employee_discount_pct: number;
  } | null;
  plan_name?: string;
  locker_number?: string | null;
}

function mapMember(doc: MemberAggDoc): MemberDTO {
  return {
    id: doc._id.toHexString(),
    fullName: doc.full_name,
    email: doc.email,
    cnic: doc.cnic,
    dateOfBirth: doc.date_of_birth,
    phones: Array.isArray(doc.phones) ? doc.phones : [],
    planId: doc.member_profile.plan_id.toHexString(),
    planName: doc.plan_name,
    joinDate: doc.member_profile.join_date,
    membershipStatus: doc.member_profile.membership_status,
    lockerNumber: doc.locker_number ?? null,
    isAlsoStaff: Boolean(doc.staff_profile),
    employeeDiscountPct:
      doc.staff_member_perk?.employee_discount_pct !== undefined
        ? Number(doc.staff_member_perk.employee_discount_pct)
        : null,
  };
}

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

const MEMBER_LOOKUP_STAGES = [
  {
    $lookup: {
      from: 'membership_plans',
      localField: 'member_profile.plan_id',
      foreignField: '_id',
      as: 'planDoc',
    },
  },
  {
    $lookup: {
      from: 'lockers',
      localField: '_id',
      foreignField: 'assigned_member_id',
      as: 'lockerDoc',
    },
  },
  {
    $addFields: {
      plan_name: { $arrayElemAt: ['$planDoc.plan_name', 0] },
      locker_number: { $ifNull: [{ $arrayElemAt: ['$lockerDoc.locker_number', 0] }, null] },
    },
  },
  { $project: { planDoc: 0, lockerDoc: 0 } },
];

export class MongoMembersRepo implements IMembersRepo {
  async list(filters?: { search?: string; status?: string }): Promise<MemberDTO[]> {
    const db = await getMongoDb();
    const match: Record<string, unknown> = {
      member_profile: { $exists: true, $ne: null },
    };

    if (filters?.status && filters.status !== 'ALL') {
      match['member_profile.membership_status'] = filters.status;
    }

    if (filters?.search && filters.search.trim()) {
      const regex = new RegExp(filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      match.$or = [{ full_name: regex }, { email: regex }, { cnic: regex }];
    }

    const docs = await db
      .collection('persons')
      .aggregate<MemberAggDoc>([{ $match: match }, ...MEMBER_LOOKUP_STAGES, { $sort: { _id: -1 } }])
      .toArray();
    return docs.map(mapMember);
  }

  async getById(id: string): Promise<MemberDTO | null> {
    const db = await getMongoDb();
    const personOid = toObjectId(id, 'memberId');
    const docs = await db
      .collection('persons')
      .aggregate<MemberAggDoc>([
        { $match: { _id: personOid, member_profile: { $exists: true, $ne: null } } },
        ...MEMBER_LOOKUP_STAGES,
      ])
      .toArray();
    return docs[0] ? mapMember(docs[0]) : null;
  }

  async create(input: CreateMemberInput): Promise<MemberDTO> {
    const db = await getMongoDb();
    const planOid = toObjectId(input.planId, 'planId');

    const planDoc = await db.collection('membership_plans').findOne({ _id: planOid });
    if (!planDoc) {
      throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${input.planId} not found.`);
    }

    let lockerOid: ObjectId | null = null;
    if (input.lockerId) {
      lockerOid = toObjectId(input.lockerId, 'lockerId');
      const locker = await db
        .collection<{ assigned_member_id: ObjectId | null }>('lockers')
        .findOne({ _id: lockerOid });
      if (!locker) {
        throw new AppError(404, 'LOCKER_NOT_FOUND', `Locker ${input.lockerId} not found.`);
      }
      if (locker.assigned_member_id !== null) {
        throw new AppError(409, 'LOCKER_OCCUPIED', `Locker ${input.lockerId} is already assigned.`);
      }
    }

    const uniquePhones = [...new Set(input.phones.map((p) => p.trim()).filter(Boolean))];
    const res = await db.collection('persons').insertOne({
      full_name: input.fullName,
      email: input.email,
      cnic: input.cnic,
      date_of_birth: input.dateOfBirth,
      phones: uniquePhones,
      member_profile: {
        plan_id: planOid,
        join_date: input.joinDate ?? todayYmd(),
        membership_status: input.membershipStatus,
      },
      created_at: new Date(),
    });

    if (lockerOid) {
      await db
        .collection('lockers')
        .updateOne({ _id: lockerOid }, { $set: { assigned_member_id: res.insertedId } });
    }

    return (await this.getById(res.insertedId.toHexString()))!;
  }

  async update(id: string, input: UpdateMemberInput): Promise<MemberDTO> {
    const db = await getMongoDb();
    const personOid = toObjectId(id, 'memberId');

    const existing = await db
      .collection<{
        member_profile?: { membership_status: string } | null;
      }>('persons')
      .findOne({
        _id: personOid,
        member_profile: { $exists: true, $ne: null },
      });
    if (!existing || !existing.member_profile) {
      throw new AppError(404, 'MEMBER_NOT_FOUND', `Member ${id} not found.`);
    }

    const currentStatus = existing.member_profile.membership_status;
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

    const setFields: Record<string, unknown> = {};
    if (input.fullName !== undefined) setFields.full_name = input.fullName;
    if (input.email !== undefined) setFields.email = input.email;
    if (input.cnic !== undefined) setFields.cnic = input.cnic;
    if (input.dateOfBirth !== undefined) setFields.date_of_birth = input.dateOfBirth;
    if (input.phones !== undefined) {
      setFields.phones = [...new Set(input.phones.map((p) => p.trim()).filter(Boolean))];
    }

    if (input.planId !== undefined) {
      const planOid = toObjectId(input.planId, 'planId');
      const planDoc = await db.collection('membership_plans').findOne({ _id: planOid });
      if (!planDoc) {
        throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${input.planId} not found.`);
      }
      setFields['member_profile.plan_id'] = planOid;
    }
    if (input.joinDate !== undefined) setFields['member_profile.join_date'] = input.joinDate;
    if (input.membershipStatus !== undefined) {
      setFields['member_profile.membership_status'] = input.membershipStatus;
    }

    if (input.lockerId !== undefined) {
      if (input.lockerId === null) {
        await db
          .collection('lockers')
          .updateMany({ assigned_member_id: personOid }, { $set: { assigned_member_id: null } });
      } else {
        const lockerOid = toObjectId(input.lockerId, 'lockerId');
        const locker = await db
          .collection<{ assigned_member_id: ObjectId | null }>('lockers')
          .findOne({ _id: lockerOid });
        if (!locker) {
          throw new AppError(404, 'LOCKER_NOT_FOUND', `Locker ${input.lockerId} not found.`);
        }
        if (
          locker.assigned_member_id !== null &&
          !locker.assigned_member_id.equals(personOid)
        ) {
          throw new AppError(
            409,
            'LOCKER_OCCUPIED',
            `Locker ${input.lockerId} is already assigned to another member.`
          );
        }
        await db
          .collection('lockers')
          .updateMany(
            { assigned_member_id: personOid, _id: { $ne: lockerOid } },
            { $set: { assigned_member_id: null } }
          );
        await db
          .collection('lockers')
          .updateOne({ _id: lockerOid }, { $set: { assigned_member_id: personOid } });
      }
    }

    if (Object.keys(setFields).length > 0) {
      await db.collection('persons').updateOne({ _id: personOid }, { $set: setFields });
    }

    return (await this.getById(id))!;
  }

  async delete(id: string): Promise<void> {
    const db = await getMongoDb();
    const personOid = toObjectId(id, 'memberId');

    const existing = await db.collection<{ staff_profile?: unknown }>('persons').findOne({
      _id: personOid,
      member_profile: { $exists: true, $ne: null },
    });
    if (!existing) {
      throw new AppError(404, 'MEMBER_NOT_FOUND', `Member ${id} not found.`);
    }

    await Promise.all([
      db
        .collection('lockers')
        .updateMany({ assigned_member_id: personOid }, { $set: { assigned_member_id: null } }),
      db.collection('attendance_logs').deleteMany({ member_id: personOid }),
      db.collection('class_enrollments').deleteMany({ member_id: personOid }),
      db
        .collection('payments')
        .deleteMany({ payer_type: 'MEMBER', payer_ref_id: personOid }),
    ]);

    if (existing.staff_profile) {
      await db
        .collection('persons')
        .updateOne(
          { _id: personOid },
          { $unset: { member_profile: '', staff_member_perk: '' } }
        );
    } else {
      await db.collection('persons').deleteOne({ _id: personOid });
    }
  }
}
