import crypto from "node:crypto";

function hmac(key, data) {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256HexBuf(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function rfc3986Encode(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

export function encodeS3Path(key) {
  return String(key)
    .split("/")
    .map((seg) => rfc3986Encode(seg))
    .join("/");
}

export function signS3Request({
  method,
  endpoint,
  region = "us-east-1",
  bucket,
  key = "",
  query = {},
  headers = {},
  body = Buffer.alloc(0),
  accessKeyId,
  secretAccessKey,
  nowDate = new Date(),
}) {
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error("S3 request signing requires endpoint, bucket, accessKeyId, and secretAccessKey.");
  }

  const baseUrl = new URL(endpoint);
  const amzDate = nowDate.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);

  const bodyBuf = Buffer.isBuffer(body) ? body : Buffer.from(body || "", "utf8");
  const payloadHash = sha256HexBuf(bodyBuf);

  const normalizedKey = key ? encodeS3Path(key.replace(/^\/+/, "")) : "";
  const isVirtualHosted = baseUrl.hostname.toLowerCase().startsWith(String(bucket).toLowerCase() + ".");
  const basePath = baseUrl.pathname.replace(/\/$/, "");
  const canonicalUri = isVirtualHosted
    ? `${basePath}/${normalizedKey}`
    : `${basePath}/${encodeURIComponent(bucket)}${normalizedKey ? "/" + normalizedKey : ""}`;

  const qPairs = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => [rfc3986Encode(k), rfc3986Encode(String(v))]);
  qPairs.sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[0] < b[0] ? -1 : 1));
  const canonicalQueryString = qPairs.map(([k, v]) => `${k}=${v}`).join("&");

  const signHeaders = {
    host: baseUrl.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  for (const [k, v] of Object.entries(headers)) {
    if (v !== undefined && v !== null) {
      signHeaders[k.toLowerCase()] = String(v).trim();
    }
  }

  const sortedHeaderKeys = Object.keys(signHeaders).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${signHeaders[k]}\n`).join("");
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    sha256HexBuf(Buffer.from(canonicalRequest, "utf8")),
  ].join("\n");

  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const url = `${baseUrl.origin}${canonicalUri}${canonicalQueryString ? "?" + canonicalQueryString : ""}`;
  return {
    url,
    method: method.toUpperCase(),
    headers: {
      ...signHeaders,
      authorization,
    },
    body: method.toUpperCase() === "GET" || method.toUpperCase() === "HEAD" ? undefined : bodyBuf,
  };
}

export function extractXmlTags(xml, tagName) {
  const re = new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`, "g");
  const out = [];
  let m;
  while ((m = re.exec(xml)) !== null) {
    out.push(m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
  }
  return out;
}

export function parseListVersionsXml(xml) {
  const versionBlocks = [];
  const vRe = /<Version>([\s\S]*?)<\/Version>/g;
  let vm;
  while ((vm = vRe.exec(xml)) !== null) {
    const b = vm[1];
    versionBlocks.push({
      key: extractXmlTags(b, "Key")[0] || "",
      versionId: extractXmlTags(b, "VersionId")[0] || "",
      isLatest: extractXmlTags(b, "IsLatest")[0] === "true",
      lastModified: extractXmlTags(b, "LastModified")[0] || "",
      etag: (extractXmlTags(b, "ETag")[0] || "").replace(/"/g, ""),
      size: Number(extractXmlTags(b, "Size")[0] || 0),
    });
  }

  const deleteMarkers = [];
  const dRe = /<DeleteMarker>([\s\S]*?)<\/DeleteMarker>/g;
  let dm;
  while ((dm = dRe.exec(xml)) !== null) {
    const b = dm[1];
    deleteMarkers.push({
      key: extractXmlTags(b, "Key")[0] || "",
      versionId: extractXmlTags(b, "VersionId")[0] || "",
      isLatest: extractXmlTags(b, "IsLatest")[0] === "true",
      lastModified: extractXmlTags(b, "LastModified")[0] || "",
    });
  }

  const isTruncated = extractXmlTags(xml, "IsTruncated")[0] === "true";
  const nextKeyMarker = extractXmlTags(xml, "NextKeyMarker")[0] || null;
  const nextVersionIdMarker = extractXmlTags(xml, "NextVersionIdMarker")[0] || null;

  return {
    versions: versionBlocks,
    deleteMarkers,
    isTruncated,
    nextKeyMarker,
    nextVersionIdMarker,
  };
}
