import fs from "node:fs";
import { parseCliArgs } from "./_common.mjs";
import { S3WormVerifier } from "../storage/s3-worm-verifier.mjs";

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const prefix = String(args.prefix || "production_d1/daily/");
  const verifyRetention = args["skip-retention"] ? false : true;

  let anchorRecords = [];
  if (args["anchor-log"] && fs.existsSync(args["anchor-log"])) {
    anchorRecords = fs
      .readFileSync(args["anchor-log"], "utf8")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  }

  const endpoint = process.env.AUDIT_S3_ENDPOINT;
  const bucket = process.env.AUDIT_S3_BUCKET;
  const accessKeyId = process.env.AUDIT_VERIFY_S3_ACCESS_KEY_ID || process.env.AUDIT_S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AUDIT_VERIFY_S3_SECRET_ACCESS_KEY || process.env.AUDIT_S3_SECRET_ACCESS_KEY;

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error("AUDIT_S3_ENDPOINT, AUDIT_S3_BUCKET, and verifier/S3 credentials are required.");
  }

  const verifier = new S3WormVerifier({
    endpoint,
    region: process.env.AUDIT_S3_REGION || "us-east-1",
    bucket,
    accessKeyId,
    secretAccessKey,
  });

  const result = await verifier.verifyPrefix({ prefix, verifyRetention, anchorRecords });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("[verify-snapshots] Error:", err.message || err);
  process.exit(1);
});
