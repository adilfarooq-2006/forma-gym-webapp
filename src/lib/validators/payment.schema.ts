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

export const paymentMethodSchema = z.enum(['CASH', 'CARD', 'BANK_TRANSFER', 'RAAST']);
export const paymentStatusSchema = z.enum(['PAID', 'UNPAID']);

export const generateMonthlyFeesSchema = z.object({
  billingMonth: z.coerce.number().int().min(1).max(12),
  billingYear: z.coerce.number().int().min(2000).max(2100),
});

export const createPaymentSchema = z
  .object({
    payerType: z.enum(['MEMBER', 'CORPORATE_SPONSOR']),
    payerEntityId: z.string().trim().min(1).optional(),
    memberId: z.string().trim().min(1).optional(),
    sponsorId: z.string().trim().min(1).optional(),
    planId: z.string().trim().min(1),
    billingMonth: z.coerce.number().int().min(1).max(12).optional(),
    billingYear: z.coerce.number().int().min(2000).max(2100).optional(),
    amount: z.coerce.number().positive(),
    paymentMethod: paymentMethodSchema.nullable().optional(),
    status: paymentStatusSchema.default('PAID'),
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
    if (data.status === 'PAID' && !data.paymentMethod) {
      ctx.addIssue({
        code: 'custom',
        path: ['paymentMethod'],
        message: 'paymentMethod is required when status is PAID.',
      });
    }
  })
  .transform((data) => {
    const now = new Date();
    return {
      payerType: data.payerType,
      payerEntityId:
        data.payerEntityId ??
        (data.payerType === 'MEMBER' ? data.memberId! : data.sponsorId!),
      planId: data.planId,
      billingMonth: data.billingMonth ?? now.getUTCMonth() + 1,
      billingYear: data.billingYear ?? now.getUTCFullYear(),
      amount: data.amount,
      paymentMethod: data.status === 'UNPAID' ? null : (data.paymentMethod ?? null),
      status: data.status,
    };
  });

export const updatePaymentSchema = z
  .object({
    status: paymentStatusSchema.optional(),
    paymentMethod: paymentMethodSchema.nullable().optional(),
    amount: z.coerce.number().positive().optional(),
  })
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'At least one field must be provided for update.',
      });
    }
    if (data.status === 'PAID' && data.paymentMethod === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['paymentMethod'],
        message: 'paymentMethod is required when marking a payment as PAID.',
      });
    }
  });

export type CreateSponsorInput = z.infer<typeof createSponsorSchema>;
export type UpdateSponsorInput = z.infer<typeof updateSponsorSchema>;
export type GenerateMonthlyFeesInput = z.infer<typeof generateMonthlyFeesSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type UpdatePaymentInput = z.infer<typeof updatePaymentSchema>;
