import { z } from 'zod';

export const createSponsorSchema = z.object({
  companyName: z.string().trim().min(1).max(120),
  contactEmail: z.string().trim().email().max(150),
  contactPhone: z.string().trim().min(3).max(20),
  taxId: z.string().trim().min(1).max(30),
});

export const updateSponsorSchema = z
  .object({
    companyName: z.string().trim().min(1).max(120).optional(),
    contactEmail: z.string().trim().email().max(150).optional(),
    contactPhone: z.string().trim().min(3).max(20).optional(),
    taxId: z.string().trim().min(1).max(30).optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided for update.',
  });

export const createPaymentSchema = z
  .object({
    payerType: z.enum(['MEMBER', 'CORPORATE_SPONSOR']),
    payerEntityId: z.string().trim().min(1).optional(),
    memberId: z.string().trim().min(1).optional(),
    sponsorId: z.string().trim().min(1).optional(),
    planId: z.string().trim().min(1),
    amount: z.coerce.number().positive(),
    paymentMethod: z.enum(['CASH', 'CARD', 'BANK_TRANSFER', 'RAAST']),
    status: z.enum(['PAID', 'PENDING', 'REFUNDED']).default('PAID'),
  })
  .superRefine((data, ctx) => {
    const resolved =
      data.payerEntityId ||
      (data.payerType === 'MEMBER' ? data.memberId : data.sponsorId);
    if (!resolved) {
      ctx.addIssue({
        code: 'custom',
        path: ['payerEntityId'],
        message: 'payerEntityId (or matching memberId/sponsorId) is required.',
      });
    }
  })
  .transform((data) => ({
    payerType: data.payerType,
    payerEntityId:
      data.payerEntityId ??
      (data.payerType === 'MEMBER' ? data.memberId! : data.sponsorId!),
    planId: data.planId,
    amount: data.amount,
    paymentMethod: data.paymentMethod,
    status: data.status,
  }));

export const updatePaymentSchema = z
  .object({
    status: z.enum(['PAID', 'PENDING', 'REFUNDED']).optional(),
    paymentMethod: z.enum(['CASH', 'CARD', 'BANK_TRANSFER', 'RAAST']).optional(),
    amount: z.coerce.number().positive().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided for update.',
  });

export type CreateSponsorInput = z.infer<typeof createSponsorSchema>;
export type UpdateSponsorInput = z.infer<typeof updateSponsorSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type UpdatePaymentInput = z.infer<typeof updatePaymentSchema>;
