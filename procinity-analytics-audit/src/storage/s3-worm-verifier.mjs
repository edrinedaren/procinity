import { extractXmlTags, parseListVersionsXml, signS3Request } from "./s3-sigv4.mjs";
import { verifySnapshotEnvelope, sha256Hex } from "../engine/canonical-json.mjs";

export class S3WormVerifier {
  constructor({
    endpoint,
    region = "us-east-1",
    bucket,
    accessKeyId,
    secretAccessKey,
    fetchImpl = fetch,
  }) {
    this.endpoint = endpoint;
    this.region = region;
    this.bucket = bucket;
    this.accessKeyId = accessKeyId;
    this.secretAccessKey = secretAccessKey;
    this.fetchImpl = fetchImpl;
  }

  async _signedFetch({ method = "GET", key = "", query = {} }) {
    const signed = signS3Request({
      method,
      endpoint: this.endpoint,
      region: this.region,
      bucket: this.bucket,
      key,
      query,
      accessKeyId: this.accessKeyId,
      secretAccessKey: this.secretAccessKey,
    });
    const res = await this.fetchImpl(signed.url, {
      method: signed.method,
      headers: signed.headers,
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`S3 verifier HTTP ${res.status} on ${method} ${key || "/"}: ${text.slice(0, 240)}`);
    }
    return { status: res.status, headers: res.headers, text };
  }

  async listAllVersions(prefix) {
    const allVersions = [];
    const allDeleteMarkers = [];
    let keyMarker;
    let versionIdMarker;

    while (true) {
      const query = { versions: "", prefix };
      if (keyMarker) query["key-marker"] = keyMarker;
      if (versionIdMarker) query["version-id-marker"] = versionIdMarker;

      const { text } = await this._signedFetch({ query });
      const parsed = parseListVersionsXml(text);
      allVersions.push(...parsed.versions);
      allDeleteMarkers.push(...parsed.deleteMarkers);
      if (!parsed.isTruncated) break;
      keyMarker = parsed.nextKeyMarker;
      versionIdMarker = parsed.nextVersionIdMarker;
    }

    return { versions: allVersions, deleteMarkers: allDeleteMarkers };
  }

  async getRetention(key, versionId) {
    const query = { retention: "" };
    if (versionId) query.versionId = versionId;
    const { text } = await this._signedFetch({ key, query });
    return {
      mode: extractXmlTags(text, "Mode")[0] || null,
      retainUntilDate: extractXmlTags(text, "RetainUntilDate")[0] || null,
    };
  }

  async getSnapshotObject(key, versionId) {
    const query = versionId ? { versionId } : {};
    const { text } = await this._signedFetch({ key, query });
    return { rawText: text, parsed: JSON.parse(text) };
  }

