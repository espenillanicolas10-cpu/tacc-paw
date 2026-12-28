-- Baseline migration: enable required PostgreSQL extensions.
-- Full domain schema migrations begin in Slice 0 (0001_enums_and_core.sql ... 0005_rls_policies.sql).
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
