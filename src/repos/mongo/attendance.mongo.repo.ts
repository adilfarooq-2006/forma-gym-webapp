import type { ObjectId } from 'mongodb';
import { getMongoDb, toObjectId } from '@/db/mongo';
import { AppError } from '@/lib/errors';
import type { CreateAttendanceInput } from '@/lib/validators/attendance.schema';
import type { AttendanceLogDTO } from '@/types/gym';
import type { IAttendanceRepo } from '@/repos/types';

interface AttendanceAggDoc {
  _id: ObjectId;
  member_id: ObjectId;
  member_name?: string;
  check_in_time: Date;
  check_out_time: Date | null;
  entry_method: 'RFID' | 'BIOMETRIC' | 'MANUAL';
}

function mapAttendance(doc: AttendanceAggDoc): AttendanceLogDTO {
  return {
    id: doc._id.toHexString(),
    memberId: doc.member_id.toHexString(),
    memberName: doc.member_name,
    checkInTime: new Date(doc.check_in_time).toISOString(),
    checkOutTime: doc.check_out_time ? new Date(doc.check_out_time).toISOString() : null,
    entryMethod: doc.entry_method,
  };
}

export class MongoAttendanceRepo implements IAttendanceRepo {
  private async getById(id: ObjectId): Promise<AttendanceLogDTO | null> {
    const db = await getMongoDb();
    const docs = await db
      .collection('attendance_logs')
      .aggregate<AttendanceAggDoc>([
        { $match: { _id: id } },
        {
          $lookup: {
            from: 'persons',
            localField: 'member_id',
            foreignField: '_id',
            as: 'memberDoc',
          },
        },
        {
          $addFields: {
            member_name: { $arrayElemAt: ['$memberDoc.full_name', 0] },
          },
        },
        { $project: { memberDoc: 0 } },
      ])
      .toArray();
    return docs[0] ? mapAttendance(docs[0]) : null;
  }

  async list(filters?: { date?: string; memberId?: string }): Promise<AttendanceLogDTO[]> {
    const db = await getMongoDb();
    const match: Record<string, unknown> = {};

    if (filters?.memberId) {
      match.member_id = toObjectId(filters.memberId, 'memberId');
    }
    if (filters?.date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(filters.date)) {
        throw new AppError(400, 'INVALID_DATE', 'date filter must be YYYY-MM-DD.');
      }
      const start = new Date(`${filters.date}T00:00:00.000Z`);
      const end = new Date(`${filters.date}T23:59:59.999Z`);
      match.check_in_time = { $gte: start, $lte: end };
    }

    const docs = await db
      .collection('attendance_logs')
      .aggregate<AttendanceAggDoc>([
        ...(Object.keys(match).length > 0 ? [{ $match: match }] : []),
        {
          $lookup: {
            from: 'persons',
            localField: 'member_id',
            foreignField: '_id',
            as: 'memberDoc',
          },
        },
        {
          $addFields: {
            member_name: { $arrayElemAt: ['$memberDoc.full_name', 0] },
          },
        },
        { $project: { memberDoc: 0 } },
        { $sort: { check_in_time: -1, _id: -1 } },
      ])
      .toArray();
    return docs.map(mapAttendance);
  }

  async create(input: CreateAttendanceInput): Promise<AttendanceLogDTO> {
    const db = await getMongoDb();
    const memberOid = toObjectId(input.memberId, 'memberId');
    const memberDoc = await db.collection('persons').findOne({
      _id: memberOid,
      member_profile: { $exists: true, $ne: null },
    });
    if (!memberDoc) {
      throw new AppError(404, 'MEMBER_NOT_FOUND', `Member ${input.memberId} not found.`);
    }

    const res = await db.collection('attendance_logs').insertOne({
      member_id: memberOid,
      check_in_time: new Date(),
      check_out_time: null,
      entry_method: input.entryMethod,
    });
    return (await this.getById(res.insertedId))!;
  }

  async checkOut(id: string): Promise<AttendanceLogDTO> {
    const db = await getMongoDb();
    const logOid = toObjectId(id, 'attendanceId');
    const existing = await db
      .collection<{ check_in_time: Date; check_out_time: Date | null }>('attendance_logs')
      .findOne({ _id: logOid });

    if (!existing) {
      throw new AppError(404, 'ATTENDANCE_NOT_FOUND', `Attendance log ${id} not found.`);
    }
    if (existing.check_out_time !== null) {
      throw new AppError(409, 'ALREADY_CHECKED_OUT', `Attendance log ${id} is already checked out.`);
    }

    const now = new Date();
    const checkOutTime = now >= existing.check_in_time ? now : existing.check_in_time;
    await db
      .collection('attendance_logs')
      .updateOne({ _id: logOid }, { $set: { check_out_time: checkOutTime } });

    return (await this.getById(logOid))!;
  }

  async delete(id: string): Promise<void> {
    const db = await getMongoDb();
    const res = await db
      .collection('attendance_logs')
      .deleteOne({ _id: toObjectId(id, 'attendanceId') });
    if (res.deletedCount === 0) {
      throw new AppError(404, 'ATTENDANCE_NOT_FOUND', `Attendance log ${id} not found.`);
    }
  }
}
