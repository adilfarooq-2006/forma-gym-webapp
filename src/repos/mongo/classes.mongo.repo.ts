import type { ObjectId } from 'mongodb';
import { getMongoDb, toObjectId } from '@/db/mongo';
import { AppError } from '@/lib/errors';
import type {
  CreateClassInput,
  CreateEnrollmentInput,
  UpdateClassInput,
} from '@/lib/validators/class.schema';
import type { ClassEnrollmentDTO, WorkoutClassDTO } from '@/types/gym';
import type { IClassesRepo } from '@/repos/types';

interface ClassAggDoc {
  _id: ObjectId;
  class_name: string;
  category: 'STRENGTH' | 'CARDIO' | 'HIIT' | 'YOGA';
  trainer_id: ObjectId;
  trainer_name?: string;
  schedule_day: string;
  start_time: string;
  max_capacity: number;
  enrolled_count: number;
}

interface EnrollmentAggDoc {
  member_id: ObjectId;
  member_name?: string;
  class_id: ObjectId;
  class_name?: string;
  enrolled_at: Date;
  status: 'ENROLLED' | 'COMPLETED' | 'DROPPED';
}

function mapClass(doc: ClassAggDoc): WorkoutClassDTO {
  return {
    id: doc._id.toHexString(),
    className: doc.class_name,
    category: doc.category,
    trainerId: doc.trainer_id.toHexString(),
    trainerName: doc.trainer_name,
    scheduleDay: doc.schedule_day,
    startTime: doc.start_time,
    maxCapacity: Number(doc.max_capacity),
    enrolledCount: Number(doc.enrolled_count ?? 0),
  };
}

function mapEnrollment(doc: EnrollmentAggDoc): ClassEnrollmentDTO {
  return {
    memberId: doc.member_id.toHexString(),
    memberName: doc.member_name,
    classId: doc.class_id.toHexString(),
    className: doc.class_name,
    enrolledAt: new Date(doc.enrolled_at).toISOString(),
    status: doc.status,
  };
}

const CLASS_LOOKUP_STAGES = [
  {
    $lookup: {
      from: 'persons',
      localField: 'trainer_id',
      foreignField: '_id',
      as: 'trainerDoc',
    },
  },
  {
    $lookup: {
      from: 'class_enrollments',
      let: { cid: '$_id' },
      pipeline: [
        { $match: { $expr: { $and: [{ $eq: ['$class_id', '$$cid'] }, { $eq: ['$status', 'ENROLLED'] }] } } },
        { $count: 'cnt' },
      ],
      as: 'enrollStats',
    },
  },
  {
    $addFields: {
      trainer_name: { $arrayElemAt: ['$trainerDoc.full_name', 0] },
      enrolled_count: { $ifNull: [{ $arrayElemAt: ['$enrollStats.cnt', 0] }, 0] },
    },
  },
  { $project: { trainerDoc: 0, enrollStats: 0 } },
];

export class MongoClassesRepo implements IClassesRepo {
  async list(): Promise<WorkoutClassDTO[]> {
    const db = await getMongoDb();
    const docs = await db
      .collection('workout_classes')
      .aggregate<ClassAggDoc>([...CLASS_LOOKUP_STAGES, { $sort: { _id: 1 } }])
      .toArray();
    return docs.map(mapClass);
  }

  async getById(id: string): Promise<WorkoutClassDTO | null> {
    const db = await getMongoDb();
    const classOid = toObjectId(id, 'classId');
    const docs = await db
      .collection('workout_classes')
      .aggregate<ClassAggDoc>([{ $match: { _id: classOid } }, ...CLASS_LOOKUP_STAGES])
      .toArray();
    return docs[0] ? mapClass(docs[0]) : null;
  }

  async create(input: CreateClassInput): Promise<WorkoutClassDTO> {
    const db = await getMongoDb();
    const trainerOid = toObjectId(input.trainerId, 'trainerId');
    const trainer = await db.collection('persons').findOne({
      _id: trainerOid,
      'staff_profile.staff_role': 'TRAINER',
    });
    if (!trainer) {
      throw new AppError(404, 'TRAINER_NOT_FOUND', `Trainer ${input.trainerId} not found.`);
    }

    const res = await db.collection('workout_classes').insertOne({
      class_name: input.className,
      category: input.category,
      trainer_id: trainerOid,
      schedule_day: input.scheduleDay,
      start_time: input.startTime,
      max_capacity: input.maxCapacity,
    });
    return (await this.getById(res.insertedId.toHexString()))!;
  }

