import { z } from "zod";

export const memberEmailSchema = z
  .string()
  .trim()
  .min(3)
  .max(320)
  .transform((value) => value.toLowerCase())
  .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), { message: "E-mail inválido" });

export const listMembersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: z.enum(["invited", "active", "inactive", "deleted"]).optional(),
  sort: z.enum(["createdAt", "email", "name", "status", "activatedAt"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export const inviteMemberSchema = z.object({
  email: memberEmailSchema,
  name: z.string().trim().max(120).optional(),
  roleIds: z.array(z.string().uuid()).max(20).optional(),
});

export const assignRolesSchema = z.object({
  roleIds: z.array(z.string().uuid()).max(20),
});

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(20).max(200),
  name: z.string().trim().min(2).max(120).optional(),
  password: z.string().min(8).max(128).optional(),
});
