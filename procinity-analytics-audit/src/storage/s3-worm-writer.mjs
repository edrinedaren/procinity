import crypto from "node:crypto";
import { signS3Request } from "./s3-sigv4.mjs";

export class S3WormWriter {
  constructor({
    endpoint,
    region = "us-east-1",
    bucket,
    accessKeyId,
    secretAccessKey,
    retentionDays = 2555,
    fetchImpl = fetch,
  }) {
    this.endpoint = endpoint;
    this.region = region;
    this.bucket = bucket;
    this.accessKeyId = accessKeyId;
    this.secretAccessKey = secretAccessKey;
    this.retentionDays = Math.max(1, Number(retentionDays || 2555));
    this.fetchImpl = fetchImpl;
  }

  /**
   * Create-only upload enforcing If-None-Match: * and Object Lock COMPLIANCE retention.
   * Never overwrites or falls back to unconditional PutObject.
   */
  async putImmutableSnapshot({ key, canonicalBytes, nowDate = new Date() }) {
    if (!key) throw new Error("Snapshot object key is required.");
    const retainUntil = new Date(nowDate.getTime() + this.retentionDays * 86400000).toISOString();
    const contentMd5 = crypto.createHash("md5").update(canonicalBytes).digest("base64");

    const signed = signS3Request({
      method: "PUT",
      endpoint: this.endpoint,
      region: this.region,
      bucket: this.bucket,
      key,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-md5": contentMd5,
        "if-none-match": "*",
        "x-amz-object-lock-mode": "COMPLIANCE",
        "x-amz-object-lock-retain-until-date": retainUntil,
      },
      body: canonicalBytes,
      accessKeyId: this.accessKeyId,
      secretAccessKey: this.secretAccessKey,
      nowDate,
    });

    const res = await this.fetchImpl(signed.url, {
      method: signed.method,
      headers: signed.headers,
      body: signed.body,
    });

    if (res.status === 412) {
      throw new Error(`WORM write refused (412 Precondition Failed): snapshot key "${key}" already exists.`);
    }
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`WORM snapshot upload failed (HTTP ${res.status}): ${errBody.slice(0, 300)}`);
    }

    const versionId = res.headers.get("x-amz-version-id") || null;
    const etag = (res.headers.get("etag") || "").replace(/"/g, "");
    return {
      ok: true,
      bucket: this.bucket,
      key,
      versionId,
      etag,
      objectLockMode: "COMPLIANCE",
      retainUntilDate: retainUntil,
    };
  }
}
