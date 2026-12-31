import fs from "node:fs";
import path from "node:path";
import { CloudflareD1ReadClient, LocalSqliteReadClient, PRODUCTION_D1_DATABASE_ID } from "../d1/read-only-client.mjs";
import { S3WormWriter } from "../storage/s3-worm-writer.mjs";
import { S3WormVerifier } from "../storage/s3-worm-verifier.mjs";
import { executeAuditPipeline, loadDefaultConfigs, resolveChainContext, ROOT_DIR } from "../engine/run-audit-core.mjs";
import { previousCompletedUtcDate } from "../engine/timestamps.mjs";

function loadOptionalDotEnv() {
  const envPath = path.join(ROOT_DIR, ".env");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadOptionalDotEnv();

export function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const eq = a.indexOf("=");
    if (eq !== -1) {
      args[a.slice(2, eq)] = a.slice(eq + 1);
    } else if (argv[i + 1] && !argv[i + 1].startsWith("--")) {
      args[a.slice(2)] = argv[++i];
    } else {
      args[a.slice(2)] = true;
    }
  }
  return args;
}

export function createClientsFromEnv(args) {
  const { prodConfig, schemaManifest } = loadDefaultConfigs();
  const isLocal = Boolean(args["local-db"]);
  const environment = isLocal ? "local_dev" : "production_d1";

  const readClient = isLocal
    ? new LocalSqliteReadClient({ dbPath: args["local-db"], environment: "local_dev" })
    : new CloudflareD1ReadClient({
        accountId: process.env.PROCINITY_CF_ACCOUNT_ID,
        databaseId: process.env.PROCINITY_CF_D1_DATABASE_ID || prodConfig.database_id || PRODUCTION_D1_DATABASE_ID,
        apiToken: process.env.PROCINITY_AUDIT_D1_READ_TOKEN,
        environment: "production_d1",
        expectedDatabaseId: PRODUCTION_D1_DATABASE_ID,
      });

  const hasS3Write =
    process.env.AUDIT_S3_ENDPOINT &&
    process.env.AUDIT_S3_BUCKET &&
    process.env.AUDIT_S3_ACCESS_KEY_ID &&
    process.env.AUDIT_S3_SECRET_ACCESS_KEY;

  const wormWriter =
    !args["dry-run"] && hasS3Write
      ? new S3WormWriter({
          endpoint: process.env.AUDIT_S3_ENDPOINT,
          region: process.env.AUDIT_S3_REGION || "us-east-1",
          bucket: process.env.AUDIT_S3_BUCKET,
          accessKeyId: process.env.AUDIT_S3_ACCESS_KEY_ID,
          secretAccessKey: process.env.AUDIT_S3_SECRET_ACCESS_KEY,
          retentionDays: Number(process.env.AUDIT_S3_RETENTION_DAYS || 2555),
        })
      : null;

  const hasS3Verify =
    process.env.AUDIT_S3_ENDPOINT &&
    process.env.AUDIT_S3_BUCKET &&
    (process.env.AUDIT_VERIFY_S3_ACCESS_KEY_ID || process.env.AUDIT_S3_ACCESS_KEY_ID) &&
    (process.env.AUDIT_VERIFY_S3_SECRET_ACCESS_KEY || process.env.AUDIT_S3_SECRET_ACCESS_KEY);

  const s3Verifier = hasS3Verify
    ? new S3WormVerifier({
        endpoint: process.env.AUDIT_S3_ENDPOINT,
        region: process.env.AUDIT_S3_REGION || "us-east-1",
        bucket: process.env.AUDIT_S3_BUCKET,
        accessKeyId: process.env.AUDIT_VERIFY_S3_ACCESS_KEY_ID || process.env.AUDIT_S3_ACCESS_KEY_ID,
        secretAccessKey: process.env.AUDIT_VERIFY_S3_SECRET_ACCESS_KEY || process.env.AUDIT_S3_SECRET_ACCESS_KEY,
      })
    : null;

  const anchorConfig =
    process.env.AUDIT_ANCHOR_WEBHOOK_URL || args["anchor-log"]
      ? {
          webhookUrl: process.env.AUDIT_ANCHOR_WEBHOOK_URL || null,
          webhookToken: process.env.AUDIT_ANCHOR_WEBHOOK_TOKEN || null,
          localAnchorLogPath: args["anchor-log"] || null,
        }
      : null;

  const cutoverEnv = process.env.AUDIT_CUTOVER_MS;
  const cutoverMs = cutoverEnv && /^\d+$/.test(cutoverEnv.trim()) ? Number(cutoverEnv.trim()) : prodConfig.cutover_ms;

  return {
    environment,
    databaseId: isLocal ? `local_dev:${args["local-db"]}` : readClient.databaseId,
    schemaManifest,
    readClient,
    wormWriter,
    s3Verifier,
    anchorConfig,
    cutoverMs,
  };
}

export async function runCli(forcedMode = null) {
  const args = parseCliArgs(process.argv.slice(2));
  const mode = forcedMode || String(args.mode || "daily");
  const auditDate = String(args.date || previousCompletedUtcDate());
  const dryRun = Boolean(args["dry-run"]);
  const outDir = args["out-dir"] ? String(args["out-dir"]) : null;
  const sourceAFile = args["source-a-file"] ? String(args["source-a-file"]) : null;
  const supersedesSha = args.supersedes ? String(args.supersedes) : null;

  const ctx = createClientsFromEnv(args);
  try {
    if (!dryRun && !args["allow-no-worm"] && !ctx.wormWriter) {
      throw new Error(
        "WORM S3 upload credentials are not configured. Pass --dry-run (or --allow-no-worm for local JSON output only) or set AUDIT_S3_* variables."
      );
    }

    const chainContext = await resolveChainContext({
      verifier: ctx.s3Verifier,
      environment: ctx.environment,
      auditDate,
      mode,
      supersedesSha,
    });

    const result = await executeAuditPipeline({
      readClient: ctx.readClient,
      schemaManifest: ctx.schemaManifest,
      environment: ctx.environment,
      databaseId: ctx.databaseId,
      auditDate,
      mode,
      cutoverMs: ctx.cutoverMs,
      sourceAFile,
      chainContext,
      wormWriter: ctx.wormWriter,
      anchorConfig: ctx.anchorConfig,
      outDir,
      dryRun,
    });

    console.log(result.markdownSummary);
    console.log("");
    console.log(
      JSON.stringify(
        {
          ok: result.ok,
          environment: result.report.environment,
          audit_date: result.report.audit_date,
          run_type: result.report.run_type,
          object_key: result.objectKey,
          report_sha256: result.report_sha256,
          upload: result.uploadResult,
          anchor: result.anchorResult,
          local_files: result.localFiles,
        },
        null,
        2
      )
    );

    if (!result.ok) {
      process.exitCode = 2;
    }
  } finally {
    if (typeof ctx.readClient.close === "function") ctx.readClient.close();
  }
}
