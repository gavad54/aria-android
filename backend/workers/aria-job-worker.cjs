"use strict";

const { randomUUID } = require("node:crypto");

const DEFAULT_LEASE_MS = 30_000;
const DEFAULT_POLL_MS = 1_000;
const DEFAULT_MAX_ATTEMPTS = 5;
const MAX_PAYLOAD_BYTES = 64 * 1024;

function validateJobInput(input, allowedJobTypes) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("JOB_INPUT_INVALID");
  const type = typeof input.type === "string" ? input.type.trim() : "";
  if (!type || !allowedJobTypes.has(type)) throw new TypeError("JOB_TYPE_NOT_ALLOWED");
  const payload = input.payload === undefined ? {} : input.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new TypeError("JOB_PAYLOAD_INVALID");
  const payloadJson = JSON.stringify(payload);
  if (Buffer.byteLength(payloadJson, "utf8") > MAX_PAYLOAD_BYTES) throw new RangeError("JOB_PAYLOAD_TOO_LARGE");
  const priority = input.priority === undefined ? 0 : input.priority;
  if (!Number.isInteger(priority) || priority < -100 || priority > 100) throw new TypeError("JOB_PRIORITY_INVALID");
  const maxAttempts = input.maxAttempts === undefined ? DEFAULT_MAX_ATTEMPTS : input.maxAttempts;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) throw new TypeError("JOB_MAX_ATTEMPTS_INVALID");
  const dedupeKey = input.dedupeKey == null ? null : String(input.dedupeKey).trim();
  if (dedupeKey !== null && (!dedupeKey || dedupeKey.length > 200)) throw new TypeError("JOB_DEDUPE_KEY_INVALID");
  const runAfter = input.runAfter == null ? null : new Date(input.runAfter);
  if (runAfter && Number.isNaN(runAfter.getTime())) throw new TypeError("JOB_RUN_AFTER_INVALID");
  return { id: randomUUID(), type, payload, priority, maxAttempts, dedupeKey, runAfter };
}

function calculateRetryDelay(attempt, baseMs = 1_000, maxMs = 60_000) {
  if (!Number.isInteger(attempt) || attempt < 1) throw new TypeError("RETRY_ATTEMPT_INVALID");
  return Math.min(maxMs, baseMs * (2 ** Math.min(attempt - 1, 16)));
}

