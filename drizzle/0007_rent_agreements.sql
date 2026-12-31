-- Rent agreements: one PDF per upload with its period and expiry date. Head Office approves what a branch uploads.
CREATE TABLE IF NOT EXISTS "afsl"."rent_agreements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_user_id" uuid NOT NULL,
	"month_key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"period_months" integer NOT NULL,
	"expires_on" date NOT NULL,
	"storage_key" text NOT NULL,
	"original_name" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"uploaded_by_id" uuid,
	"reviewer_id" uuid,
	"remarks" text,
	"reviewed_at" timestamp with time zone,
	"resubmit_request_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rent_agreements_branch_fk" FOREIGN KEY ("branch_user_id") REFERENCES "afsl"."users"("id") ON DELETE restrict,
	CONSTRAINT "rent_agreements_uploader_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "afsl"."users"("id") ON DELETE set null,
	CONSTRAINT "rent_agreements_reviewer_fk" FOREIGN KEY ("reviewer_id") REFERENCES "afsl"."users"("id") ON DELETE set null,
	CONSTRAINT "rent_agreements_request_fk" FOREIGN KEY ("resubmit_request_id") REFERENCES "afsl"."resubmit_requests"("id") ON DELETE set null,
	CONSTRAINT "rent_agreements_status_check" CHECK ("status" IN ('pending', 'approved', 'rejected')),
	CONSTRAINT "rent_agreements_period_check" CHECK ("period_months" > 0)
);--> statement-breakpoint
-- One upload per branch per month. A rejected one does not count, nor one Head Office gave permission for.
CREATE UNIQUE INDEX IF NOT EXISTS "rent_agreements_month_uq" ON "afsl"."rent_agreements" USING btree ("branch_user_id","month_key") WHERE "status" <> 'rejected' AND "resubmit_request_id" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "rent_agreements_branch_idx" ON "afsl"."rent_agreements" USING btree ("branch_user_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "rent_agreements_status_idx" ON "afsl"."rent_agreements" USING btree ("status");--> statement-breakpoint
-- A permission request is for a claim, or for one more rent agreement (module "rent" and this set).
ALTER TABLE "afsl"."resubmit_requests" ADD COLUMN IF NOT EXISTS "for_agreement" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Same lockdown as every other table: only the app server reads it.
REVOKE ALL ON afsl.rent_agreements FROM anon, authenticated;--> statement-breakpoint
ALTER TABLE afsl.rent_agreements ENABLE ROW LEVEL SECURITY;
