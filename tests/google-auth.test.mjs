import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";

const ROOT = path.resolve(import.meta.dirname, "..");

function createTestEnv(extra = {}) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(fs.readFileSync(path.join(ROOT, "schema.sql"), "utf-8"));
  const DB = {
    prepare(sql) {
      let bound = [];
      return {
        bind(...args) {
          bound = args.map((a) => (a === undefined ? null : a));
          return this;
        },
        async first(col) {
          const row = sqlite.prepare(sql).get(...bound);
          return row ? (col ? row[col] : row) : null;
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...bound) || [], success: true, meta: {} };
        },
        async run() {
          const meta = sqlite.prepare(sql).run(...bound);
          return {
            success: true,
            meta: { changes: meta.changes, last_row_id: Number(meta.lastInsertRowid || 0) },
          };
        },
      };
    },
    async batch(stmts) {
      sqlite.exec("BEGIN");
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        sqlite.exec("COMMIT");
        return out;
      } catch (err) {
        try { sqlite.exec("ROLLBACK"); } catch {}
        throw err;
      }
    },
    async exec(sql) {
      sqlite.exec(sql);
    },
  };
  return {
    sqlite,
    env: {
      DB,
      FIREBASE_API_KEY: "test-firebase-api-key",
      GOOGLE_CLIENT_ID: "test-google-client-id",
      ...extra,
    },
  };
}

async function apiCall(env, method, apiPath, body, cookie) {
  const headers = { origin: "https://test.local" };
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await worker.fetch(
    new Request("https://test.local/api/" + apiPath, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
    env
  );
  const sc = res.headers.get("set-cookie");
  const nextCookie = sc ? sc.split(";")[0] : cookie;
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { status: res.status, data, cookie: nextCookie, setCookie: sc };
}

test("Google sign-in links existing email account and creates session even when process is undefined (Workers runtime)", async () => {
  const { env } = createTestEnv();
  const signup = await apiCall(env, "POST", "auth/signup", {
    email: "member@example.com",
    password: "Password123!",
    name: "Existing Member",
  });
  assert.equal(signup.status, 200);
  assert.ok(signup.cookie);

  const origFetch = globalThis.fetch;
  const origProcess = globalThis.process;
  globalThis.fetch = async (url) => {
    if (String(url).startsWith("https://identitytoolkit.googleapis.com/v1/accounts:lookup")) {
      return new Response(
        JSON.stringify({
          users: [
            {
              localId: "fb-uid-1",
              email: "member@example.com",
              emailVerified: true,
              displayName: "Existing Member",
              providerUserInfo: [{ providerId: "google.com", rawId: "google-sub-1", displayName: "Existing Member" }],
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    return origFetch(url);
  };

  try {
    // Simulate Cloudflare Workers runtime where global `process` is undefined
    Object.defineProperty(globalThis, "process", {
      value: undefined,
      configurable: true,
      writable: true,
    });

    const gLogin = await apiCall(env, "POST", "auth/google", { firebaseIdToken: "mock-fb-id-token" });
    assert.equal(gLogin.status, 200);
    assert.equal(gLogin.data.user.email, "member@example.com");
    assert.equal(gLogin.data.user.google, true);
    assert.equal(gLogin.data.user.hasPassword, true);
    assert.ok(gLogin.setCookie && gLogin.setCookie.includes("pc_session="));

    const me = await apiCall(env, "GET", "me", undefined, gLogin.cookie);
    assert.equal(me.status, 200);
    assert.equal(me.data.user.id, gLogin.data.user.id);
  } finally {
    Object.defineProperty(globalThis, "process", {
      value: origProcess,
      configurable: true,
      writable: true,
    });
    globalThis.fetch = origFetch;
  }
});

test("Google sign-in creates new user, persists session, and preserves email/password login", async () => {
  const { env } = createTestEnv();
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).startsWith("https://identitytoolkit.googleapis.com/v1/accounts:lookup")) {
      return new Response(
        JSON.stringify({
          users: [
            {
              localId: "fb-uid-new",
              emailVerified: true,
              providerUserInfo: [
                {
                  providerId: "google.com",
                  rawId: "google-sub-new",
                  email: "newgoogle@example.com",
                  displayName: "New Google User",
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    return origFetch(url);
  };

  try {
    const gNew = await apiCall(env, "POST", "auth/google", { firebaseIdToken: "mock-fb-id-token-2" });
    assert.equal(gNew.status, 200);
    assert.equal(gNew.data.user.email, "newgoogle@example.com");
    assert.equal(gNew.data.user.google, true);
    assert.ok(gNew.cookie);

    const me = await apiCall(env, "GET", "me", undefined, gNew.cookie);
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, "newgoogle@example.com");

    // Verify email/password signup & login remain unaffected
    const pwSignup = await apiCall(env, "POST", "auth/signup", {
      email: "pwonly@example.com",
      password: "Password123!",
      name: "PW Only",
    });
    assert.equal(pwSignup.status, 200);

    const pwLogin = await apiCall(env, "POST", "auth/login", {
      email: "pwonly@example.com",
      password: "Password123!",
    });
    assert.equal(pwLogin.status, 200);
    assert.equal(pwLogin.data.user.email, "pwonly@example.com");
    assert.ok(pwLogin.cookie);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Google sign-in upstream network failure returns safe 502 instead of generic 500", async () => {
  const { env } = createTestEnv();
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  try {
    const res = await apiCall(env, "POST", "auth/google", { firebaseIdToken: "mock-fb-id-token" });
    assert.equal(res.status, 502);
    assert.match(res.data.error, /Could not verify Google sign-in/);
  } finally {
    globalThis.fetch = origFetch;
  }
});