  async update(id: string, input: UpdateClassInput): Promise<WorkoutClassDTO> {
    const db = await getMongoDb();
    const classOid = toObjectId(id, 'classId');
    const setFields: Record<string, unknown> = {};

    if (input.className !== undefined) setFields.class_name = input.className;
    if (input.category !== undefined) setFields.category = input.category;
    if (input.trainerId !== undefined) {
      const trainerOid = toObjectId(input.trainerId, 'trainerId');
      const trainer = await db.collection('persons').findOne({
        _id: trainerOid,
        'staff_profile.staff_role': 'TRAINER',
      });
      if (!trainer) {
        throw new AppError(404, 'TRAINER_NOT_FOUND', `Trainer ${input.trainerId} not found.`);
      }
      setFields.trainer_id = trainerOid;
    }
    if (input.scheduleDay !== undefined) setFields.schedule_day = input.scheduleDay;
    if (input.startTime !== undefined) setFields.start_time = input.startTime;
    if (input.maxCapacity !== undefined) setFields.max_capacity = input.maxCapacity;

    const res = await db
      .collection('workout_classes')
      .updateOne({ _id: classOid }, { $set: setFields });
    if (res.matchedCount === 0) {
      throw new AppError(404, 'CLASS_NOT_FOUND', `Workout class ${id} not found.`);
    }
    return (await this.getById(id))!;
  }

  async delete(id: string): Promise<void> {
    const db = await getMongoDb();
    const classOid = toObjectId(id, 'classId');
    const res = await db.collection('workout_classes').deleteOne({ _id: classOid });
    if (res.deletedCount === 0) {
      throw new AppError(404, 'CLASS_NOT_FOUND', `Workout class ${id} not found.`);
    }
    await db.collection('class_enrollments').deleteMany({ class_id: classOid });
  }

  async listEnrollments(filters?: {
    classId?: string;
    memberId?: string;
  }): Promise<ClassEnrollmentDTO[]> {
    const db = await getMongoDb();
    const match: Record<string, unknown> = {};
    if (filters?.classId) match.class_id = toObjectId(filters.classId, 'classId');
    if (filters?.memberId) match.member_id = toObjectId(filters.memberId, 'memberId');

    const docs = await db
      .collection('class_enrollments')
      .aggregate<EnrollmentAggDoc>([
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
          $lookup: {
            from: 'workout_classes',
            localField: 'class_id',
            foreignField: '_id',
            as: 'classDoc',
          },
        },
        {
          $addFields: {
            member_name: { $arrayElemAt: ['$memberDoc.full_name', 0] },
            class_name: { $arrayElemAt: ['$classDoc.class_name', 0] },
          },
        },
        { $project: { memberDoc: 0, classDoc: 0 } },
        { $sort: { enrolled_at: -1 } },
      ])
      .toArray();
    return docs.map(mapEnrollment);
  }

  async enrollMember(input: CreateEnrollmentInput): Promise<ClassEnrollmentDTO> {
    const db = await getMongoDb();
    const memberOid = toObjectId(input.memberId, 'memberId');
    const classOid = toObjectId(input.classId, 'classId');

    const [memberDoc, classDoc] = await Promise.all([
      db.collection('persons').findOne({
        _id: memberOid,
        member_profile: { $exists: true, $ne: null },
      }),
      db.collection<{ max_capacity: number }>('workout_classes').findOne({ _id: classOid }),
    ]);

    if (!memberDoc) {
      throw new AppError(404, 'MEMBER_NOT_FOUND', `Member ${input.memberId} not found.`);
    }
    if (!classDoc) {
      throw new AppError(404, 'CLASS_NOT_FOUND', `Workout class ${input.classId} not found.`);
    }

    const existing = await db
      .collection<{ status: string }>('class_enrollments')
      .findOne({ member_id: memberOid, class_id: classOid });

    if (existing && existing.status === 'ENROLLED') {
      throw new AppError(
        409,
        'ALREADY_ENROLLED',
        `Member ${input.memberId} is already enrolled in class ${input.classId}.`
      );
    }

    const enrolledCount = await db
      .collection('class_enrollments')
      .countDocuments({ class_id: classOid, status: 'ENROLLED' });

    if (enrolledCount >= classDoc.max_capacity) {
      throw new AppError(
        409,
        'CLASS_AT_CAPACITY',
        `Workout class ${input.classId} has reached its max capacity of ${classDoc.max_capacity}.`
      );
    }

    if (existing) {
      await db.collection('class_enrollments').updateOne(
        { member_id: memberOid, class_id: classOid },
        { $set: { status: 'ENROLLED', enrolled_at: new Date() } }
      );
    } else {
      await db.collection('class_enrollments').insertOne({
        member_id: memberOid,
        class_id: classOid,
        enrolled_at: new Date(),
        status: 'ENROLLED',
      });
    }

    const rows = await this.listEnrollments({
      memberId: input.memberId,
      classId: input.classId,
    });
    return rows[0];
  }

  async dropEnrollment(memberIdStr: string, classIdStr: string): Promise<void> {
    const db = await getMongoDb();
    const res = await db.collection('class_enrollments').deleteOne({
      member_id: toObjectId(memberIdStr, 'memberId'),
      class_id: toObjectId(classIdStr, 'classId'),
    });
    if (res.deletedCount === 0) {
      throw new AppError(
        404,
        'ENROLLMENT_NOT_FOUND',
        `Enrollment for member ${memberIdStr} in class ${classIdStr} not found.`
      );
    }
  }
}
