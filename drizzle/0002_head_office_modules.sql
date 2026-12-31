-- Which modules a user handles. Used for Head Office users: the Super Admin can limit a
-- person to Petty Cash or Rent. Everyone starts with both, so existing access is unchanged.
ALTER TABLE "afsl"."users" ADD COLUMN IF NOT EXISTS "modules" "afsl"."module"[] DEFAULT '{petty_cash,rent}' NOT NULL;
--> statement-breakpoint
ALTER TABLE "afsl"."users" ADD CONSTRAINT "users_modules_not_empty" CHECK (cardinality("modules") > 0);
