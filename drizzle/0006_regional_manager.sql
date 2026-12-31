-- Regional Manager: sits above the Area Managers and approves Petty Cash claims with an item over its limit.
ALTER TYPE "afsl"."role" ADD VALUE IF NOT EXISTS 'regional_manager' BEFORE 'head_office';--> statement-breakpoint
ALTER TYPE "afsl"."submission_status" ADD VALUE IF NOT EXISTS 'pending_regional_manager' BEFORE 'pending_head_office';--> statement-breakpoint
ALTER TYPE "afsl"."submission_status" ADD VALUE IF NOT EXISTS 'rejected_regional_manager' BEFORE 'rejected_head_office';--> statement-breakpoint
-- Each Area Manager reports to one Regional Manager. Branches follow their Area Manager.
CREATE TABLE IF NOT EXISTS "afsl"."area_manager_mappings" (
	"area_manager_id" uuid PRIMARY KEY NOT NULL,
	"regional_manager_id" uuid NOT NULL,
	"updated_by_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "area_manager_mappings_am_fk" FOREIGN KEY ("area_manager_id") REFERENCES "afsl"."users"("id") ON DELETE cascade,
	CONSTRAINT "area_manager_mappings_rm_fk" FOREIGN KEY ("regional_manager_id") REFERENCES "afsl"."users"("id") ON DELETE cascade,
	CONSTRAINT "area_manager_mappings_by_fk" FOREIGN KEY ("updated_by_id") REFERENCES "afsl"."users"("id") ON DELETE set null
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "area_manager_mappings_rm_idx" ON "afsl"."area_manager_mappings" USING btree ("regional_manager_id");--> statement-breakpoint
-- Head Office's limit per Petty Cash item ("head|item"), and "*" for every item without its own.
CREATE TABLE IF NOT EXISTS "afsl"."petty_cash_limits" (
	"item_key" text PRIMARY KEY NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"updated_by_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "petty_cash_limits_by_fk" FOREIGN KEY ("updated_by_id") REFERENCES "afsl"."users"("id") ON DELETE set null,
	CONSTRAINT "petty_cash_limits_amount_check" CHECK ("amount" >= 0)
);--> statement-breakpoint
-- Same lockdown as every other table: only the app server reads them.
REVOKE ALL ON afsl.area_manager_mappings, afsl.petty_cash_limits FROM anon, authenticated;--> statement-breakpoint
ALTER TABLE afsl.area_manager_mappings ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE afsl.petty_cash_limits ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- The limit in force when the claim was submitted, so later changes never touch it.
ALTER TABLE "afsl"."petty_cash_items" ADD COLUMN IF NOT EXISTS "approval_limit" numeric(14, 2);--> statement-breakpoint
ALTER TABLE "afsl"."submissions" ADD COLUMN IF NOT EXISTS "needs_rm" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "afsl"."submissions" ADD COLUMN IF NOT EXISTS "rm_reviewer_id" uuid REFERENCES "afsl"."users"("id") ON DELETE set null;--> statement-breakpoint
ALTER TABLE "afsl"."submissions" ADD COLUMN IF NOT EXISTS "rm_remarks" text;--> statement-breakpoint
ALTER TABLE "afsl"."submissions" ADD COLUMN IF NOT EXISTS "rm_reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "afsl"."submissions" ADD COLUMN IF NOT EXISTS "rm_modified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "afsl"."submissions" ADD COLUMN IF NOT EXISTS "rm_notified" boolean DEFAULT true NOT NULL;
