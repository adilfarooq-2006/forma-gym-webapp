import { z } from 'zod';
import { cnicSchema, dateStringSchema, phonesArraySchema } from '@/lib/validators/member.schema';

export const certificationSchema = z.object({
  name: z.string().trim().min(1).max(100),
  issuedYear: z.coerce.number().int().min(1990).max(2030),
});

export const staffRoleSchema = z.enum(['TRAINER', 'RECEPTIONIST', 'FACILITY_MANAGER']);
export const shiftTimingSchema = z.enum(['MORNING', 'EVENING', 'NIGHT']);

export const createStaffSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(150),
    cnic: cnicSchema,
    dateOfBirth: dateStringSchema,
    phones: phonesArraySchema,
    hireDate: dateStringSchema.optional(),
    baseSalary: z.coerce.number().positive(),
    staffRole: staffRoleSchema,
    // Trainer fields
    specialization: z.string().trim().min(1).max(80).nullable().optional(),
    hourlyRate: z.coerce.number().min(0).nullable().optional(),
    certifications: z.array(certificationSchema).optional(),
    // Receptionist fields
    shiftTiming: shiftTimingSchema.nullable().optional(),
    deskNumber: z.string().trim().min(1).max(10).nullable().optional(),
    // FacilityManager fields
    managedZone: z.string().trim().min(1).max(60).nullable().optional(),
    budgetLimit: z.coerce.number().min(0).nullable().optional(),
    // Overlapping (O) / Multiple Inheritance
    isAlsoMember: z.boolean().default(false),
    planId: z.string().trim().min(1).nullable().optional(),
    employeeDiscountPct: z.coerce.number().int().min(0).max(100).nullable().optional(),
    approvedByManagerId: z.string().trim().min(1).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.staffRole === 'TRAINER') {
      if (!data.specialization) {
        ctx.addIssue({
          code: 'custom',
          path: ['specialization'],
          message: 'Specialization is required for TRAINER staff.',
        });
      }
      if (data.hourlyRate === undefined || data.hourlyRate === null) {
        ctx.addIssue({
          code: 'custom',
          path: ['hourlyRate'],
          message: 'Hourly rate is required for TRAINER staff.',
        });
      }
    } else if (data.staffRole === 'RECEPTIONIST') {
      if (!data.shiftTiming) {
        ctx.addIssue({
          code: 'custom',
          path: ['shiftTiming'],
          message: 'Shift timing is required for RECEPTIONIST staff.',
        });
      }
      if (!data.deskNumber) {
        ctx.addIssue({
          code: 'custom',
          path: ['deskNumber'],
          message: 'Desk number is required for RECEPTIONIST staff.',
        });
      }
    } else if (data.staffRole === 'FACILITY_MANAGER') {
      if (!data.managedZone) {
        ctx.addIssue({
          code: 'custom',
          path: ['managedZone'],
          message: 'Managed zone is required for FACILITY_MANAGER staff.',
        });
      }
      if (data.budgetLimit === undefined || data.budgetLimit === null) {
        ctx.addIssue({
          code: 'custom',
          path: ['budgetLimit'],
          message: 'Budget limit is required for FACILITY_MANAGER staff.',
        });
      }
    }

    if (data.isAlsoMember && !data.planId) {
      ctx.addIssue({
        code: 'custom',
        path: ['planId'],
        message: 'planId is required when isAlsoMember is true (Total Participation in SubscribesTo).',
      });
    }
  });

export const updateStaffSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().max(150).optional(),
    cnic: cnicSchema.optional(),
    dateOfBirth: dateStringSchema.optional(),
    phones: phonesArraySchema.optional(),
    hireDate: dateStringSchema.optional(),
    baseSalary: z.coerce.number().positive().optional(),
    staffRole: staffRoleSchema.optional(),
    specialization: z.string().trim().min(1).max(80).nullable().optional(),
    hourlyRate: z.coerce.number().min(0).nullable().optional(),
    certifications: z.array(certificationSchema).optional(),
    shiftTiming: shiftTimingSchema.nullable().optional(),
    deskNumber: z.string().trim().min(1).max(10).nullable().optional(),
    managedZone: z.string().trim().min(1).max(60).nullable().optional(),
    budgetLimit: z.coerce.number().min(0).nullable().optional(),
    isAlsoMember: z.boolean().optional(),
    planId: z.string().trim().min(1).nullable().optional(),
    employeeDiscountPct: z.coerce.number().int().min(0).max(100).nullable().optional(),
    approvedByManagerId: z.string().trim().min(1).nullable().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided for update.',
  });

export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
