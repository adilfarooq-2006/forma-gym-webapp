import { queryPg, withPgTransaction } from '@/db/postgres';
import { AppError } from '@/lib/errors';
import type {
  CreateClassInput,
  CreateEnrollmentInput,
  UpdateClassInput,
} from '@/lib/validators/class.schema';
import type { ClassEnrollmentDTO, WorkoutClassDTO } from '@/types/gym';
import type { IClassesRepo } from '@/repos/types';
import { parsePgIntId } from '@/repos/sql/auth.sql.repo';

interface ClassRow {
  class_id: number;
  class_name: string;
  category: 'STRENGTH' | 'CARDIO' | 'HIIT' | 'YOGA';
  trainer_id: number;
  trainer_name: string;
  schedule_day: string;
  start_time: string;
  max_capacity: number;
  enrolled_count: number;
}

interface EnrollmentRow {
  member_id: number;
  member_name: string;
  class_id: number;
  class_name: string;
  enrolled_at: Date | string;
  status: 'ENROLLED' | 'COMPLETED' | 'DROPPED';
}

function mapClass(row: ClassRow): WorkoutClassDTO {
  return {
    id: String(row.class_id),
    className: row.class_name,
    category: row.category,
    trainerId: String(row.trainer_id),
    trainerName: row.trainer_name,
    scheduleDay: row.schedule_day,
    startTime: row.start_time,
    maxCapacity: Number(row.max_capacity),
    enrolledCount: Number(row.enrolled_count),
  };
}

function mapEnrollment(row: EnrollmentRow): ClassEnrollmentDTO {
  return {
    memberId: String(row.member_id),
    memberName: row.member_name,
    classId: String(row.class_id),
    className: row.class_name,
    enrolledAt:
      row.enrolled_at instanceof Date
        ? row.enrolled_at.toISOString()
        : new Date(row.enrolled_at).toISOString(),
    status: row.status,
  };
}

const CLASS_SELECT_SQL = `
  SELECT
    wc.class_id,
    wc.class_name,
    wc.category,
    wc.trainer_id,
    p.full_name AS trainer_name,
    wc.schedule_day,
    TO_CHAR(wc.start_time, 'HH24:MI') AS start_time,
    wc.max_capacity,
    (SELECT COUNT(*)::INT FROM class_enrollments ce
     WHERE ce.class_id = wc.class_id AND ce.status = 'ENROLLED') AS enrolled_count
  FROM workout_classes wc
  JOIN trainers t ON t.person_id = wc.trainer_id
  JOIN persons p ON p.person_id = t.person_id
`;

export class SqlClassesRepo implements IClassesRepo {
  async list(): Promise<WorkoutClassDTO[]> {
    const res = await queryPg<ClassRow>(`${CLASS_SELECT_SQL} ORDER BY wc.class_id ASC`);
    return res.rows.map(mapClass);
  }

  async getById(id: string): Promise<WorkoutClassDTO | null> {
    const classId = parsePgIntId(id, 'classId');
    const res = await queryPg<ClassRow>(`${CLASS_SELECT_SQL} WHERE wc.class_id = $1`, [classId]);
    return res.rows[0] ? mapClass(res.rows[0]) : null;
  }

  async create(input: CreateClassInput): Promise<WorkoutClassDTO> {
    const trainerId = parsePgIntId(input.trainerId, 'trainerId');
    const trainerCheck = await queryPg('SELECT 1 FROM trainers WHERE person_id = $1', [trainerId]);
    if (trainerCheck.rowCount === 0) {
      throw new AppError(404, 'TRAINER_NOT_FOUND', `Trainer ${input.trainerId} not found.`);
    }

    const res = await queryPg<{ class_id: number }>(
      `INSERT INTO workout_classes (class_name, category, trainer_id, schedule_day, start_time, max_capacity)
       VALUES ($1, $2, $3, $4, $5::time, $6)
       RETURNING class_id`,
      [
        input.className,
        input.category,
        trainerId,
        input.scheduleDay,
        input.startTime,
        input.maxCapacity,
      ]
    );
    return (await this.getById(String(res.rows[0].class_id)))!;
  }

  async update(id: string, input: UpdateClassInput): Promise<WorkoutClassDTO> {
    const classId = parsePgIntId(id, 'classId');
    const sets: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (input.className !== undefined) {
      sets.push(`class_name = $${idx++}`);
      values.push(input.className);
    }
    if (input.category !== undefined) {
      sets.push(`category = $${idx++}`);
      values.push(input.category);
    }
    if (input.trainerId !== undefined) {
      const trainerId = parsePgIntId(input.trainerId, 'trainerId');
      const trainerCheck = await queryPg('SELECT 1 FROM trainers WHERE person_id = $1', [trainerId]);
      if (trainerCheck.rowCount === 0) {
        throw new AppError(404, 'TRAINER_NOT_FOUND', `Trainer ${input.trainerId} not found.`);
      }
      sets.push(`trainer_id = $${idx++}`);
      values.push(trainerId);
    }
    if (input.scheduleDay !== undefined) {
      sets.push(`schedule_day = $${idx++}`);
      values.push(input.scheduleDay);
    }
    if (input.startTime !== undefined) {
      sets.push(`start_time = $${idx++}::time`);
      values.push(input.startTime);
    }
    if (input.maxCapacity !== undefined) {
      sets.push(`max_capacity = $${idx++}`);
      values.push(input.maxCapacity);
    }

    values.push(classId);
    const res = await queryPg(
      `UPDATE workout_classes SET ${sets.join(', ')} WHERE class_id = $${idx}`,
      values
    );
    if (res.rowCount === 0) {
      throw new AppError(404, 'CLASS_NOT_FOUND', `Workout class ${id} not found.`);
    }
    return (await this.getById(id))!;
  }

