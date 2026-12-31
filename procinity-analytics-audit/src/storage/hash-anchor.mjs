import fs from "node:fs";
import path from "node:path";

/**
 * Publishes an independent detached hash anchor ONLY after confirmed WORM snapshot creation.
 */
export async function emitDetachedAnchor({
  webhookUrl = null,
  webhookToken = null,
  localAnchorLogPath = null,
  fetchImpl = fetch,
  anchorRecord,
}) {
  if (!anchorRecord || !anchorRecord.report_sha256 || !anchorRecord.s3_key) {
    throw new Error("Detached anchor requires report_sha256 and s3_key.");
  }

  const results = [];

  if (webhookUrl) {
    const headers = { "content-type": "application/json" };
    if (webhookToken) headers.authorization = `Bearer ${webhookToken}`;
    const res = await fetchImpl(webhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(anchorRecord),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Detached anchor webhook failed (HTTP ${res.status}): ${txt.slice(0, 200)}`);
    }
    results.push({ target: "webhook", status: res.status });
  }

  if (localAnchorLogPath) {
    fs.mkdirSync(path.dirname(localAnchorLogPath), { recursive: true });
    fs.appendFileSync(localAnchorLogPath, JSON.stringify(anchorRecord) + "\n", "utf8");
    results.push({ target: "append_only_file", path: localAnchorLogPath });
  }

  if (results.length === 0) {
    return {
      status: "skipped_unconfigured",
      reason: "No AUDIT_ANCHOR_WEBHOOK_URL or anchor log configured.",
    };
  }

  return {
    status: "anchored",
    targets: results,
    anchor: anchorRecord,
  };
}
