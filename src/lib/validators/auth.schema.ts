import { z } from 'zod';

export const loginSchema = z.object({
  username: z.string().trim().min(2).max(80),
  password: z.string().min(1).max(200),
  engine: z.enum(['sql', 'mongo']).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
