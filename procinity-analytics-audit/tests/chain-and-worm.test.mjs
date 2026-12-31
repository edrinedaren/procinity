import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { createInMemoryProcinityDb, seedEdgeCaseDataset } from "./fixtures/synthetic-db.mjs";
import { createMockS3Server } from "./fixtures/mock-s3-server.mjs";
import { LocalSqliteReadClient } from "../src/d1/read-only-client.mjs";
import { S3WormWriter } from "../src/storage/s3-worm-writer.mjs";
import { S3WormVerifier } from "../src/storage/s3-worm-verifier.mjs";
import { signS3Request } from "../src/storage/s3-sigv4.mjs";
import { executeAuditPipeline, resolveChainContext } from "../src/engine/run-audit-core.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../config/schema-manifest.v1.json"), "utf8"));

function makeWormPair(mockS3) {
  const base = {
    endpoint: "https://s3.mock.local",
    region: "us-east-1",
    bucket: mockS3.bucket,
    accessKeyId: "AKIA_TEST",
    secretAccessKey: "SECRET_TEST",
    fetchImpl: mockS3.fetchImpl,
  };
  return {
    writer: new S3WormWriter({ ...base, retentionDays: 2555 }),
    verifier: new S3WormVerifier(base),
  };
}

test("WORM snapshots enforce dual-link chain across missed days, recovery, rerun_correction, tamper detection, and lock denials", async () => {
  const db = createInMemoryProcinityDb();
  seedEdgeCaseDataset(db, { auditDate: "2026-12-28" });
  // Ensure users.created_at has no NULL anomalies here so verified -> estimated transition on recovery_missed_day is isolated
  db.prepare("UPDATE users SET created_at = updated_at WHERE created_at IS NULL").run();
  const readClient = new LocalSqliteReadClient({ inMemoryDb: db, environment: "local_dev" });
  const mockS3 = createMockS3Server();
  const { writer, verifier } = makeWormPair(mockS3);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "px-audit-anchor-"));
  const anchorLog = path.join(tmpDir, "anchors.ndjson");

  try {
    // 1. Day 1: 2026-12-28
    const chain1 = await resolveChainContext({ verifier, environment: "local_dev", auditDate: "2026-12-28" });
    const run1 = await executeAuditPipeline({
      readClient,
      schemaManifest: manifest,
      environment: "local_dev",
      databaseId: "in_memory_fixture",
      auditDate: "2026-12-28",
      nowMs: Date.parse("2026-12-29T00:30:00.000Z"),
      mode: "daily",
      chainContext: chain1,
      wormWriter: writer,
      anchorConfig: { localAnchorLogPath: anchorLog },
    });
    assert.equal(run1.uploadResult.ok, true);
    assert.equal(run1.report.metric_statuses.registered_accounts, "verified");

    // 2. Day 2 (2026-12-29) MISSED -> run Day 3 (2026-12-30)
    const chain3 = await resolveChainContext({ verifier, environment: "local_dev", auditDate: "2026-12-30" });
    assert.equal(chain3.prev_snapshot_sha256, run1.report_sha256);
    assert.equal(chain3.logical_prev_date_sha256, null);
    assert.deepEqual(chain3.gap_dates, ["2026-12-29"]);

    const run3 = await executeAuditPipeline({
      readClient,
      schemaManifest: manifest,
      environment: "local_dev",
      databaseId: "in_memory_fixture",
      auditDate: "2026-12-30",
      nowMs: Date.parse("2026-12-31T00:30:00.000Z"),
      mode: "daily",
      chainContext: chain3,
      wormWriter: writer,
      anchorConfig: { localAnchorLogPath: anchorLog },
    });
    assert.equal(run3.uploadResult.ok, true);

    // 3. Recovery run for missed 2026-12-29 appends after Day 3 chronologically without altering Day 1 or Day 3
    const chainRec = await resolveChainContext({
      verifier,
      environment: "local_dev",
      auditDate: "2026-12-29",
      mode: "recovery_missed_day",
    });
    assert.equal(chainRec.prev_snapshot_sha256, run3.report_sha256);
    const runRec = await executeAuditPipeline({
      readClient,
      schemaManifest: manifest,
      environment: "local_dev",
      databaseId: "in_memory_fixture",
      auditDate: "2026-12-29",
      nowMs: Date.parse("2026-12-31T02:00:00.000Z"),
      mode: "recovery_missed_day",
      chainContext: chainRec,
      wormWriter: writer,
      anchorConfig: { localAnchorLogPath: anchorLog },
    });
    assert.equal(runRec.report.metric_statuses.registered_accounts, "estimated");

    // 4. Duplicate key PutObject (If-None-Match: *) -> 412 Precondition Failed
    await assert.rejects(
      () => writer.putImmutableSnapshot({ key: run1.objectKey, canonicalBytes: run1.canonicalBytes }),
      /412 Precondition Failed/
    );

    // 5. Unconditional PutObject lacking If-None-Match -> 403 AccessDenied
    const badSigned = signS3Request({
      method: "PUT",
      endpoint: "https://s3.mock.local",
      bucket: mockS3.bucket,
      key: "local_dev/daily/2026/12/31/evil.json",
      body: Buffer.from("{}"),
      accessKeyId: "AKIA_TEST",
      secretAccessKey: "SECRET_TEST",
    });
    const badRes = await mockS3.fetchImpl(badSigned.url, { method: "PUT", headers: badSigned.headers, body: badSigned.body });
    assert.equal(badRes.status, 403);

    // 6. Unauthorized DeleteObject under COMPLIANCE lock -> 403 AccessDenied
    const delSigned = signS3Request({
      method: "DELETE",
      endpoint: "https://s3.mock.local",
      bucket: mockS3.bucket,
      key: run1.objectKey,
      accessKeyId: "AKIA_TEST",
      secretAccessKey: "SECRET_TEST",
    });
    const delRes = await mockS3.fetchImpl(delSigned.url, { method: "DELETE", headers: delSigned.headers });
    assert.equal(delRes.status, 403);

    // 7. Failed snapshot upload (HTTP 503) MUST NOT emit detached hash anchor
    const anchorCountBefore = fs.readFileSync(anchorLog, "utf8").trim().split("\n").length;
    mockS3.setForcePutStatus(503);
    await assert.rejects(
      () =>
        executeAuditPipeline({
          readClient,
          schemaManifest: manifest,
          environment: "local_dev",
          databaseId: "in_memory_fixture",
          auditDate: "2026-12-31",
          mode: "daily",
          wormWriter: writer,
          anchorConfig: { localAnchorLogPath: anchorLog },
        }),
      /HTTP 503/
    );
    mockS3.setForcePutStatus(null);
    const anchorCountAfter = fs.readFileSync(anchorLog, "utf8").trim().split("\n").length;
    assert.equal(anchorCountAfter, anchorCountBefore, "Failed WORM upload must never emit an anchor");

    // 8. Independent verification passes across ALL snapshots (Day 1 -> Day 3 -> Day 2 recovery) & detached anchors
    const anchors = fs.readFileSync(anchorLog, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(anchors.length, 3);

    const fullPrefixClean = await verifier.verifyPrefix({
      prefix: "local_dev/daily/",
      verifyRetention: true,
      anchorRecords: anchors,
    });
    assert.equal(fullPrefixClean.ok, true, JSON.stringify(fullPrefixClean.errors));
    assert.equal(fullPrefixClean.snapshot_count, 3);

    // 9. Flip 1 byte in stored snapshot -> verifyPrefix detects tampering immediately
    mockS3.tamperLatestBody(run1.objectKey, (buf) => {
      const text = buf.toString("utf8").replace('"total_accounts":8', '"total_accounts":9');
      return Buffer.from(text, "utf8");
    });
    const tamperedResult = await verifier.verifyPrefix({
      prefix: "local_dev/daily/2026/12/28/",
      verifyRetention: true,
      anchorRecords: anchors.filter((a) => a.s3_key.startsWith("local_dev/daily/2026/12/28/")),
    });
    assert.equal(tamperedResult.ok, false);
    assert.ok(tamperedResult.errors.some((e) => /SHA-256 mismatch/i.test(e)));

    // 10. Inject delete marker on Day 3 -> verifyPrefix detects delete marker
    mockS3.injectDeleteMarker(run3.objectKey);
    const dmResult = await verifier.verifyPrefix({
      prefix: "local_dev/daily/2026/12/30/",
      verifyRetention: false,
    });
    assert.equal(dmResult.ok, false);
    assert.ok(dmResult.errors.some((e) => /delete marker/i.test(e)));
  } finally {
    readClient.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
