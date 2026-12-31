-- Migration 0009: Permanent hard delete of Rent Petty Cash & Rent Agreement modules and records
-- No backup or export requested.

DROP TABLE IF EXISTS afsl.rent_agreements CASCADE;
DROP TABLE IF EXISTS afsl.submission_items CASCADE;
DROP TABLE IF EXISTS afsl.submission_reviews CASCADE;
DROP TABLE IF EXISTS afsl.resubmit_requests CASCADE;
DROP TABLE IF EXISTS afsl.submissions CASCADE;
DROP TABLE IF EXISTS afsl.petty_cash_limits CASCADE;
DROP TABLE IF EXISTS afsl.petty_cash_limit_logs CASCADE;
DROP TYPE IF EXISTS afsl.module CASCADE;

ALTER TABLE IF EXISTS afsl.users
  DROP COLUMN IF EXISTS modules;
