import type { ObjectId } from 'mongodb';
import { getMongoDb, toObjectId } from '@/db/mongo';
import { AppError } from '@/lib/errors';
import type { CreateStaffInput, UpdateStaffInput } from '@/lib/validators/staff.schema';
import type { StaffDTO, StaffRole } from '@/types/gym';
import type { IStaffRepo } from '@/repos/types';

interface StaffDoc {
  _id: ObjectId;
  full_name: string;
  email: string;
  cnic: string;
  date_of_birth: string;
  phones: string[];
  staff_profile?: {
    hire_date: string;
    base_salary: number;
    staff_role: StaffRole;
    subtype_details: {
      specialization?: string;
      hourly_rate?: number;
      shift_timing?: 'MORNING' | 'EVENING' | 'NIGHT';
      desk_number?: string;
      managed_zone?: string;
      budget_limit?: number;
    };
    certifications?: Array<{ name: string; issued_year: number }>;
  } | null;
  member_profile?: unknown;
  staff_member_perk?: {
    employee_discount_pct: number;
    approved_by_manager_id?: ObjectId | null;
  } | null;
}

function mapStaff(doc: StaffDoc): StaffDTO {
  const sp = doc.staff_profile!;
  const sub = sp.subtype_details || {};

  return {
    id: doc._id.toHexString(),
    fullName: doc.full_name,
    email: doc.email,
    cnic: doc.cnic,
    dateOfBirth: doc.date_of_birth,
    phones: Array.isArray(doc.phones) ? doc.phones : [],
    hireDate: sp.hire_date,
    baseSalary: Number(sp.base_salary),
    staffRole: sp.staff_role,
    specialization: sub.specialization ?? null,
    hourlyRate: sub.hourly_rate !== undefined ? Number(sub.hourly_rate) : null,
    certifications: Array.isArray(sp.certifications)
      ? sp.certifications.map((c) => ({ name: c.name, issuedYear: Number(c.issued_year) }))
      : [],
    shiftTiming: sub.shift_timing ?? null,
    deskNumber: sub.desk_number ?? null,
    managedZone: sub.managed_zone ?? null,
    budgetLimit: sub.budget_limit !== undefined ? Number(sub.budget_limit) : null,
    isAlsoMember: Boolean(doc.member_profile),
    employeeDiscountPct:
      doc.staff_member_perk?.employee_discount_pct !== undefined
        ? Number(doc.staff_member_perk.employee_discount_pct)
        : null,
  };
}

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export class MongoStaffRepo implements IStaffRepo {
  async list(filters?: { role?: StaffRole | string }): Promise<StaffDTO[]> {
    const db = await getMongoDb();
    const query: Record<string, unknown> = {
      staff_profile: { $exists: true, $ne: null },
    };

    if (filters?.role && filters.role !== 'ALL') {
      query['staff_profile.staff_role'] = filters.role;
    }

    const docs = await db
      .collection<StaffDoc>('persons')
      .find(query)
      .sort({ _id: -1 })
      .toArray();
    return docs.map(mapStaff);
  }

  async getById(id: string): Promise<StaffDTO | null> {
    const db = await getMongoDb();
    const doc = await db.collection<StaffDoc>('persons').findOne({
      _id: toObjectId(id, 'staffId'),
      staff_profile: { $exists: true, $ne: null },
    });
    return doc ? mapStaff(doc) : null;
  }

  async create(input: CreateStaffInput): Promise<StaffDTO> {
    const db = await getMongoDb();
    const uniquePhones = [...new Set(input.phones.map((p) => p.trim()).filter(Boolean))];

    let subtypeDetails: Record<string, unknown> = {};
    if (input.staffRole === 'TRAINER') {
      subtypeDetails = {
        specialization: input.specialization!,
        hourly_rate: input.hourlyRate!,
      };
    } else if (input.staffRole === 'RECEPTIONIST') {
      subtypeDetails = {
        shift_timing: input.shiftTiming!,
        desk_number: input.deskNumber!,
      };
    } else {
      subtypeDetails = {
        managed_zone: input.managedZone!,
        budget_limit: input.budgetLimit!,
      };
    }

    const staffProfile: Record<string, unknown> = {
      hire_date: input.hireDate ?? todayYmd(),
      base_salary: input.baseSalary,
      staff_role: input.staffRole,
      subtype_details: subtypeDetails,
    };

    if (input.staffRole === 'TRAINER') {
      staffProfile.certifications = (input.certifications ?? []).map((c) => ({
        name: c.name,
        issued_year: c.issuedYear,
      }));
    }

    const doc: Record<string, unknown> = {
      full_name: input.fullName,
      email: input.email,
      cnic: input.cnic,
      date_of_birth: input.dateOfBirth,
      phones: uniquePhones,
      staff_profile: staffProfile,
      created_at: new Date(),
    };

    if (input.isAlsoMember) {
      const planOid = toObjectId(input.planId!, 'planId');
      const planDoc = await db.collection('membership_plans').findOne({ _id: planOid });
      if (!planDoc) {
        throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${input.planId} not found.`);
      }

      let managerOid: ObjectId | null = null;
      if (input.approvedByManagerId) {
        managerOid = toObjectId(input.approvedByManagerId, 'approvedByManagerId');
        const mgrDoc = await db.collection('persons').findOne({
          _id: managerOid,
          'staff_profile.staff_role': 'FACILITY_MANAGER',
        });
        if (!mgrDoc) {
          throw new AppError(
            404,
            'MANAGER_NOT_FOUND',
            `Approving facility manager ${input.approvedByManagerId} not found.`
          );
        }
      }

      doc.member_profile = {
        plan_id: planOid,
        join_date: todayYmd(),
        membership_status: 'ACTIVE',
      };
      doc.staff_member_perk = {
        employee_discount_pct: input.employeeDiscountPct ?? 25,
        approved_by_manager_id: managerOid,
      };
    }

    const res = await db.collection('persons').insertOne(doc);
    return (await this.getById(res.insertedId.toHexString()))!;
  }

  async update(id: string, input: UpdateStaffInput): Promise<StaffDTO> {
    const db = await getMongoDb();
    const personOid = toObjectId(id, 'staffId');

    const existing = await db.collection<StaffDoc>('persons').findOne({
      _id: personOid,
      staff_profile: { $exists: true, $ne: null },
    });
    if (!existing) {
      throw new AppError(404, 'STAFF_NOT_FOUND', `Staff member ${id} not found.`);
    }

    const currentRole = existing.staff_profile!.staff_role;
    if (input.staffRole !== undefined && input.staffRole !== currentRole) {
      throw new AppError(
        409,
        'DISJOINT_ROLE_IMMUTABLE',
        `Cannot mutate disjoint staffRole from ${currentRole} to ${input.staffRole} in-place.`
      );
    }

    const setFields: Record<string, unknown> = {};
    const unsetFields: Record<string, ''> = {};

    if (input.fullName !== undefined) setFields.full_name = input.fullName;
    if (input.email !== undefined) setFields.email = input.email;
    if (input.cnic !== undefined) setFields.cnic = input.cnic;
    if (input.dateOfBirth !== undefined) setFields.date_of_birth = input.dateOfBirth;
    if (input.phones !== undefined) {
      setFields.phones = [...new Set(input.phones.map((p) => p.trim()).filter(Boolean))];
    }
    if (input.hireDate !== undefined) setFields['staff_profile.hire_date'] = input.hireDate;
    if (input.baseSalary !== undefined) setFields['staff_profile.base_salary'] = input.baseSalary;

    if (currentRole === 'TRAINER') {
      if (input.specialization !== undefined && input.specialization !== null) {
        setFields['staff_profile.subtype_details.specialization'] = input.specialization;
      }
      if (input.hourlyRate !== undefined && input.hourlyRate !== null) {
        setFields['staff_profile.subtype_details.hourly_rate'] = input.hourlyRate;
      }
      if (input.certifications !== undefined) {
        setFields['staff_profile.certifications'] = input.certifications.map((c) => ({
          name: c.name,
          issued_year: c.issuedYear,
        }));
      }
    } else if (currentRole === 'RECEPTIONIST') {
      if (input.shiftTiming !== undefined && input.shiftTiming !== null) {
        setFields['staff_profile.subtype_details.shift_timing'] = input.shiftTiming;
      }
      if (input.deskNumber !== undefined && input.deskNumber !== null) {
        setFields['staff_profile.subtype_details.desk_number'] = input.deskNumber;
      }
    } else if (currentRole === 'FACILITY_MANAGER') {
      if (input.managedZone !== undefined && input.managedZone !== null) {
        setFields['staff_profile.subtype_details.managed_zone'] = input.managedZone;
      }
      if (input.budgetLimit !== undefined && input.budgetLimit !== null) {
        setFields['staff_profile.subtype_details.budget_limit'] = input.budgetLimit;
      }
    }

    const alreadyMember = Boolean(existing.member_profile);
    if (input.isAlsoMember === true && !alreadyMember) {
      if (!input.planId) {
        throw new AppError(400, 'PLAN_REQUIRED', 'planId is required when enabling isAlsoMember.');
      }
      const planOid = toObjectId(input.planId, 'planId');
      const planDoc = await db.collection('membership_plans').findOne({ _id: planOid });
      if (!planDoc) {
        throw new AppError(404, 'PLAN_NOT_FOUND', `Membership plan ${input.planId} not found.`);
      }
      setFields.member_profile = {
        plan_id: planOid,
        join_date: todayYmd(),
        membership_status: 'ACTIVE',
      };
      setFields.staff_member_perk = {
        employee_discount_pct: input.employeeDiscountPct ?? 25,
        approved_by_manager_id: null,
      };
    } else if (input.isAlsoMember === false && alreadyMember) {
      unsetFields.member_profile = '';
      unsetFields.staff_member_perk = '';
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
    } else if (
      alreadyMember &&
      input.employeeDiscountPct !== undefined &&
      input.employeeDiscountPct !== null
    ) {
      setFields['staff_member_perk.employee_discount_pct'] = input.employeeDiscountPct;
    }

    const updateOp: Record<string, unknown> = {};
    if (Object.keys(setFields).length > 0) updateOp.$set = setFields;
    if (Object.keys(unsetFields).length > 0) updateOp.$unset = unsetFields;

    if (Object.keys(updateOp).length > 0) {
      await db.collection('persons').updateOne({ _id: personOid }, updateOp);
    }

    return (await this.getById(id))!;
  }

  async delete(id: string): Promise<void> {
    const db = await getMongoDb();
    const personOid = toObjectId(id, 'staffId');

    const existing = await db.collection<StaffDoc>('persons').findOne({
      _id: personOid,
      staff_profile: { $exists: true, $ne: null },
    });
    if (!existing) {
      throw new AppError(404, 'STAFF_NOT_FOUND', `Staff member ${id} not found.`);
    }

    const classCount = await db
      .collection('workout_classes')
      .countDocuments({ trainer_id: personOid });
    if (classCount > 0) {
      throw new AppError(
        409,
        'TRAINER_HAS_CLASSES',
        `Cannot delete staff member ${id}: assigned as instructor to ${classCount} workout class(es).`
      );
    }

    await db.collection('user_accounts').deleteMany({ person_id: personOid });

    if (existing.member_profile) {
      await db
        .collection('persons')
        .updateOne(
          { _id: personOid },
          { $unset: { staff_profile: '', staff_member_perk: '' } }
        );
    } else {
      await db.collection('persons').deleteOne({ _id: personOid });
    }
  }
}