  /**
   * Audits all snapshots under a prefix (e.g., "production_d1/daily/"):
   * - Enforces max 1 version per key & 0 delete markers
   * - Verifies Object Lock COMPLIANCE mode (when verifyRetention=true)
   * - Verifies SHA-256 over canonical JSON
   * - Verifies unbroken physical prev_snapshot_sha256 chain & optional detached anchors
   */
  async verifyPrefix({ prefix = "production_d1/daily/", verifyRetention = true, anchorRecords = [] } = {}) {
    const { versions, deleteMarkers } = await this.listAllVersions(prefix);
    const errors = [];

    if (deleteMarkers.length > 0) {
      errors.push(`Found ${deleteMarkers.length} unexpected delete marker(s) under ${prefix}.`);
    }

    const versionsByKey = new Map();
    for (const v of versions) {
      if (!versionsByKey.has(v.key)) versionsByKey.set(v.key, []);
      versionsByKey.get(v.key).push(v);
    }

    const verifiedSnapshots = [];
    for (const [key, list] of Array.from(versionsByKey.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      if (list.length !== 1) {
        errors.push(`Key "${key}" has ${list.length} versions (expected exactly 1 immutable version).`);
      }
      const target = list[0];

      if (verifyRetention) {
        try {
          const ret = await this.getRetention(key, target.versionId);
          if (ret.mode !== "COMPLIANCE") {
            errors.push(`Key "${key}" retention mode is "${ret.mode}" (expected COMPLIANCE).`);
          }
        } catch (err) {
          errors.push(`Key "${key}" retention check failed: ${err.message}`);
        }
      }

      const { rawText, parsed } = await this.getSnapshotObject(key, target.versionId);
      const hashResult = verifySnapshotEnvelope(parsed);
      if (!hashResult.valid) {
        errors.push(`Key "${key}" failed integrity check: ${hashResult.reason}`);
      }
      verifiedSnapshots.push({
        key,
        versionId: target.versionId,
        audit_date: parsed.audit_date,
        generated_at_ms: parsed.generated_at_ms,
        run_type: parsed.run_type,
        run_id: parsed.run_id,
        report_sha256: parsed.integrity?.report_sha256,
        file_sha256: sha256Hex(Buffer.from(rawText, "utf8")),
        prev_snapshot_sha256: parsed.integrity?.prev_snapshot_sha256 || null,
        logical_prev_date_sha256: parsed.integrity?.logical_prev_date_sha256 || null,
      });
    }

    // Order chronologically by physical creation timestamp (generated_at_ms) so missed-day recovery runs link to the physical tip
    verifiedSnapshots.sort((a, b) => {
      const diff = (a.generated_at_ms || 0) - (b.generated_at_ms || 0);
      if (diff !== 0) return diff;
      if (a.audit_date !== b.audit_date) return a.audit_date < b.audit_date ? -1 : 1;
      return a.key < b.key ? -1 : 1;
    });

    const seenShas = new Set();
    for (let i = 0; i < verifiedSnapshots.length; i++) {
      const cur = verifiedSnapshots[i];
      if (i === 0 && prefix.endsWith("daily/") && cur.prev_snapshot_sha256 !== null) {
        errors.push(`Root snapshot "${cur.key}" unexpectedly references missing prior hash "${cur.prev_snapshot_sha256}".`);
      }
      if (i > 0 && cur.prev_snapshot_sha256 && !seenShas.has(cur.prev_snapshot_sha256)) {
        errors.push(`Chain break at "${cur.key}": prev_snapshot_sha256 "${cur.prev_snapshot_sha256}" not found in prior verified snapshots.`);
      }
      if (i > 0 && cur.prev_snapshot_sha256 !== verifiedSnapshots[i - 1].report_sha256) {
        errors.push(
          `Chain order mismatch at "${cur.key}": prev_snapshot_sha256="${cur.prev_snapshot_sha256}", expected preceding snapshot "${verifiedSnapshots[i - 1].report_sha256}".`
        );
      }
      if (cur.report_sha256) seenShas.add(cur.report_sha256);
    }

    // Verify supplied detached anchors
    const snapByKey = new Map(verifiedSnapshots.map((s) => [s.key, s]));
    for (const anc of anchorRecords) {
      const snap = snapByKey.get(anc.s3_key);
      if (!snap) {
        errors.push(`Detached anchor references missing snapshot key "${anc.s3_key}".`);
        continue;
      }
      if (anc.report_sha256 !== snap.report_sha256) {
        errors.push(`Detached anchor report_sha256 mismatch on "${anc.s3_key}".`);
      }
      if (anc.file_sha256 && anc.file_sha256 !== snap.file_sha256) {
        errors.push(`Detached anchor file_sha256 mismatch on "${anc.s3_key}".`);
      }
    }

    return {
      ok: errors.length === 0,
      snapshot_count: verifiedSnapshots.length,
      delete_marker_count: deleteMarkers.length,
      errors,
      snapshots: verifiedSnapshots,
    };
  }
}
