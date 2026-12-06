import { z } from 'zod';

export const createLockerSchema = z.object({
  lockerNumber: z.string().trim().min(1).max(15),
  zone: z.enum(['MENS', 'WOMENS', 'VIP']),
  monthlyRent: z.coerce.number().min(0),
});

export const updateLockerSchema = z
  .object({
    lockerNumber: z.string().trim().min(1).max(15).optional(),
    zone: z.enum(['MENS', 'WOMENS', 'VIP']).optional(),
    monthlyRent: z.coerce.number().min(0).optional(),
    assignedMemberId: z.string().trim().min(1).nullable().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided for update.',
  });

export type CreateLockerInput = z.infer<typeof createLockerSchema>;
export type UpdateLockerInput = z.infer<typeof updateLockerSchema>;
