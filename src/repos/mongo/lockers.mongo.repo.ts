import type { ObjectId } from 'mongodb';
import { getMongoDb, toObjectId } from '@/db/mongo';
import { AppError } from '@/lib/errors';
import type { CreateLockerInput, UpdateLockerInput } from '@/lib/validators/locker.schema';
import type { LockerDTO } from '@/types/gym';
import type { ILockersRepo } from '@/repos/types';

interface LockerAggDoc {
  _id: ObjectId;
  locker_number: string;
  zone: 'MENS' | 'WOMENS' | 'VIP';
  monthly_rent: number;
  assigned_member_id: ObjectId | null;
  assigned_member_name?: string | null;
}

function mapLocker(doc: LockerAggDoc): LockerDTO {
  return {
    id: doc._id.toHexString(),
    lockerNumber: doc.locker_number,
    zone: doc.zone,
    monthlyRent: Number(doc.monthly_rent),
    assignedMemberId: doc.assigned_member_id ? doc.assigned_member_id.toHexString() : null,
    assignedMemberName: doc.assigned_member_name ?? null,
  };
}

export class MongoLockersRepo implements ILockersRepo {
  async list(): Promise<LockerDTO[]> {
    const db = await getMongoDb();
    const docs = await db
      .collection('lockers')
      .aggregate<LockerAggDoc>([
        {
          $lookup: {
            from: 'persons',
            localField: 'assigned_member_id',
            foreignField: '_id',
            as: 'memberDoc',
          },
        },
        {
          $addFields: {
            assigned_member_name: {
              $ifNull: [{ $arrayElemAt: ['$memberDoc.full_name', 0] }, null],
            },
          },
        },
        { $project: { memberDoc: 0 } },
        { $sort: { locker_number: 1 } },
      ])
      .toArray();
    return docs.map(mapLocker);
  }

  async getById(id: string): Promise<LockerDTO | null> {
    const db = await getMongoDb();
    const lockerOid = toObjectId(id, 'lockerId');
    const docs = await db
      .collection('lockers')
      .aggregate<LockerAggDoc>([
        { $match: { _id: lockerOid } },
        {
          $lookup: {
            from: 'persons',
            localField: 'assigned_member_id',
            foreignField: '_id',
            as: 'memberDoc',
          },
        },
        {
          $addFields: {
            assigned_member_name: {
              $ifNull: [{ $arrayElemAt: ['$memberDoc.full_name', 0] }, null],
            },
          },
        },
        { $project: { memberDoc: 0 } },
      ])
      .toArray();
    return docs[0] ? mapLocker(docs[0]) : null;
  }

  async create(input: CreateLockerInput): Promise<LockerDTO> {
    const db = await getMongoDb();
    const res = await db.collection('lockers').insertOne({
      locker_number: input.lockerNumber,
      zone: input.zone,
      monthly_rent: input.monthlyRent,
      assigned_member_id: null,
    });
    return (await this.getById(res.insertedId.toHexString()))!;
  }

  async update(id: string, input: UpdateLockerInput): Promise<LockerDTO> {
    const db = await getMongoDb();
    const lockerOid = toObjectId(id, 'lockerId');

    const existing = await this.getById(id);
    if (!existing) {
      throw new AppError(404, 'LOCKER_NOT_FOUND', `Locker ${id} not found.`);
    }

    const updateFields: Record<string, unknown> = {};
    if (input.lockerNumber !== undefined) updateFields.locker_number = input.lockerNumber;
    if (input.zone !== undefined) updateFields.zone = input.zone;
    if (input.monthlyRent !== undefined) updateFields.monthly_rent = input.monthlyRent;

    if (input.assignedMemberId !== undefined) {
      if (input.assignedMemberId === null) {
        updateFields.assigned_member_id = null;
      } else {
        const memberOid = toObjectId(input.assignedMemberId, 'assignedMemberId');
        const memberDoc = await db.collection('persons').findOne({
          _id: memberOid,
          member_profile: { $exists: true, $ne: null },
        });
        if (!memberDoc) {
          throw new AppError(404, 'MEMBER_NOT_FOUND', `Member ${input.assignedMemberId} not found.`);
        }

        const otherLocker = await db.collection<{ locker_number: string }>('lockers').findOne({
          assigned_member_id: memberOid,
          _id: { $ne: lockerOid },
        });
        if (otherLocker) {
          throw new AppError(
            409,
            'LOCKER_1TO1_CONFLICT',
            `Member ${input.assignedMemberId} is already assigned to locker ${otherLocker.locker_number} (1:1 constraint).`
          );
        }
        updateFields.assigned_member_id = memberOid;
      }
    }

    await db.collection('lockers').updateOne({ _id: lockerOid }, { $set: updateFields });
    return (await this.getById(id))!;
  }

  async delete(id: string): Promise<void> {
    const db = await getMongoDb();
    const res = await db
      .collection('lockers')
      .deleteOne({ _id: toObjectId(id, 'lockerId') });
    if (res.deletedCount === 0) {
      throw new AppError(404, 'LOCKER_NOT_FOUND', `Locker ${id} not found.`);
    }
  }
}
