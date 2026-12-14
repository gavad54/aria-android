"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { calculateRetryDelay, createQueue, createWorker, validateJobInput } = require("../backend/workers/aria-job-worker.cjs");

test("retry delay is exponential and bounded", () => {
  assert.equal(calculateRetryDelay(1, 500, 5_000), 500);
  assert.equal(calculateRetryDelay(2, 500, 5_000), 1_000);
  assert.equal(calculateRetryDelay(8, 500, 5_000), 5_000);
  assert.throws(() => calculateRetryDelay(0), /RETRY_ATTEMPT_INVALID/);
});

test("job input rejects unregistered task types and oversized payloads", () => {
  const allowed = new Set(["diagnostic.ping"]);
  assert.throws(() => validateJobInput({ type: "shell.exec", payload: {} }, allowed), /JOB_TYPE_NOT_ALLOWED/);
  assert.throws(() => validateJobInput({ type: "diagnostic.ping", payload: { value: "x".repeat(70_000) } }, allowed), /JOB_PAYLOAD_TOO_LARGE/);
  assert.equal(validateJobInput({ type: "diagnostic.ping", payload: {} }, allowed).type, "diagnostic.ping");
});

test("queue requires a PostgreSQL pool and explicit allowlisted job types", () => {
  assert.throws(() => createQueue({}, { allowedJobTypes: ["diagnostic.ping"] }), /POSTGRES_POOL_REQUIRED/);
  assert.throws(() => createQueue({ query() {}, connect() {} }), /ALLOWED_JOB_TYPES_REQUIRED/);
});

test("worker completes a registered job and records its result", async () => {
  const events = [];
  const job = { id: "job-1", job_type: "diagnostic.ping", payload: { message: "test" }, attempts: 1, max_attempts: 5 };
  const queue = {
    claimNext: async () => job,
    complete: async (id, workerId, result) => events.push({ type: "complete", id, workerId, result }),
    fail: async () => { throw new Error("unexpected failure"); },
    renewLease: async () => true
  };
  const worker = createWorker({
    queue, workerId: "aria-test-worker", leaseMs: 30_000,
    handlers: { "diagnostic.ping": async payload => ({ echoed: payload.message }) },
    logger: { info() {}, error() {} }
  });
  assert.equal(await worker.processOne(), true);
  assert.deepEqual(events, [{ type: "complete", id: "job-1", workerId: "aria-test-worker", result: { echoed: "test" } }]);
});

test("worker sends failed jobs through bounded retry handling", async () => {
  const events = [];
  const job = { id: "job-2", job_type: "diagnostic.ping", payload: {}, attempts: 2, max_attempts: 3 };
  const queue = {
    claimNext: async () => job,
    complete: async () => { throw new Error("unexpected success"); },
    fail: async (claimed, workerId, error) => {
      events.push({ id: claimed.id, workerId, message: error.message });
      return { dead: claimed.attempts >= claimed.max_attempts, retryDelayMs: 2_000 };
    },
    renewLease: async () => true
  };
  const worker = createWorker({
    queue, workerId: "aria-test-worker",
    handlers: { "diagnostic.ping": async () => { throw new Error("temporary provider issue"); } },
    logger: { info() {}, error() {} }
  });
  assert.equal(await worker.processOne(), true);
  assert.deepEqual(events, [{ id: "job-2", workerId: "aria-test-worker", message: "temporary provider issue" }]);
});

test("worker permanently rejects a job without a registered handler", async () => {
  const events = [];
  const job = { id: "job-3", job_type: "unregistered.task", payload: {}, attempts: 1, max_attempts: 5 };
  const queue = {
    claimNext: async () => job,
    fail: async (claimed, workerId, error, options) => events.push({ id: claimed.id, error: error.message, permanent: options.permanent }),
    complete: async () => { throw new Error("unexpected completion"); }
  };
  const worker = createWorker({ queue, workerId: "aria-test-worker", handlers: {}, logger: { info() {}, error() {} } });
  assert.equal(await worker.processOne(), true);
  assert.deepEqual(events, [{ id: "job-3", error: "JOB_HANDLER_NOT_REGISTERED", permanent: true }]);
});

test("worker refreshes its instance heartbeat while a long-running job is active", async () => {
  const events = [];
  const job = { id: "job-heartbeat", job_type: "diagnostic.ping", payload: {}, attempts: 1, max_attempts: 5 };
  const queue = {
    claimNext: async () => job,
    heartbeatWorker: async () => events.push("heartbeat"),
    stopWorker: async () => events.push("stopped"),
    renewLease: async () => events.push("lease"),
    complete: async () => events.push("complete"),
    fail: async () => { throw new Error("unexpected failure"); }
  };
  const worker = createWorker({
    queue, workerId: "aria-heartbeat-test", leaseMs: 3000,
    handlers: { "diagnostic.ping": async () => new Promise(resolve => setTimeout(() => resolve({ ok: true }), 1500)) },
    logger: { info() {}, error() {} }
  });
  const controller = new AbortController();
  const abortTimer = setTimeout(() => controller.abort(), 1200);
  await worker.run({ signal: controller.signal });
  clearTimeout(abortTimer);
  assert.ok(events.filter(event => event === "heartbeat").length >= 3, "heartbeat must refresh during active processing");
  assert.ok(events.includes("lease"), "active job lease must renew while processing");
});
