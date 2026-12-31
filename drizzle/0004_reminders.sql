-- Reminders from Area Managers or Head Office to branches that have not submitted a module for a month.
CREATE TABLE IF NOT EXISTS "afsl"."reminders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_user_id" uuid NOT NULL,
	"module" "afsl"."module" NOT NULL,
	"month_key" text NOT NULL,
	"sent_by_id" uuid,
	"sent_by_name" text,
	"seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "afsl"."reminders" ADD CONSTRAINT "reminders_branch_user_id_users_id_fk" FOREIGN KEY ("branch_user_id") REFERENCES "afsl"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "afsl"."reminders" ADD CONSTRAINT "reminders_sent_by_id_users_id_fk" FOREIGN KEY ("sent_by_id") REFERENCES "afsl"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "reminders_branch_idx" ON "afsl"."reminders" USING btree ("branch_user_id","seen_at");
--> statement-breakpoint
-- Same lockdown as every other table: only the app server reads it.
REVOKE ALL ON afsl.reminders FROM anon, authenticated;
--> statement-breakpoint
ALTER TABLE afsl.reminders ENABLE ROW LEVEL SECURITY;
