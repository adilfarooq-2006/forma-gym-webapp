import { z } from 'zod';

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format.');

export const cnicSchema = z
  .string()
  .trim()
  .regex(/^\d{5}-\d{7}-\d$/, 'CNIC must match 12345-1234567-1 format.');

export const phonesArraySchema = z
  .array(z.string().trim().min(3).max(20))
  .min(1, 'At least one phone number is required.');

export const createMemberSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(150),
  cnic: cnicSchema,
  dateOfBirth: dateStringSchema,
  phones: phonesArraySchema,
  planId: z.string().trim().min(1),
  joinDate: dateStringSchema.optional(),
  membershipStatus: z.enum(['ACTIVE', 'EXPIRED', 'FROZEN']).default('ACTIVE'),
  lockerId: z.string().trim().min(1).nullable().optional(),
});

export const updateMemberSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().max(150).optional(),
    cnic: cnicSchema.optional(),
    dateOfBirth: dateStringSchema.optional(),
    phones: phonesArraySchema.optional(),
    planId: z.string().trim().min(1).optional(),
    joinDate: dateStringSchema.optional(),
    membershipStatus: z.enum(['ACTIVE', 'EXPIRED', 'FROZEN']).optional(),
    lockerId: z.string().trim().min(1).nullable().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided for update.',
  });

export type CreateMemberInput = z.infer<typeof createMemberSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
