import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  check,
  date,
  index,
  inet,
  integer,
  jsonb,
  numeric,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * All tables live in a private "afsl" schema. Supabase only exposes the "public"
 * schema through its REST API, so nothing here is reachable with the publishable key.
 * RLS is additionally enabled on every table (see drizzle migration 0001).
 */
export const afsl = pgSchema("afsl");

export const roleEnum = afsl.enum("role", [
  "pending",
  "branch",
  "area_manager",
  "regional_manager",
  "head_office",
  "admin",
]);
export const userStatusEnum = afsl.enum("user_status", [
  "pending",
  "approved",
  "rejected",
  "disabled",
]);
export const moduleEnum = afsl.enum("module", ["petty_cash", "rent"]);
export const submissionStatusEnum = afsl.enum("submission_status", [
  "pending_area_manager",
  "pending_regional_manager",
  "pending_head_office",
  "approved",
  "rejected_area_manager",
  "rejected_regional_manager",
  "rejected_head_office",
]);
export const resubmitStatusEnum = afsl.enum("resubmit_status", [
  "pending",
  "approved",
  "rejected",
]);

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = afsl.table(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    username: text("username").notNull(),
    usernameLower: text("username_lower").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: roleEnum("role").notNull().default("pending"),
    status: userStatusEnum("status").notNull().default("pending"),
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    /** Modules this user handles (Head Office can be limited to Petty Cash or Rent). */
    modules: moduleEnum("modules").array().notNull().default(sql`'{petty_cash,rent}'`),
    failedLoginCount: integer("failed_login_count").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_username_lower_uq").on(t.usernameLower),
    check("users_username_format", sql`${t.username} ~ '^[A-Za-z0-9._-]{3,40}$'`),
  ],
);

export const sessions = afsl.table(
  "sessions",
  {
    // HMAC-SHA256 of the random cookie token; the raw token is never stored.
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ip: inet("ip"),
    userAgent: text("user_agent"),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expires_idx").on(t.expiresAt)],
);

export const loginAttempts = afsl.table(
  "login_attempts",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    usernameLower: text("username_lower"),
    ip: inet("ip"),
    kind: text("kind").notNull().default("login"),
    success: boolean("success").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("login_attempts_ip_idx").on(t.ip, t.createdAt),
    index("login_attempts_user_idx").on(t.usernameLower, t.createdAt),
  ],
);

