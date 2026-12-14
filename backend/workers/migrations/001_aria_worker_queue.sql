-- ARIA-only durable worker queue.
-- This migration is intentionally NOT executed by application startup.
-- Review and apply only to an isolated ARIA development database after approval.

CREATE TABLE IF NOT EXISTS aria_worker_jobs (
  id UUID PRIMARY KEY,
  job_type TEXT NOT NULL CHECK (length(job_type) BETWEEN 1 AND 120),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  result JSONB,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'retry', 'succeeded', 'dead')),
  priority SMALLINT NOT NULL DEFAULT 0 CHECK (priority BETWEEN -100 AND 100),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts SMALLINT NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 10),
  dedupe_key TEXT UNIQUE,
  run_after TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lease_until TIMESTAMPTZ,
  worker_id TEXT,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CHECK (
    (status = 'running' AND worker_id IS NOT NULL AND lease_until IS NOT NULL)
    OR
    (status <> 'running' AND worker_id IS NULL AND lease_until IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS aria_worker_jobs_ready_idx
  ON aria_worker_jobs (priority DESC, run_after ASC, created_at ASC)
  WHERE status IN ('queued', 'retry');

CREATE INDEX IF NOT EXISTS aria_worker_jobs_expired_lease_idx
  ON aria_worker_jobs (lease_until ASC)
  WHERE status = 'running';

CREATE TABLE IF NOT EXISTS aria_worker_instances (
  worker_id TEXT PRIMARY KEY,
  product TEXT NOT NULL CHECK (product = 'ARIA'),
  status TEXT NOT NULL CHECK (status IN ('running', 'stopped')),
  last_heartbeat_at TIMESTAMPTZ NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  stopped_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS aria_worker_instances_heartbeat_idx
  ON aria_worker_instances (last_heartbeat_at DESC);
