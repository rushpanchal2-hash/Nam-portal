import { z } from "zod";

const trimmed = (max: number) => z.string().trim().max(max);

export const usernameSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9._-]{3,40}$/, "Username must be 3 to 40 characters: letters, numbers, dot, dash or underscore.");

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters.")
  .max(128, "Password is too long.")
  .refine((p) => /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p), {
    message: "Password must include an uppercase letter, a lowercase letter and a number.",
  });

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Enter your username.").max(40),
  password: z.string().min(1, "Enter your password.").max(128),
});

export const createUserSchema = z.object({
  username: usernameSchema,
  email: z.email("Enter a valid email address.").max(200),
  role: z.enum(["branch", "area_manager", "regional_manager", "head_office", "admin"], { error: "Select a role." }),
  modules: z.array(z.enum(["petty_cash", "rent"])).min(1).max(2).optional(),
});

export const changePasswordSchema = z
  .object({
    current: z.string().min(1, "Enter your current password.").max(128),
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match.", path: ["confirm"] })
  .refine((v) => v.password !== v.current, { message: "New password must be different.", path: ["password"] });

export const ifscSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "IFSC must be 11 characters, e.g. HDFC0001234.");

const accountNumber = z
  .string()
  .trim()
  .regex(/^\d{6,20}$/, "Account number must be 6 to 20 digits.");

const money = z.coerce
  .number({ error: "Enter a valid amount." })
  .finite()
  .min(0, "Amount cannot be negative.")
  .max(10_000_000, "Amount is too large.");

const bankFields = {
  accountName: trimmed(120).min(2, "Enter the bank account holder name."),
  accountNumber,
  ifscCode: ifscSchema,
  bankName: trimmed(120).min(2, "Enter the bank name."),
  notes: trimmed(1000).optional(),
};

export const pettyCashItemSchema = z.object({
  group: z.number().int().min(0).max(20),
  sub: z.number().int().min(0).max(100),
  remarks: trimmed(300).optional(),
  quantity: money,
  rate: money,
});

export const pettyCashSchema = z.object({
  beneficiaryName: trimmed(120).min(2, "Enter the beneficiary name."),
  employeeCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,20}$/, "Employee code: letters and numbers only, up to 20."),
  ...bankFields,
  items: z.array(pettyCashItemSchema).min(1, "Enter at least one expense line.").max(200),
});

export const rentSchema = z.object({
  amount: money.refine((n) => n > 0, "Enter a valid rent amount."),
  ownerName: trimmed(120).min(2, "Enter the owner name."),
  beneficiaryName: trimmed(120).min(2, "Enter the beneficiary name."),
  ...bankFields,
});

/** A real calendar day as "YYYY-MM-DD". */
const isDay = (s: string) => /^20\d{2}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toJSON()?.slice(0, 10) === s;

export const agreementSchema = z.object({
  periodMonths: z.coerce
    .number({ error: "Enter the period in months." })
    .int("Enter whole months, for example 11.")
    .min(1, "Enter the period in months.")
    .max(1200, "The period is too long."),
  expiresOn: z.string().refine(isDay, "Enter the expiry date."),
});

export const remarksSchema = trimmed(500);
export const reasonSchema = trimmed(500).min(5, "Please give a reason (at least 5 characters).");
