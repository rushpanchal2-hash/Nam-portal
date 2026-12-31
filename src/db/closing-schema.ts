import {
  check,
  date,
  index,
  integer,
  numeric,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { afsl, branches, users } from "./schema";

export const closingStatusEnum = afsl.enum("closing_status", [
  "pending_area_manager",
  "approved",
  "rejected",
]);

export const closingPermissionStatusEnum = afsl.enum("closing_permission_status", [
  "pending",
  "approved",
  "rejected",
]);

export const branchClosings = afsl.table(
  "branch_closings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    closingDate: date("closing_date").notNull(),
    entrySeq: integer("entry_seq").notNull().default(1),
    collectionAmount: numeric("collection_amount", { precision: 12, scale: 2 }).notNull(),
    denom500: integer("denom_500").notNull().default(0),
    denom200: integer("denom_200").notNull().default(0),
    denom100: integer("denom_100").notNull().default(0),
    denom50: integer("denom_50").notNull().default(0),
    denom20: integer("denom_20").notNull().default(0),
    denom10: integer("denom_10").notNull().default(0),
    denom5: integer("denom_5").notNull().default(0),
    denom2: integer("denom_2").notNull().default(0),
    denom1: integer("denom_1").notNull().default(0),
    denomTotal: numeric("denom_total", { precision: 12, scale: 2 }).notNull(),
    remarks: text("remarks"),
    status: closingStatusEnum("status").notNull().default("pending_area_manager"),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewRemarks: text("review_remarks"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("branch_closings_branch_date_idx").on(t.branchId, t.closingDate),
    index("branch_closings_status_idx").on(t.status, t.closingDate),
    check("branch_closings_denom_matches_collection", sql`${t.denomTotal} = ${t.collectionAmount}`),
  ],
);

export const branchClosingReceipts = afsl.table(
  "branch_closing_receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    closingId: uuid("closing_id")
      .notNull()
      .references(() => branchClosings.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storagePath: text("storage_path").notNull(),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("branch_closing_receipts_closing_idx").on(t.closingId)],
);

export const closingExtraEntryPermissions = afsl.table(
  "closing_extra_entry_permissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    closingDate: date("closing_date").notNull(),
    requestedBy: uuid("requested_by")
      .notNull()
      .references(() => users.id),
    reason: text("reason").notNull(),
    status: closingPermissionStatusEnum("status").notNull().default("pending"),
    decidedBy: uuid("decided_by").references(() => users.id),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionRemarks: text("decision_remarks"),
    consumedClosingId: uuid("consumed_closing_id").references(() => branchClosings.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("closing_permissions_branch_date_idx").on(t.branchId, t.closingDate, t.status)],
);
