-- 1. Purge legacy tables
DROP TABLE IF EXISTS claim_attachments CASCADE;
DROP TABLE IF EXISTS claim_approvals CASCADE;
DROP TABLE IF EXISTS claims CASCADE;
DROP TABLE IF EXISTS crm_leads CASCADE;
DROP TABLE IF EXISTS crm_deals CASCADE;

-- 2. Enums
CREATE TYPE user_role AS ENUM ('BRANCH', 'AREA_MANAGER', 'HEAD_OFFICE');
CREATE TYPE collection_status AS ENUM (
  'DRAFT',
  'SUBMITTED_TO_AM',
  'SUBMITTED_TO_HO',
  'APPROVED',
  'NEEDS_REVISION'
);
CREATE TYPE extra_request_status AS ENUM (
  'PENDING_AM_PERMISSION',
  'APPROVED',
  'REJECTED'
);

-- 3. Core tables
CREATE TABLE branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  area TEXT NOT NULL,
  area_manager_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role user_role NOT NULL,
  branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE branches
  ADD CONSTRAINT fk_branches_area_manager
  FOREIGN KEY (area_manager_id) REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE daily_collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  collection_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status collection_status NOT NULL DEFAULT 'DRAFT',
  total_amount BIGINT NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  remarks TEXT,
  rejection_remarks TEXT,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_by_am UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_by_ho UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_daily_collections_branch_date
  ON daily_collections (branch_id, collection_date);
CREATE INDEX idx_daily_collections_status
  ON daily_collections (status);

CREATE TABLE collection_denominations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id UUID NOT NULL REFERENCES daily_collections(id) ON DELETE CASCADE,
  denomination SMALLINT NOT NULL CHECK (denomination IN (500, 100, 50, 20, 10, 5, 2, 1)),
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  subtotal BIGINT GENERATED ALWAYS AS (denomination::BIGINT * count::BIGINT) STORED,
  UNIQUE (collection_id, denomination)
);

CREATE TABLE attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id UUID NOT NULL REFERENCES daily_collections(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 204800),
  uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE extra_entry_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  collection_date DATE NOT NULL DEFAULT CURRENT_DATE,
  justification TEXT NOT NULL CHECK (length(trim(justification)) >= 10),
  status extra_request_status NOT NULL DEFAULT 'PENDING_AM_PERMISSION',
  requested_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  review_remarks TEXT,
  consumed_collection_id UUID REFERENCES daily_collections(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

CREATE INDEX idx_extra_requests_branch_date_status
  ON extra_entry_requests (branch_id, collection_date, status);

CREATE TABLE approval_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id UUID NOT NULL REFERENCES daily_collections(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  actor_role user_role NOT NULL,
  action TEXT NOT NULL,
  from_status collection_status,
  to_status collection_status NOT NULL,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
