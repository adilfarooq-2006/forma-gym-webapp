import { z } from 'zod';

export const createPlanSchema = z.object({
  planName: z.string().trim().min(1).max(80),
  durationMonths: z.coerce.number().int().positive(),
  monthlyFee: z.coerce.number().min(0),
  includesClasses: z.boolean().default(false),
  description: z.string().trim().max(500).optional(),
});

export const updatePlanSchema = z
  .object({
    planName: z.string().trim().min(1).max(80).optional(),
    durationMonths: z.coerce.number().int().positive().optional(),
    monthlyFee: z.coerce.number().min(0).optional(),
    includesClasses: z.boolean().optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided for update.',
  });

export type CreatePlanInput = z.infer<typeof createPlanSchema>;
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;
