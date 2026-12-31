-- Area Managers and Head Office can correct a claim's amounts before approving it.
-- The branch's original figures are kept next to the corrected ones.
ALTER TABLE "afsl"."submissions" ADD COLUMN IF NOT EXISTS "original_amount" numeric(14, 2);--> statement-breakpoint
-- How Head Office paid an approved Rent claim: regular bank payment or voucher.
ALTER TABLE "afsl"."submissions" ADD COLUMN IF NOT EXISTS "payment_mode" text;--> statement-breakpoint
ALTER TABLE "afsl"."submissions" DROP CONSTRAINT IF EXISTS "submissions_payment_mode_check";--> statement-breakpoint
ALTER TABLE "afsl"."submissions" ADD CONSTRAINT "submissions_payment_mode_check" CHECK ("payment_mode" IS NULL OR "payment_mode" IN ('regular', 'voucher'));--> statement-breakpoint
ALTER TABLE "afsl"."petty_cash_items" ADD COLUMN IF NOT EXISTS "original_quantity" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "afsl"."petty_cash_items" ADD COLUMN IF NOT EXISTS "original_rate" numeric(14, 2);--> statement-breakpoint
ALTER TABLE "afsl"."petty_cash_items" ADD COLUMN IF NOT EXISTS "original_total" numeric(14, 2);--> statement-breakpoint
-- Who corrected the amount before approving, so Head Office sees "Modified & approved".
ALTER TABLE "afsl"."submissions" ADD COLUMN IF NOT EXISTS "am_modified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "afsl"."submissions" ADD COLUMN IF NOT EXISTS "ho_modified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Petty Cash beneficiary's employee code (letters and digits).
ALTER TABLE "afsl"."submissions" ADD COLUMN IF NOT EXISTS "employee_code" text;
