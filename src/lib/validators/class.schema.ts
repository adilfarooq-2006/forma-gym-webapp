import { z } from 'zod';

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'startTime must be in HH:mm 24-hour format.');

export const createClassSchema = z.object({
  className: z.string().trim().min(1).max(100),
  category: z.enum(['STRENGTH', 'CARDIO', 'HIIT', 'YOGA']),
  trainerId: z.string().trim().min(1),
  scheduleDay: z.string().trim().min(1).max(15),
  startTime: timeSchema,
  maxCapacity: z.coerce.number().int().positive(),
});

export const updateClassSchema = z
  .object({
    className: z.string().trim().min(1).max(100).optional(),
    category: z.enum(['STRENGTH', 'CARDIO', 'HIIT', 'YOGA']).optional(),
    trainerId: z.string().trim().min(1).optional(),
    scheduleDay: z.string().trim().min(1).max(15).optional(),
    startTime: timeSchema.optional(),
    maxCapacity: z.coerce.number().int().positive().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided for update.',
  });

export const createEnrollmentSchema = z.object({
  memberId: z.string().trim().min(1),
  classId: z.string().trim().min(1),
});

export type CreateClassInput = z.infer<typeof createClassSchema>;
export type UpdateClassInput = z.infer<typeof updateClassSchema>;
export type CreateEnrollmentInput = z.infer<typeof createEnrollmentSchema>;