  async delete(id: string): Promise<void> {
    const classId = parsePgIntId(id, 'classId');
    const res = await queryPg('DELETE FROM workout_classes WHERE class_id = $1', [classId]);
    if (res.rowCount === 0) {
      throw new AppError(404, 'CLASS_NOT_FOUND', `Workout class ${id} not found.`);
    }
  }

  async listEnrollments(filters?: {
    classId?: string;
    memberId?: string;
  }): Promise<ClassEnrollmentDTO[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    let idx = 1;

    if (filters?.classId) {
      conditions.push(`ce.class_id = $${idx++}`);
      params.push(parsePgIntId(filters.classId, 'classId'));
    }
    if (filters?.memberId) {
      conditions.push(`ce.member_id = $${idx++}`);
      params.push(parsePgIntId(filters.memberId, 'memberId'));
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await queryPg<EnrollmentRow>(
      `SELECT ce.member_id, p.full_name AS member_name, ce.class_id, wc.class_name,
              ce.enrolled_at, ce.status
       FROM class_enrollments ce
       JOIN persons p ON p.person_id = ce.member_id
       JOIN workout_classes wc ON wc.class_id = ce.class_id
       ${where}
       ORDER BY ce.enrolled_at DESC`,
      params
    );
    return res.rows.map(mapEnrollment);
  }

  async enrollMember(input: CreateEnrollmentInput): Promise<ClassEnrollmentDTO> {
    const memberId = parsePgIntId(input.memberId, 'memberId');
    const classId = parsePgIntId(input.classId, 'classId');

    await withPgTransaction(async (client) => {
      const memberCheck = await client.query(
        'SELECT 1 FROM members WHERE person_id = $1',
        [memberId]
      );
      if (memberCheck.rowCount === 0) {
        throw new AppError(404, 'MEMBER_NOT_FOUND', `Member ${input.memberId} not found.`);
      }

      const classRes = await client.query<{ max_capacity: number }>(
        'SELECT max_capacity FROM workout_classes WHERE class_id = $1 FOR UPDATE',
        [classId]
      );
      if (!classRes.rows[0]) {
        throw new AppError(404, 'CLASS_NOT_FOUND', `Workout class ${input.classId} not found.`);
      }

      const existing = await client.query<{ status: string }>(
        'SELECT status FROM class_enrollments WHERE member_id = $1 AND class_id = $2',
        [memberId, classId]
      );
      if (existing.rows[0] && existing.rows[0].status === 'ENROLLED') {
        throw new AppError(
          409,
          'ALREADY_ENROLLED',
          `Member ${input.memberId} is already enrolled in class ${input.classId}.`
        );
      }

      const countRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::INT AS cnt FROM class_enrollments
         WHERE class_id = $1 AND status = 'ENROLLED'`,
        [classId]
      );
      if (countRes.rows[0].cnt >= classRes.rows[0].max_capacity) {
        throw new AppError(
          409,
          'CLASS_AT_CAPACITY',
          `Workout class ${input.classId} has reached its max capacity of ${classRes.rows[0].max_capacity}.`
        );
      }

      if (existing.rows[0]) {
        await client.query(
          `UPDATE class_enrollments SET status = 'ENROLLED', enrolled_at = NOW()
           WHERE member_id = $1 AND class_id = $2`,
          [memberId, classId]
        );
      } else {
        await client.query(
          `INSERT INTO class_enrollments (member_id, class_id, status)
           VALUES ($1, $2, 'ENROLLED')`,
          [memberId, classId]
        );
      }
    });

    const rows = await this.listEnrollments({
      memberId: String(memberId),
      classId: String(classId),
    });
    return rows[0];
  }

  async dropEnrollment(memberIdStr: string, classIdStr: string): Promise<void> {
    const memberId = parsePgIntId(memberIdStr, 'memberId');
    const classId = parsePgIntId(classIdStr, 'classId');

    const res = await queryPg(
      'DELETE FROM class_enrollments WHERE member_id = $1 AND class_id = $2',
      [memberId, classId]
    );
    if (res.rowCount === 0) {
      throw new AppError(
        404,
        'ENROLLMENT_NOT_FOUND',
        `Enrollment for member ${memberIdStr} in class ${classIdStr} not found.`
      );
    }
  }
}