export const branchMappings = afsl.table(
  "branch_mappings",
  {
    branchUserId: uuid("branch_user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    areaManagerId: uuid("area_manager_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    updatedById: uuid("updated_by_id").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("branch_mappings_am_idx").on(t.areaManagerId)],
);

/** Each Area Manager reports to one Regional Manager; the branches follow their Area Manager. */
export const areaManagerMappings = afsl.table(
  "area_manager_mappings",
  {
    areaManagerId: uuid("area_manager_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    regionalManagerId: uuid("regional_manager_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    updatedById: uuid("updated_by_id").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("area_manager_mappings_rm_idx").on(t.regionalManagerId)],
);

/** Head Office's limit per Petty Cash item. A line above its limit sends the claim to the Regional Manager. */
export const pettyCashLimits = afsl.table(
  "petty_cash_limits",
  {
    /** "head|item", or "*" for every item without its own limit. */
    itemKey: text("item_key").primaryKey(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    updatedById: uuid("updated_by_id").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("petty_cash_limits_amount_check", sql`${t.amount} >= 0`)],
);

export const PAYMENT_MODES = ["regular", "voucher"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const submissions = afsl.table(
  "submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    module: moduleEnum("module").notNull(),
    branchUserId: uuid("branch_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    /** "YYYY-MM" in Asia/Kolkata, used for the one-per-month rule and reports. */
    monthKey: text("month_key").notNull(),
    status: submissionStatusEnum("status").notNull().default("pending_area_manager"),

    beneficiaryName: text("beneficiary_name").notNull(),
    designation: text("designation"),
    /** Petty Cash beneficiary's employee code. */
    employeeCode: text("employee_code"),
    ownerName: text("owner_name"),
    accountName: text("account_name").notNull(),
    /** AES-256-GCM ciphertext of the bank account number. */
    accountNumberEnc: text("account_number_enc").notNull(),
    accountLast4: text("account_last4").notNull(),
    ifscCode: text("ifsc_code").notNull(),
    bankName: text("bank_name").notNull(),
    notes: text("notes"),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    /** The branch's own total, kept once an Area Manager or Head Office corrects the amount. */
    originalAmount: numeric("original_amount", { precision: 14, scale: 2 }),
    /** Rent only: how Head Office paid it, chosen on final approval. */
    paymentMode: text("payment_mode").$type<PaymentMode>(),
    /** The Area Manager or Head Office corrected the amount before approving. */
    amModified: boolean("am_modified").notNull().default(false),
    hoModified: boolean("ho_modified").notNull().default(false),
    rmModified: boolean("rm_modified").notNull().default(false),
    /** An item was over its limit, so the Regional Manager decides instead of the Area Manager. */
    needsRm: boolean("needs_rm").notNull().default(false),

    amReviewerId: uuid("am_reviewer_id").references(() => users.id, { onDelete: "set null" }),
    amRemarks: text("am_remarks"),
    amReviewedAt: timestamp("am_reviewed_at", { withTimezone: true }),
    rmReviewerId: uuid("rm_reviewer_id").references(() => users.id, { onDelete: "set null" }),
    rmRemarks: text("rm_remarks"),
    rmReviewedAt: timestamp("rm_reviewed_at", { withTimezone: true }),
    hoReviewerId: uuid("ho_reviewer_id").references(() => users.id, { onDelete: "set null" }),
    hoRemarks: text("ho_remarks"),
    hoReviewedAt: timestamp("ho_reviewed_at", { withTimezone: true }),

    /** false = branch has an unseen decision on this submission. */
    branchNotified: boolean("branch_notified").notNull().default(true),
    /** false = area manager has an unseen rejection by the Regional Manager or Head Office. */
    amNotified: boolean("am_notified").notNull().default(true),
    /** false = the Regional Manager who approved it has an unseen Head Office rejection. */
    rmNotified: boolean("rm_notified").notNull().default(true),

    resubmitRequestId: uuid("resubmit_request_id"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("submissions_code_uq").on(t.code),
    index("submissions_branch_month_idx").on(t.branchUserId, t.module, t.monthKey),
    index("submissions_status_idx").on(t.status, t.module),
    check("submissions_ifsc_format", sql`${t.ifscCode} ~ '^[A-Z]{4}0[A-Z0-9]{6}$'`),
    check("submissions_amount_positive", sql`${t.amount} > 0`),
    check("submissions_payment_mode_check", sql`${t.paymentMode} IS NULL OR ${t.paymentMode} IN ('regular', 'voucher')`),
  ],
);

export const pettyCashItems = afsl.table(
  "petty_cash_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    slNo: integer("sl_no").notNull(),
    headOfAccount: text("head_of_account").notNull(),
    subHead: text("sub_head").notNull(),
    remarks: text("remarks"),
    quantity: numeric("quantity", { precision: 12, scale: 2 }).notNull(),
    rate: numeric("rate", { precision: 14, scale: 2 }).notNull(),
    total: numeric("total", { precision: 14, scale: 2 }).notNull(),
    /** The branch's own figures, kept once a reviewer corrects this line. */
    originalQuantity: numeric("original_quantity", { precision: 12, scale: 2 }),
    originalRate: numeric("original_rate", { precision: 14, scale: 2 }),
    originalTotal: numeric("original_total", { precision: 14, scale: 2 }),
    /** The item's limit when the claim was submitted; null means none was set. */
    approvalLimit: numeric("approval_limit", { precision: 14, scale: 2 }),
    position: integer("position").notNull(),
  },
  (t) => [index("petty_cash_items_submission_idx").on(t.submissionId)],
);

export const attachments = afsl.table(
  "attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    storageKey: text("storage_key").notNull(),
    originalName: text("original_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    uploadedById: uuid("uploaded_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("attachments_submission_idx").on(t.submissionId)],
);

export const resubmitRequests = afsl.table(
  "resubmit_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchUserId: uuid("branch_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    module: moduleEnum("module").notNull(),
    /** One more rent agreement upload, not a claim. The module is "rent" on these. */
    forAgreement: boolean("for_agreement").notNull().default(false),
    monthKey: text("month_key").notNull(),
    reason: text("reason").notNull(),
    status: resubmitStatusEnum("status").notNull().default("pending"),
    reviewedById: uuid("reviewed_by_id").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    remarks: text("remarks"),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("resubmit_branch_idx").on(t.branchUserId, t.module, t.monthKey),
    index("resubmit_status_idx").on(t.status),
  ],
);

/** A nudge to a branch that has not submitted a module for a month yet. Shown until seen or submitted. */
export const reminders = afsl.table(
  "reminders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchUserId: uuid("branch_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    module: moduleEnum("module").notNull(),
    monthKey: text("month_key").notNull(),
    sentById: uuid("sent_by_id").references(() => users.id, { onDelete: "set null" }),
    sentByName: text("sent_by_name"),
    seenAt: timestamp("seen_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("reminders_branch_idx").on(t.branchUserId, t.seenAt)],
);

export const AGREEMENT_STATUSES = ["pending", "approved", "rejected"] as const;
export type AgreementStatus = (typeof AGREEMENT_STATUSES)[number];

/** Rent agreements. A branch's latest approved one is in force; the older ones stay as its history. */
export const rentAgreements = afsl.table(
  "rent_agreements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchUserId: uuid("branch_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    /** Upload month, "YYYY-MM" in Asia/Kolkata, for the one-per-month rule. */
    monthKey: text("month_key").notNull(),
    status: text("status").$type<AgreementStatus>().notNull().default("pending"),
    periodMonths: integer("period_months").notNull(),
    expiresOn: date("expires_on").notNull(),
    storageKey: text("storage_key").notNull(),
    originalName: text("original_name").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    uploadedById: uuid("uploaded_by_id").references(() => users.id, { onDelete: "set null" }),
    reviewerId: uuid("reviewer_id").references(() => users.id, { onDelete: "set null" }),
    remarks: text("remarks"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    /** The permission this upload used, when it was not the first one of the month. */
    resubmitRequestId: uuid("resubmit_request_id").references(() => resubmitRequests.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    // One upload per branch per month. A rejected one does not count, nor one Head Office gave permission for.
    uniqueIndex("rent_agreements_month_uq").on(t.branchUserId, t.monthKey).where(sql`${t.status} <> 'rejected' and ${t.resubmitRequestId} is null`),
    index("rent_agreements_branch_idx").on(t.branchUserId, t.createdAt),
    index("rent_agreements_status_idx").on(t.status),
    check("rent_agreements_status_check", sql`${t.status} IN ('pending', 'approved', 'rejected')`),
    check("rent_agreements_period_check", sql`${t.periodMonths} > 0`),
  ],
);

export const auditLog = afsl.table(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    actorName: text("actor_name"),
    action: text("action").notNull(),
    entity: text("entity"),
    entityId: text("entity_id"),
    details: jsonb("details").$type<Record<string, unknown>>(),
    ip: inet("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt), index("audit_actor_idx").on(t.actorId)],
);

export type User = typeof users.$inferSelect;
export type Role = (typeof roleEnum.enumValues)[number];
export type UserStatus = (typeof userStatusEnum.enumValues)[number];
export type Module = (typeof moduleEnum.enumValues)[number];
export type SubmissionStatus = (typeof submissionStatusEnum.enumValues)[number];
export type Submission = typeof submissions.$inferSelect;
