-- Migration 0008: Branch Accounting Closing + hard removal of legacy Petty Cash & Rent Agreement modules

-- 1. Hard-delete legacy Rent Petty Cash & Rent Agreement tables (no archive/backup requested)
DROP TABLE IF EXISTS afsl.rent_agreements CASCADE;
DROP TABLE IF EXISTS afsl.submission_items CASCADE;
DROP TABLE IF EXISTS afsl.submission_reviews CASCADE;
DROP TABLE IF EXISTS afsl.resubmit_requests CASCADE;
DROP TABLE IF EXISTS afsl.submissions CASCADE;
DROP TABLE IF EXISTS afsl.petty_cash_limits CASCADE;
DROP TABLE IF EXISTS afsl.petty_cash_limit_logs CASCADE;
DROP TYPE IF EXISTS afsl.module CASCADE;

-- 2. Closing status & permission enums
DO $$ BEGIN
  CREATE TYPE afsl.closing_status AS ENUM (
    'pending_area_manager',
    'approved',
    'rejected'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE afsl.closing_permission_status AS ENUM (
    'pending',
    'approved',
    'rejected'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. Daily Branch Accounting Closing entries
CREATE TABLE IF NOT EXISTS afsl.branch_closings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES afsl.branches(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES afsl.users(id),
  closing_date date NOT NULL,
  entry_seq integer NOT NULL DEFAULT 1,
  collection_amount numeric(12, 2) NOT NULL CHECK (collection_amount >= 0),
  denom_500 integer NOT NULL DEFAULT 0 CHECK (denom_500 >= 0),
  denom_200 integer NOT NULL DEFAULT 0 CHECK (denom_200 >= 0),
  denom_100 integer NOT NULL DEFAULT 0 CHECK (denom_100 >= 0),
  denom_50 integer NOT NULL DEFAULT 0 CHECK (denom_50 >= 0),
  denom_20 integer NOT NULL DEFAULT 0 CHECK (denom_20 >= 0),
  denom_10 integer NOT NULL DEFAULT 0 CHECK (denom_10 >= 0),
  denom_5 integer NOT NULL DEFAULT 0 CHECK (denom_5 >= 0),
  denom_2 integer NOT NULL DEFAULT 0 CHECK (denom_2 >= 0),
  denom_1 integer NOT NULL DEFAULT 0 CHECK (denom_1 >= 0),
  denom_total numeric(12, 2) NOT NULL CHECK (denom_total >= 0),
  remarks text,
  status afsl.closing_status NOT NULL DEFAULT 'pending_area_manager',
  reviewed_by uuid REFERENCES afsl.users(id),
  reviewed_at timestamptz,
  review_remarks text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT branch_closings_denom_matches_collection CHECK (denom_total = collection_amount)
);

CREATE INDEX IF NOT EXISTS branch_closings_branch_date_idx
  ON afsl.branch_closings (branch_id, closing_date DESC);

CREATE INDEX IF NOT EXISTS branch_closings_status_idx
  ON afsl.branch_closings (status, closing_date DESC);

-- 4. Receipts attached to a closing entry (JPG, PNG, PDF; max 200 KB enforced in app + DB)
CREATE TABLE IF NOT EXISTS afsl.branch_closing_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  closing_id uuid NOT NULL REFERENCES afsl.branch_closings(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'application/pdf')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 204800),
  storage_path text NOT NULL,
  uploaded_by uuid NOT NULL REFERENCES afsl.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS branch_closing_receipts_closing_idx
  ON afsl.branch_closing_receipts (closing_id);

-- 5. Same-day extra entry permission requests (Area Manager approves on web or mobile)
CREATE TABLE IF NOT EXISTS afsl.closing_extra_entry_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES afsl.branches(id) ON DELETE CASCADE,
  closing_date date NOT NULL,
  requested_by uuid NOT NULL REFERENCES afsl.users(id),
  reason text NOT NULL,
  status afsl.closing_permission_status NOT NULL DEFAULT 'pending',
  decided_by uuid REFERENCES afsl.users(id),
  decided_at timestamptz,
  decision_remarks text,
  consumed_closing_id uuid REFERENCES afsl.branch_closings(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS closing_permissions_branch_date_idx
  ON afsl.closing_extra_entry_permissions (branch_id, closing_date, status);

-- 6. Enable RLS on all new tables
ALTER TABLE afsl.branch_closings ENABLE ROW LEVEL SECURITY;
ALTER TABLE afsl.branch_closing_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE afsl.closing_extra_entry_permissions ENABLE ROW LEVEL SECURITY;