function createQueue(pool, options = {}) {
  if (!pool || typeof pool.query !== "function" || typeof pool.connect !== "function") {
    throw new TypeError("POSTGRES_POOL_REQUIRED");
  }
  const allowedJobTypes = new Set(options.allowedJobTypes || []);
  if (!allowedJobTypes.size) throw new TypeError("ALLOWED_JOB_TYPES_REQUIRED");

  async function enqueue(input) {
    const job = validateJobInput(input, allowedJobTypes);
    const result = await pool.query(
      `INSERT INTO aria_worker_jobs
        (id, job_type, payload, priority, max_attempts, dedupe_key, run_after, status)
       VALUES ($1, $2, $3::jsonb, $4, $5, $6, COALESCE($7::timestamptz, NOW()), 'queued')
       ON CONFLICT (dedupe_key) DO UPDATE SET dedupe_key = EXCLUDED.dedupe_key
       RETURNING id, job_type, status, attempts, max_attempts, created_at`,
      [job.id, job.type, JSON.stringify(job.payload), job.priority, job.maxAttempts, job.dedupeKey, job.runAfter]
    );
    return result.rows[0];
  }

  async function heartbeatWorker(workerId) {
    await pool.query(
      `INSERT INTO aria_worker_instances (worker_id, product, status, last_heartbeat_at, started_at)
       VALUES ($1, 'ARIA', 'running', NOW(), NOW())
       ON CONFLICT (worker_id) DO UPDATE
       SET status = 'running', last_heartbeat_at = NOW(), stopped_at = NULL`,
      [workerId]
    );
  }

  async function stopWorker(workerId) {
    await pool.query(
      "UPDATE aria_worker_instances SET status = 'stopped', stopped_at = NOW(), last_heartbeat_at = NOW() WHERE worker_id = $1",
      [workerId]
    );
  }

  async function claimNext(workerId, leaseMs = DEFAULT_LEASE_MS) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE aria_worker_jobs
         SET status = 'dead', worker_id = NULL, lease_until = NULL,
             last_error = COALESCE(last_error, 'Lease expired after final attempt'), updated_at = NOW()
         WHERE status = 'running' AND lease_until < NOW() AND attempts >= max_attempts`
      );
      const claimed = await client.query(
        `WITH candidate AS (
           SELECT id FROM aria_worker_jobs
           WHERE (
             (status IN ('queued', 'retry') AND run_after <= NOW())
             OR (status = 'running' AND lease_until < NOW())
           ) AND attempts < max_attempts
           ORDER BY priority DESC, run_after ASC, created_at ASC
           FOR UPDATE SKIP LOCKED
           LIMIT 1
         )
         UPDATE aria_worker_jobs AS job
         SET status = 'running', worker_id = $1,
             lease_until = NOW() + ($2::int * INTERVAL '1 millisecond'),
             attempts = job.attempts + 1, updated_at = NOW()
         FROM candidate
         WHERE job.id = candidate.id
         RETURNING job.id, job.job_type, job.payload, job.attempts, job.max_attempts`,
        [workerId, leaseMs]
      );
      await client.query("COMMIT");
      return claimed.rows[0] || null;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async function renewLease(jobId, workerId, leaseMs = DEFAULT_LEASE_MS) {
    const result = await pool.query(
      `UPDATE aria_worker_jobs SET lease_until = NOW() + ($3::int * INTERVAL '1 millisecond'), updated_at = NOW()
       WHERE id = $1 AND worker_id = $2 AND status = 'running'`,
      [jobId, workerId, leaseMs]
    );
    return result.rowCount === 1;
  }

  async function complete(jobId, workerId, resultValue) {
    const resultJson = JSON.stringify(resultValue === undefined ? null : resultValue);
    if (Buffer.byteLength(resultJson, "utf8") > MAX_PAYLOAD_BYTES) throw new RangeError("JOB_RESULT_TOO_LARGE");
    const result = await pool.query(
      `UPDATE aria_worker_jobs
       SET status = 'succeeded', result = $3::jsonb, worker_id = NULL, lease_until = NULL,
           completed_at = NOW(), updated_at = NOW(), last_error = NULL
       WHERE id = $1 AND worker_id = $2 AND status = 'running'`,
      [jobId, workerId, resultJson]
    );
    if (result.rowCount !== 1) throw new Error("JOB_LEASE_LOST");
  }

  async function fail(job, workerId, error, options = {}) {
    const message = String(error && error.message ? error.message : error || "JOB_FAILED").slice(0, 2_000);
    const permanent = options.permanent === true;
    const delayMs = calculateRetryDelay(job.attempts, options.baseDelayMs || 1_000, options.maxDelayMs || 60_000);
    const result = await pool.query(
      `UPDATE aria_worker_jobs
       SET status = CASE WHEN $4::boolean OR attempts >= max_attempts THEN 'dead' ELSE 'retry' END,
           run_after = NOW() + ($3::int * INTERVAL '1 millisecond'),
           worker_id = NULL, lease_until = NULL, last_error = $5, updated_at = NOW()
       WHERE id = $1 AND worker_id = $2 AND status = 'running'`,
      [job.id, workerId, delayMs, permanent, message]
    );
    if (result.rowCount !== 1) throw new Error("JOB_LEASE_LOST");
    return { dead: permanent || job.attempts >= job.max_attempts, retryDelayMs: delayMs };
  }

  return { enqueue, heartbeatWorker, stopWorker, claimNext, renewLease, complete, fail, allowedJobTypes };
}

function createWorker(options = {}) {
  const { queue, handlers, workerId, logger = { info() {}, error() {} } } = options;
  if (!queue || typeof queue.claimNext !== "function") throw new TypeError("WORKER_QUEUE_REQUIRED");
  if (!handlers || typeof handlers !== "object" || Array.isArray(handlers)) throw new TypeError("WORKER_HANDLERS_REQUIRED");
  if (!workerId || typeof workerId !== "string" || workerId.length > 120) throw new TypeError("WORKER_ID_INVALID");
  const pollIntervalMs = options.pollIntervalMs || DEFAULT_POLL_MS;
  const leaseMs = options.leaseMs || DEFAULT_LEASE_MS;

  async function processOne() {
    const job = await queue.claimNext(workerId, leaseMs);
    if (!job) return false;
    const handler = handlers[job.job_type];
    if (typeof handler !== "function") {
      await queue.fail(job, workerId, new Error("JOB_HANDLER_NOT_REGISTERED"), { permanent: true });
      return true;
    }
    const timer = setInterval(() => {
      queue.renewLease(job.id, workerId, leaseMs).catch(error => logger.error("worker_lease_renewal_failed", { jobId: job.id, error: error.message }));
      if (typeof queue.heartbeatWorker === "function") {
        queue.heartbeatWorker(workerId).catch(error => logger.error("worker_heartbeat_failed", { workerId, error: error.message }));
      }
    }, Math.max(1_000, Math.floor(leaseMs / 3)));
    if (typeof timer.unref === "function") timer.unref();
    try {
      const result = await handler(job.payload, { jobId: job.id, workerId, product: "ARIA", attempt: job.attempts });
      await queue.complete(job.id, workerId, result);
      logger.info("worker_job_succeeded", { jobId: job.id, jobType: job.job_type, attempt: job.attempts });
    } catch (error) {
      const outcome = await queue.fail(job, workerId, error);
      logger.error("worker_job_failed", { jobId: job.id, jobType: job.job_type, attempt: job.attempts, dead: outcome.dead });
    } finally {
      clearInterval(timer);
    }
    return true;
  }

  async function run(options = {}) {
    const signal = options.signal;
    if (typeof queue.heartbeatWorker === "function") await queue.heartbeatWorker(workerId);
    logger.info("worker_started", { product: "ARIA", workerId });
    try {
      while (!signal || !signal.aborted) {
        if (typeof queue.heartbeatWorker === "function") await queue.heartbeatWorker(workerId);
        const didWork = await processOne();
        if (!didWork) await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
      }
    } finally {
      if (typeof queue.stopWorker === "function") await queue.stopWorker(workerId);
      logger.info("worker_stopped", { product: "ARIA", workerId });
    }
  }

  return { processOne, run, workerId };
}

module.exports = { createQueue, createWorker, calculateRetryDelay, validateJobInput };
