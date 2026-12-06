import { z } from 'zod';

export const createAttendanceSchema = z.object({
  memberId: z.string().trim().min(1),
  entryMethod: z.enum(['RFID', 'BIOMETRIC', 'MANUAL']),
});

export const updateAttendanceSchema = z.object({
  action: z.literal('CHECK_OUT'),
});

export type CreateAttendanceInput = z.infer<typeof createAttendanceSchema>;
export type UpdateAttendanceInput = z.infer<typeof updateAttendanceSchema>;
