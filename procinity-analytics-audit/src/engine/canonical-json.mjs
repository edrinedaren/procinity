import crypto from "node:crypto";

export function sortValue(value) {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sortValue(item));
  }
  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    if (value[key] === undefined) continue;
    sorted[key] = sortValue(value[key]);
  }
  return sorted;
}

export function canonicalStringify(value) {
  return JSON.stringify(sortValue(value));
}

export function sha256Hex(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function sha256Canonical(obj) {
  return sha256Hex(Buffer.from(canonicalStringify(obj), "utf8"));
}

/**
 * Computes canonical report_sha256 over the report payload excluding integrity.report_sha256,
 * then seals integrity.report_sha256 inside the returned canonical JSON envelope.
 */
export function sealSnapshotEnvelope(reportWithoutHash) {
  const cleanBody = structuredClone(reportWithoutHash);
  if (!cleanBody.integrity || typeof cleanBody.integrity !== "object") {
    cleanBody.integrity = {};
  }
  delete cleanBody.integrity.report_sha256;

  const report_sha256 = sha256Canonical(cleanBody);
  const sealed = {
    ...cleanBody,
    integrity: {
      ...cleanBody.integrity,
      report_sha256,
    },
  };
  const canonicalBytes = Buffer.from(canonicalStringify(sealed), "utf8");
  const file_sha256 = sha256Hex(canonicalBytes);

  return {
    envelope: sealed,
    canonicalBytes,
    report_sha256,
    file_sha256,
  };
}

export function verifySnapshotEnvelope(parsed) {
  if (!parsed || typeof parsed !== "object" || !parsed.integrity?.report_sha256) {
    return { valid: false, reason: "Missing integrity.report_sha256 in snapshot." };
  }
  const claimed = String(parsed.integrity.report_sha256);
  const bodyForHash = structuredClone(parsed);
  delete bodyForHash.integrity.report_sha256;
  const computed = sha256Canonical(bodyForHash);
  if (computed !== claimed) {
    return {
      valid: false,
      reason: `SHA-256 mismatch: expected ${claimed}, computed ${computed}`,
      claimed,
      computed,
    };
  }
  return { valid: true, report_sha256: computed };
}
