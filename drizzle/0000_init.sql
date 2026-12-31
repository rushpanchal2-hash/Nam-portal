CREATE SCHEMA IF NOT EXISTS "afsl";
--> statement-breakpoint
CREATE TYPE "afsl"."module" AS ENUM('petty_cash', 'rent');--> statement-breakpoint
CREATE TYPE "afsl"."resubmit_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "afsl"."role" AS ENUM('pending', 'branch', 'area_manager', 'head_office', 'admin');--> statement-breakpoint
CREATE TYPE "afsl"."submission_status" AS ENUM('pending_area_manager', 'pending_head_office', 'approved', 'rejected_area_manager', 'rejected_head_office');--> statement-breakpoint
CREATE TYPE "afsl"."user_status" AS ENUM('pending', 'approved', 'rejected', 'disabled');--> statement-breakpoint
CREATE TABLE "afsl"."attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"original_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"uploaded_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "afsl"."audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"actor_id" uuid,
	"actor_name" text,
	"action" text NOT NULL,
	"entity" text,
	"entity_id" text,
	"details" jsonb,
	"ip" "inet",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "afsl"."branch_mappings" (
	"branch_user_id" uuid PRIMARY KEY NOT NULL,
	"area_manager_id" uuid NOT NULL,
	"updated_by_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "afsl"."login_attempts" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"username_lower" text,
	"ip" "inet",
	"kind" text DEFAULT 'login' NOT NULL,
	"success" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "afsl"."petty_cash_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"sl_no" integer NOT NULL,
	"head_of_account" text NOT NULL,
	"sub_head" text NOT NULL,
	"remarks" text,
	"quantity" numeric(12, 2) NOT NULL,
	"rate" numeric(14, 2) NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "afsl"."resubmit_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_user_id" uuid NOT NULL,
	"module" "afsl"."module" NOT NULL,
	"month_key" text NOT NULL,
	"reason" text NOT NULL,
	"status" "afsl"."resubmit_status" DEFAULT 'pending' NOT NULL,
	"reviewed_by_id" uuid,
	"reviewed_at" timestamp with time zone,
	"remarks" text,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "afsl"."sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip" "inet",
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "afsl"."submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"module" "afsl"."module" NOT NULL,
	"branch_user_id" uuid NOT NULL,
	"month_key" text NOT NULL,
	"status" "afsl"."submission_status" DEFAULT 'pending_area_manager' NOT NULL,
	"beneficiary_name" text NOT NULL,
	"designation" text,
	"owner_name" text,
	"account_name" text NOT NULL,
	"account_number_enc" text NOT NULL,
	"account_last4" text NOT NULL,
	"ifsc_code" text NOT NULL,
	"bank_name" text NOT NULL,
	"notes" text,
	"amount" numeric(14, 2) NOT NULL,
	"am_reviewer_id" uuid,
	"am_remarks" text,
	"am_reviewed_at" timestamp with time zone,
	"ho_reviewer_id" uuid,
	"ho_remarks" text,
	"ho_reviewed_at" timestamp with time zone,
	"branch_notified" boolean DEFAULT true NOT NULL,
	"am_notified" boolean DEFAULT true NOT NULL,
	"resubmit_request_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "submissions_ifsc_format" CHECK ("afsl"."submissions"."ifsc_code" ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
	CONSTRAINT "submissions_amount_positive" CHECK ("afsl"."submissions"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "afsl"."users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" text NOT NULL,
	"username_lower" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" "afsl"."role" DEFAULT 'pending' NOT NULL,
	"status" "afsl"."user_status" DEFAULT 'pending' NOT NULL,
	"must_change_password" boolean DEFAULT false NOT NULL,
	"failed_login_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"password_changed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_format" CHECK ("afsl"."users"."username" ~ '^[A-Za-z0-9._-]{3,40}$')
);
--> statement-breakpoint
ALTER TABLE "afsl"."attachments" ADD CONSTRAINT "attachments_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "afsl"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "afsl"."attachments" ADD CONSTRAINT "attachments_uploaded_by_id_users_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "afsl"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "afsl"."audit_log" ADD CONSTRAINT "audit_log_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "afsl"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "afsl"."branch_mappings" ADD CONSTRAINT "branch_mappings_branch_user_id_users_id_fk" FOREIGN KEY ("branch_user_id") REFERENCES "afsl"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "afsl"."branch_mappings" ADD CONSTRAINT "branch_mappings_area_manager_id_users_id_fk" FOREIGN KEY ("area_manager_id") REFERENCES "afsl"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "afsl"."branch_mappings" ADD CONSTRAINT "branch_mappings_updated_by_id_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "afsl"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "afsl"."petty_cash_items" ADD CONSTRAINT "petty_cash_items_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "afsl"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "afsl"."resubmit_requests" ADD CONSTRAINT "resubmit_requests_branch_user_id_users_id_fk" FOREIGN KEY ("branch_user_id") REFERENCES "afsl"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "afsl"."resubmit_requests" ADD CONSTRAINT "resubmit_requests_reviewed_by_id_users_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "afsl"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "afsl"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "afsl"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "afsl"."submissions" ADD CONSTRAINT "submissions_branch_user_id_users_id_fk" FOREIGN KEY ("branch_user_id") REFERENCES "afsl"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "afsl"."submissions" ADD CONSTRAINT "submissions_am_reviewer_id_users_id_fk" FOREIGN KEY ("am_reviewer_id") REFERENCES "afsl"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "afsl"."submissions" ADD CONSTRAINT "submissions_ho_reviewer_id_users_id_fk" FOREIGN KEY ("ho_reviewer_id") REFERENCES "afsl"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attachments_submission_idx" ON "afsl"."attachments" USING btree ("submission_id");--> statement-breakpoint
CREATE INDEX "audit_created_idx" ON "afsl"."audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_actor_idx" ON "afsl"."audit_log" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "branch_mappings_am_idx" ON "afsl"."branch_mappings" USING btree ("area_manager_id");--> statement-breakpoint
CREATE INDEX "login_attempts_ip_idx" ON "afsl"."login_attempts" USING btree ("ip","created_at");--> statement-breakpoint
CREATE INDEX "login_attempts_user_idx" ON "afsl"."login_attempts" USING btree ("username_lower","created_at");--> statement-breakpoint
CREATE INDEX "petty_cash_items_submission_idx" ON "afsl"."petty_cash_items" USING btree ("submission_id");--> statement-breakpoint
CREATE INDEX "resubmit_branch_idx" ON "afsl"."resubmit_requests" USING btree ("branch_user_id","module","month_key");--> statement-breakpoint
CREATE INDEX "resubmit_status_idx" ON "afsl"."resubmit_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "afsl"."sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_idx" ON "afsl"."sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "submissions_code_uq" ON "afsl"."submissions" USING btree ("code");--> statement-breakpoint
CREATE INDEX "submissions_branch_month_idx" ON "afsl"."submissions" USING btree ("branch_user_id","module","month_key");--> statement-breakpoint
CREATE INDEX "submissions_status_idx" ON "afsl"."submissions" USING btree ("status","module");--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_lower_uq" ON "afsl"."users" USING btree ("username_lower");