import crypto from "node:crypto";

export function createMockS3Server({ bucket = "audit-worm-bucket" } = {}) {
  const objects = new Map(); // key -> [{ versionId, isDeleteMarker, body, etag, mode, retainUntilDate }]
  let forcePutStatus = null;
  let versionCounter = 0;

  function setForcePutStatus(status) {
    forcePutStatus = status;
  }

  function tamperLatestBody(key, mutatorFn) {
    const list = objects.get(key);
    if (!list || !list.length) throw new Error(`Key ${key} missing in mock S3`);
    const latest = list[list.length - 1];
    latest.body = mutatorFn(latest.body);
  }

  function injectDeleteMarker(key) {
    const list = objects.get(key) || [];
    list.push({
      versionId: `dm_${++versionCounter}`,
      isDeleteMarker: true,
      lastModified: new Date().toISOString(),
    });
    objects.set(key, list);
  }

  async function fetchImpl(urlStr, init = {}) {
    const u = new URL(urlStr);
    const method = (init.method || "GET").toUpperCase();
    const headers = new Map(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const prefixMatch = u.pathname.match(new RegExp(`^/${bucket}/?(.*)$`));
    if (!prefixMatch) {
      return new Response("<Error><Code>NoSuchBucket</Code></Error>", { status: 404 });
    }
    const key = decodeURIComponent(prefixMatch[1] || "");

    // ListObjectVersions (?versions=&prefix=...)
    if (method === "GET" && u.searchParams.has("versions") && !key) {
      const prefix = u.searchParams.get("prefix") || "";
      const versXml = [];
      const dmXml = [];
      for (const [k, list] of objects.entries()) {
        if (!k.startsWith(prefix)) continue;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          const isLatest = i === list.length - 1;
          if (item.isDeleteMarker) {
            dmXml.push(
              `<DeleteMarker><Key>${k}</Key><VersionId>${item.versionId}</VersionId><IsLatest>${isLatest}</IsLatest><LastModified>${item.lastModified}</LastModified></DeleteMarker>`
            );
          } else {
            versXml.push(
              `<Version><Key>${k}</Key><VersionId>${item.versionId}</VersionId><IsLatest>${isLatest}</IsLatest><LastModified>${item.lastModified}</LastModified><ETag>"${item.etag}"</ETag><Size>${item.body.length}</Size></Version>`
            );
          }
        }
      }
      const xml = `<ListVersionsResult><Name>${bucket}</Name><IsTruncated>false</IsTruncated>${versXml.join("")}${dmXml.join("")}</ListVersionsResult>`;
      return new Response(xml, { status: 200, headers: { "content-type": "application/xml" } });
    }

    // PutObject (WORM + If-None-Match: * bucket policy)
    if (method === "PUT" && key) {
      if (forcePutStatus) {
        return new Response(`<Error><Code>InjectedError</Code></Error>`, { status: forcePutStatus });
      }
      // Simulated Bucket Policy denying unconditional puts
      if (headers.get("if-none-match") !== "*") {
        return new Response(`<Error><Code>AccessDenied</Code><Message>Bucket policy requires If-None-Match: *</Message></Error>`, {
          status: 403,
        });
      }
      // Conditional write check: key exists -> 412
      if (objects.has(key) && objects.get(key).length > 0) {
        return new Response(`<Error><Code>PreconditionFailed</Code></Error>`, { status: 412 });
      }
      const mode = headers.get("x-amz-object-lock-mode") || "NONE";
      const retainUntil = headers.get("x-amz-object-lock-retain-until-date") || "";
      const bodyBuf = Buffer.isBuffer(init.body) ? init.body : Buffer.from(init.body || "");
      const etag = crypto.createHash("md5").update(bodyBuf).digest("hex");
      const versionId = `v_${++versionCounter}`;

      objects.set(key, [
        {
          versionId,
          isDeleteMarker: false,
          body: bodyBuf,
          etag,
          mode,
          retainUntilDate: retainUntil,
          lastModified: new Date().toISOString(),
        },
      ]);

      return new Response("", {
        status: 200,
        headers: {
          "x-amz-version-id": versionId,
          etag: `"${etag}"`,
        },
      });
    }

    // DeleteObject / DeleteObjectVersion -> blocked under COMPLIANCE Object Lock
    if (method === "DELETE" && key) {
      const list = objects.get(key) || [];
      const hasComplianceLock = list.some((v) => !v.isDeleteMarker && v.mode === "COMPLIANCE");
      if (hasComplianceLock) {
        return new Response(
          `<Error><Code>AccessDenied</Code><Message>Access Denied: Object Lock COMPLIANCE retention prevents deletion.</Message></Error>`,
          { status: 403 }
        );
      }
      return new Response("", { status: 204 });
    }

    // GetObjectRetention
    if (method === "GET" && u.searchParams.has("retention") && key) {
      const list = objects.get(key) || [];
      const vid = u.searchParams.get("versionId");
      const item = vid ? list.find((v) => v.versionId === vid) : list[list.length - 1];
      if (!item || item.isDeleteMarker) return new Response("", { status: 404 });
      return new Response(
        `<Retention><Mode>${item.mode}</Mode><RetainUntilDate>${item.retainUntilDate}</RetainUntilDate></Retention>`,
        { status: 200 }
      );
    }

    // GetObject / GetObjectVersion
    if (method === "GET" && key) {
      const list = objects.get(key) || [];
      const vid = u.searchParams.get("versionId");
      const item = vid ? list.find((v) => v.versionId === vid) : list[list.length - 1];
      if (!item || item.isDeleteMarker) return new Response("", { status: 404 });
      return new Response(item.body, {
        status: 200,
        headers: { "content-type": "application/json", etag: `"${item.etag}"` },
      });
    }

    return new Response("<Error><Code>NotImplemented</Code></Error>", { status: 501 });
  }

  return {
    bucket,
    objects,
    fetchImpl,
    setForcePutStatus,
    tamperLatestBody,
    injectDeleteMarker,
  };
}
