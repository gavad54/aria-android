"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { Pool } = require("pg");
const { createQueue } = require("../backend/workers/aria-job-worker.cjs");
const connectionString = process.env.WORKER_TEST_DATABASE_URL;
if (!connectionString) throw new Error("WORKER_TEST_DATABASE_URL_REQUIRED");
const pool = new Pool({ connectionString, max: 4, connectionTimeoutMillis: 5000 });
const jobIds = [];
const workerIds = ["aria-it-" + randomUUID(), "aria-it-" + randomUUID(), "aria-it-" + randomUUID()];
const queue = createQueue(pool, { allowedJobTypes: ["diagnostic.ping"] });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function enqueue(options = {}) {
  const row = await queue.enqueue({ type: "diagnostic.ping", payload: { integration: true }, ...options });
  jobIds.push(row.id);
  return row;
}
async function main() {
  const migration = fs.readFileSync(path.join(__dirname, "../backend/workers/migrations/001_aria_worker_queue.sql"), "utf8");
  await pool.query(migration);
  try {
    const first = await enqueue({ dedupeKey: "aria-it-dedupe-" + randomUUID() });
    const duplicate = await enqueue({ dedupeKey: first.dedupe_key || "aria-it-unused-" + randomUUID() });
    assert.equal(duplicate.id, first.id, "duplicate dedupe key must return the original job");
    const dedupeClaim = await queue.claimNext(workerIds[0], 5000);
    assert.equal(dedupeClaim.id, first.id);
    await queue.complete(first.id, workerIds[0], { ok: true });

    const concurrentJob = await enqueue();
    const claims = await Promise.all([queue.claimNext(workerIds[0], 5000), queue.claimNext(workerIds[1], 5000)]);
    const acquired = claims.filter(Boolean);
    assert.equal(acquired.length, 1, "two workers must not claim the same ready job");
    assert.equal(acquired[0].id, concurrentJob.id);
    const winner = claims[0] ? workerIds[0] : workerIds[1];
    await queue.complete(acquired[0].id, winner, { ok: true });

    const leaseJob = await enqueue();
    const firstLease = await queue.claimNext(workerIds[0], 100);
    assert.equal(firstLease.id, leaseJob.id);
    await pause(160);
    const reclaimed = await queue.claimNext(workerIds[1], 5000);
    assert.equal(reclaimed.id, leaseJob.id, "expired lease must be reclaimable by another worker");
    assert.equal(reclaimed.attempts, 2);
    assert.equal(await queue.renewLease(reclaimed.id, workerIds[0], 5000), false);
    await queue.complete(reclaimed.id, workerIds[1], { reclaimed: true });

    const retryJob = await enqueue({ maxAttempts: 2 });
    const retryClaim = await queue.claimNext(workerIds[0], 5000);
    assert.equal(retryClaim.id, retryJob.id);
    assert.equal((await queue.fail(retryClaim, workerIds[0], new Error("transient"))).dead, false);
    await pool.query("UPDATE aria_worker_jobs SET run_after = NOW() - INTERVAL '1 second' WHERE id = $1", [retryJob.id]);
    const finalClaim = await queue.claimNext(workerIds[0], 5000);
    assert.equal(finalClaim.id, retryJob.id);
    assert.equal((await queue.fail(finalClaim, workerIds[0], new Error("final"))).dead, true);
    const deadRow = await pool.query("SELECT status FROM aria_worker_jobs WHERE id = $1", [retryJob.id]);
    assert.equal(deadRow.rows[0].status, "dead");

    await queue.heartbeatWorker(workerIds[2]);
    const heartbeat = await pool.query("SELECT product, status FROM aria_worker_instances WHERE worker_id = $1", [workerIds[2]]);
    assert.deepEqual(heartbeat.rows[0], { product: "ARIA", status: "running" });
    await queue.stopWorker(workerIds[2]);
    process.stdout.write("PASS: ARIA PostgreSQL worker queue integration (dedupe, exclusive claim, lease reclaim, retry, DLQ, heartbeat)\n");
  } finally {
    if (jobIds.length) await pool.query("DELETE FROM aria_worker_jobs WHERE id = ANY($1::uuid[])", [jobIds]);
    await pool.query("DELETE FROM aria_worker_instances WHERE worker_id = ANY($1::text[])", [workerIds]);
    await pool.end();
  }
}
main().catch(error => { process.stderr.write("FAIL: ARIA worker PostgreSQL integration: " + (error.stack || error.message) + "\n"); process.exitCode = 1; });
