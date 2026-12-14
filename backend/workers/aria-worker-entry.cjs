"use strict";

const { randomUUID } = require("node:crypto");
const { Pool } = require("pg");
const { databaseSslConfig } = require("../../db-config");
const { createQueue, createWorker } = require("./aria-job-worker.cjs");

async function main() {
  if (process.env.ARIA_WORKER_ENABLED !== "true") {
    throw new Error("ARIA_WORKER_DISABLED: set ARIA_WORKER_ENABLED=true only in an approved ARIA worker environment");
  }
  if (!process.env.WORKER_DATABASE_URL) throw new Error("ARIA_WORKER_DATABASE_URL_REQUIRED");

  const pool = new Pool({
    connectionString: process.env.WORKER_DATABASE_URL,
    ssl: databaseSslConfig(),
    max: 3,
    application_name: "aria-independent-worker"
  });
  const queue = createQueue(pool, { allowedJobTypes: ["diagnostic.ping"] });
  const worker = createWorker({
    queue,
    workerId: process.env.ARIA_WORKER_ID || "aria-worker-" + randomUUID(),
    handlers: {
      "diagnostic.ping": async payload => ({
        ok: true,
        product: "ARIA",
        receivedAt: new Date().toISOString(),
        message: typeof payload.message === "string" ? payload.message.slice(0, 200) : null
      })
    },
    logger: {
      info: (event, fields) => process.stdout.write(JSON.stringify({ level: "info", event, ...fields }) + "\n"),
      error: (event, fields) => process.stderr.write(JSON.stringify({ level: "error", event, ...fields }) + "\n")
    }
  });

  const controller = new AbortController();
  const shutdown = () => controller.abort();
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  try {
    await worker.run({ signal: controller.signal });
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(JSON.stringify({ level: "fatal", error: error.message }) + "\n");
    process.exitCode = 1;
  });
}

module.exports = { main };
