import { z } from "zod";

/** Shared by client forms and server actions; the server always re-validates. */

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "That email address is too long.")
  .email("Enter a valid email address, like name@example.com.");

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "Enter the name your group will see.")
  .max(80, "Use 80 characters or fewer.")
  .refine((s) => !/[<>]/.test(s), "Names can't include < or >.");

export const groupNameSchema = z
  .string()
  .trim()
  .min(1, "Give your group a name.")
  .max(80, "Use 80 characters or fewer.")
  .refine((s) => !/[<>]/.test(s), "Group names can't include < or >.");

export const uuidSchema = z.string().uuid();

export const idempotencyKeySchema = z.string().regex(/^[A-Za-z0-9_-]{16,80}$/);

export const loginTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
