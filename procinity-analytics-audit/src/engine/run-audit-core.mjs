import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspectSchemaDrift } from "./schema-check.mjs";
import { runSourceBSql } from "./sql-runner.mjs";
import { runSourceCJs } from "./js-recalculate.mjs";
import { loadSourceASnapshot } from "../dashboard/source-a-client.mjs";
import { reconcileAudit } from "./reconcile.mjs";
import { buildSnapshotReport } from "./report-builder.mjs";
import { addUtcDays, previousCompletedUtcDate, utcDayWindow } from "./timestamps.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, "../..");

export function loadDefaultConfigs() {
  const prodConfig = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "config/production.json"), "utf8"));
  const schemaManifest = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "config/schema-manifest.v1.json"), "utf8"));
  return { prodConfig, schemaManifest };
}

export async function resolveChainContext({ verifier = null, environment, auditDate, mode = "daily", supersedesSha = null }) {
  if (!verifier) {
    return {
      prev_snapshot_sha256: null,
      prev_snapshot_key: null,
      logical_prev_date_sha256: null,
      gap_dates: [],
      supersedes_snapshot_sha256: supersedesSha,
    };
  }

  const prefix = `${environment}/daily/`;
  const verification = await verifier.verifyPrefix({ prefix, verifyRetention: false });
  const existing = verification.snapshots || [];
  if (existing.length === 0) {
    return {
      prev_snapshot_sha256: null,
      prev_snapshot_key: null,
      logical_prev_date_sha256: null,
      gap_dates: [],
      supersedes_snapshot_sha256: supersedesSha,
    };
  }

  const physicalTip = existing[existing.length - 1];
  const expectedPrevDate = addUtcDays(auditDate, -1);
  const logicalMatch = [...existing].reverse().find((s) => s.audit_date === expectedPrevDate) || null;

  const gapDates = [];
  if (!logicalMatch && physicalTip.audit_date < expectedPrevDate) {
    let cur = addUtcDays(physicalTip.audit_date, 1);
    while (cur <= expectedPrevDate && gapDates.length < 366) {
      gapDates.push(cur);
      cur = addUtcDays(cur, 1);
    }
  }

  return {
    prev_snapshot_sha256: physicalTip.report_sha256,
    prev_snapshot_key: physicalTip.key,
    logical_prev_date_sha256: logicalMatch ? logicalMatch.report_sha256 : null,
    gap_dates: gapDates,
    supersedes_snapshot_sha256: mode === "rerun_correction" ? supersedesSha : null,
  };
}

export async function executeAuditPipeline({
  readClient,
  schemaManifest,
  environment,
  databaseId,
  auditDate = previousCompletedUtcDate(),
  nowMs = Date.now(),
  mode = "daily",
  cutoverMs = null,
  sourceAFile = null,
  sourceAPayload = null,
  chainContext = {},
  wormWriter = null,
  anchorConfig = null,
  outDir = null,
  dryRun = false,
}) {
  const window = utcDayWindow(auditDate);
  const schemaCheck = await inspectSchemaDrift(readClient, schemaManifest);
  const sourceB = await runSourceBSql(readClient, { ...window, now_ms: nowMs, cutover_ms: cutoverMs, schemaCheck });
  const sourceC = await runSourceCJs(readClient, { ...window, now_ms: nowMs, cutover_ms: cutoverMs, schemaCheck });
  const sourceA = loadSourceASnapshot({ filePath: sourceAFile, rawPayload: sourceAPayload });

  const reconciliation = reconcileAudit({
    schemaCheck,
    sourceB,
    sourceC,
    sourceA,
    mode,
    cutover_ms: cutoverMs,
  });

  const built = buildSnapshotReport({
    environment,
    databaseId,
    auditDate,
    nowMs,
    mode,
    cutoverMs,
    schemaCheck,
    sourceB,
    sourceC,
    sourceA,
    reconciliation,
    chainContext,
  });

  let uploadResult = null;
  let anchorResult = null;

  if (!dryRun && wormWriter) {
    uploadResult = await wormWriter.putImmutableSnapshot({
      key: built.objectKey,
      canonicalBytes: built.canonicalBytes,
      nowDate: new Date(nowMs),
    });

    if (anchorConfig) {
      const { emitDetachedAnchor } = await import("../storage/hash-anchor.mjs");
      anchorResult = await emitDetachedAnchor({
        webhookUrl: anchorConfig.webhookUrl || null,
        webhookToken: anchorConfig.webhookToken || null,
        localAnchorLogPath: anchorConfig.localAnchorLogPath || null,
        fetchImpl: anchorConfig.fetchImpl || fetch,
        anchorRecord: {
          anchored_at_utc: new Date(nowMs).toISOString(),
          environment,
          audit_date: auditDate,
          run_type: mode,
          run_id: built.envelope.run_id,
          s3_key: built.objectKey,
          s3_version_id: uploadResult.versionId,
          etag: uploadResult.etag,
          report_sha256: built.report_sha256,
          file_sha256: built.file_sha256,
          prev_snapshot_sha256: built.envelope.integrity.prev_snapshot_sha256,
          logical_prev_date_sha256: built.envelope.integrity.logical_prev_date_sha256,
        },
      });
    }
  }

  let localFiles = null;
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    const base = `${environment}_${auditDate}_${mode}_${built.envelope.run_id}`;
    const jsonPath = path.join(outDir, `${base}.json`);
    const mdPath = path.join(outDir, `${base}.md`);
    fs.writeFileSync(jsonPath, built.canonicalBytes);
    fs.writeFileSync(mdPath, built.markdownSummary + "\n", "utf8");
    localFiles = { jsonPath, mdPath };
  }

  return {
    ok: reconciliation.all_available_domains_match_between_sql_and_js,
    report: built.envelope,
    canonicalBytes: built.canonicalBytes,
    report_sha256: built.report_sha256,
    file_sha256: built.file_sha256,
    objectKey: built.objectKey,
    markdownSummary: built.markdownSummary,
    uploadResult,
    anchorResult,
    localFiles,
  };
}
