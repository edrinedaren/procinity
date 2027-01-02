import express from 'express';
import dns from 'node:dns';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { execFile as cpExecFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import worker from './src/index.js';
import { syncJobs, SYNC_INTERVAL_MS } from './src/jobsSync.js';
import { syncCourses, COURSE_SYNC_INTERVAL_MS } from './src/coursesSync.js';
import { syncStudies, STUDIES_SYNC_INTERVAL_MS } from './src/studiesSync.js';
import { syncSocialFeed, SOCIAL_SYNC_INTERVAL_MS } from './src/socialSync.js';
import { warmBookingsDirectory } from './src/bookingsProvider.js';
import { syncDiscoverSocialSources, ensureInstantDiscoverSocial } from './src/discoverSocialSources.js';
import { syncDiscoverOEmbedSources } from './src/discoverOEmbed.js';
import { syncWikimediaSources } from './src/discoverWikimediaSources.js';
import { verifyAndSyncDiscoverVideos, syncPersonalCreatorSocialVideos } from './src/discoverVideos.js';

try { dns.setDefaultResultOrder('ipv4first'); } catch {}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const HOST = '0.0.0.0';

// Load local .env if present
const envFilePath = path.join(__dirname, '.env');
if (fs.existsSync(envFilePath)) {
  try {
    const envContent = fs.readFileSync(envFilePath, 'utf-8');
    for (const line of envContent.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx > 0) {
        const k = trimmed.slice(0, eqIdx).trim();
        const v = trimmed.slice(eqIdx + 1).trim().replace(/^['"](.*)['"]$/, '$1');
        if (process.env[k] === undefined) process.env[k] = v;
      }
    }
  } catch (e) {
    console.warn('[AI Studio] Could not read .env file:', e.message);
  }
}

// Ensure data directory exists
const dbDir = path.join(__dirname, '.data');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Initialize SQLite database
let db = null;
try {
  const dbPath = path.join(dbDir, 'procinity.db');
  db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
} catch (err) {
  console.warn('[AI Studio] File-based SQLite failed, falling back to in-memory SQLite:', err.message);
  try {
    db = new DatabaseSync(':memory:');
  } catch (err2) {
    console.warn('[AI Studio] SQLite unavailable, fallback mock will be used:', err2.message);
  }
}

// Execute schema.sql to initialize tables
if (db) {
  const schemaPath = path.join(__dirname, 'schema.sql');
  if (fs.existsSync(schemaPath)) {
    try {
      const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
      db.exec(schemaSql);
    } catch (err) {
      console.warn('[AI Studio] schema.sql warning:', err.message);
    }
  }

  // Execute any migrations
  const migrationsDir = path.join(__dirname, 'migrations');
  if (fs.existsSync(migrationsDir)) {
    for (const f of fs.readdirSync(migrationsDir).sort()) {
      if (f.endsWith('.sql')) {
        try {
          db.exec(fs.readFileSync(path.join(migrationsDir, f), 'utf-8'));
        } catch (err) {
          if (!err.message.includes('duplicate column') && !err.message.includes('already exists')) {
            console.warn(`[AI Studio] Migration ${f} warning:`, err.message);
          }
        }
      }
    }
  }
}

// Cloudflare D1 adapter for Node DatabaseSync
function createD1(sqlite) {
  if (!sqlite) {
    return {
      prepare() {
        return {
          bind() { return this; },
          async first() { return null; },
          async all() { return { results: [], success: true, meta: {} }; },
          async run() { return { success: true, meta: { changes: 0, last_row_id: 0 } }; },
        };
      },
      async batch() { return []; },
      async exec() {},
    };
  }
  return {
    prepare(sql) {
      let boundArgs = [];
      return {
        bind(...args) {
          boundArgs = args.map((arg) => (arg === undefined ? null : arg));
          return this;
        },
        async first(col) {
          const stmt = sqlite.prepare(sql);
          const row = stmt.get(...boundArgs);
          if (!row) return null;
          return col ? row[col] : row;
        },
        async all() {
          const stmt = sqlite.prepare(sql);
          const results = stmt.all(...boundArgs);
          return { results: results || [], success: true, meta: {} };
        },
        async run() {
          const stmt = sqlite.prepare(sql);
          const meta = stmt.run(...boundArgs);
          return {
            success: true,
            meta: {
              changes: meta.changes,
              last_row_id: Number(meta.lastInsertRowid || 0),
            },
          };
        },
      };
    },
    async batch(statements) {
      const results = [];
      for (const stmt of statements) {
        results.push(await stmt.run());
      }
      return results;
    },
    async exec(sql) {
      sqlite.exec(sql);
    },
  };
}

// Local filesystem image store for when Backblaze B2 credentials are not set
const imagesDir = path.join(dbDir, 'images');
if (!fs.existsSync(imagesDir)) {
  fs.mkdirSync(imagesDir, { recursive: true });
}

const fileImageStore = {
  get(key) {
    try {
      const sanitized = key.replace(/[^a-zA-Z0-9_\-\.]/g, '_');
      const filePath = path.join(imagesDir, sanitized);
      const metaPath = filePath + '.meta.json';
      if (fs.existsSync(filePath)) {
        const bytes = fs.readFileSync(filePath);
        let contentType = 'image/jpeg';
        if (fs.existsSync(metaPath)) {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
          if (meta.contentType) contentType = meta.contentType;
        } else if (key.endsWith('.png')) {
          contentType = 'image/png';
        } else if (key.endsWith('.webp')) {
          contentType = 'image/webp';
        } else if (key.endsWith('.gif')) {
          contentType = 'image/gif';
        } else if (key.endsWith('.mp4')) {
          contentType = 'video/mp4';
        } else if (key.endsWith('.webm')) {
          contentType = 'video/webm';
        }
        return { bytes, contentType };
      }
    } catch (e) {
      console.warn('[AI Studio] Local image get error:', e.message);
    }
    return null;
  },
  set(key, { bytes, contentType }) {
    try {
      const sanitized = key.replace(/[^a-zA-Z0-9_\-\.]/g, '_');
      const filePath = path.join(imagesDir, sanitized);
      const metaPath = filePath + '.meta.json';
      fs.writeFileSync(filePath, Buffer.from(bytes));
      fs.writeFileSync(metaPath, JSON.stringify({ contentType }));
    } catch (e) {
      console.warn('[AI Studio] Local image set error:', e.message);
    }
  },
  delete(key) {
    try {
      const sanitized = key.replace(/[^a-zA-Z0-9_\-\.]/g, '_');
      const filePath = path.join(imagesDir, sanitized);
      const metaPath = filePath + '.meta.json';
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
    } catch (e) {
      console.warn('[AI Studio] Local image delete error:', e.message);
    }
  },
};

// Load Firebase & OAuth applet config if present
let firebaseCfg = null;
const firebaseCfgPath = path.join(__dirname, 'firebase-applet-config.json');
if (fs.existsSync(firebaseCfgPath)) {
  try {
    const rawFirebaseCfg = JSON.parse(fs.readFileSync(firebaseCfgPath, 'utf-8'));
    if (rawFirebaseCfg && (process.env.FIREBASE_API_KEY || rawFirebaseCfg.apiKey) && rawFirebaseCfg.projectId) {
      firebaseCfg = {
        apiKey: String(process.env.FIREBASE_API_KEY || rawFirebaseCfg.apiKey),
        authDomain: String(rawFirebaseCfg.authDomain || `${rawFirebaseCfg.projectId}.firebaseapp.com`),
        projectId: String(rawFirebaseCfg.projectId),
        appId: String(rawFirebaseCfg.appId || ''),
        storageBucket: String(rawFirebaseCfg.storageBucket || ''),
        messagingSenderId: String(rawFirebaseCfg.messagingSenderId || ''),
        oAuthClientId: String(rawFirebaseCfg.oAuthClientId || ''),
      };
    }
  } catch (e) {
    console.warn('[AI Studio] Could not read firebase-applet-config.json:', e.message);
  }
}
if (firebaseCfg && process.env.FIREBASE_API_KEY) {
  firebaseCfg.apiKey = String(process.env.FIREBASE_API_KEY);
}

const env = {
  DB: createD1(db),
  IMAGE_STORE: fileImageStore,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || (firebaseCfg && firebaseCfg.oAuthClientId) || '',
  FIREBASE_API_KEY: process.env.FIREBASE_API_KEY || (firebaseCfg && firebaseCfg.apiKey) || '',
  FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID || (firebaseCfg && firebaseCfg.projectId) || '',
  FIREBASE_CONFIG: firebaseCfg,
  RESEND_API_KEY: process.env.RESEND_API_KEY || '',
  MAIL_FROM: process.env.MAIL_FROM || '',
  B2_APPLICATION_KEY_ID: process.env.B2_APPLICATION_KEY_ID || process.env.B2_KEY_ID || '',
  B2_APPLICATION_KEY: process.env.B2_APPLICATION_KEY || '',
  B2_BUCKET_NAME: process.env.B2_BUCKET_NAME || 'procinity-images-2026',
  B2_ENDPOINT: process.env.B2_ENDPOINT || 'https://s3.eu-central-003.backblazeb2.com',
  B2_REGION: process.env.B2_REGION || 'eu-central-003',
  RELIEFWEB_APPNAME: process.env.RELIEFWEB_APPNAME || '',
  ADZUNA_APP_ID: process.env.ADZUNA_APP_ID || '',
  ADZUNA_APP_KEY: process.env.ADZUNA_APP_KEY || '',
  STAYAPI_KEY: process.env.STAYAPI_KEY || '',
  AMADEUS_CLIENT_ID: process.env.AMADEUS_CLIENT_ID || '',
  AMADEUS_CLIENT_SECRET: process.env.AMADEUS_CLIENT_SECRET || '',
  AMADEUS_BASE_URL: process.env.AMADEUS_BASE_URL || 'https://test.api.amadeus.com',
  LINKEDIN_ACCESS_TOKEN: process.env.LINKEDIN_ACCESS_TOKEN || '',
  UPWORK_ACCESS_TOKEN: process.env.UPWORK_ACCESS_TOKEN || '',
  FIVERR_API_KEY: process.env.FIVERR_API_KEY || '',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  ADMIN_BOOTSTRAP_EMAIL: process.env.ADMIN_BOOTSTRAP_EMAIL || '',
  SHOPPING_MESSAGE_PHONE: process.env.SHOPPING_MESSAGE_PHONE || '',
  WALLET_LIVE_CUSTODY_ENABLED: process.env.WALLET_LIVE_CUSTODY_ENABLED || 'false',
  WALLET_PROVIDER: process.env.WALLET_PROVIDER || '',
  WALLET_PROVIDER_PUBLIC_KEY: process.env.WALLET_PROVIDER_PUBLIC_KEY || '',
  WALLET_PROVIDER_SECRET_KEY: process.env.WALLET_PROVIDER_SECRET_KEY || '',
  WALLET_WEBHOOK_SECRET: process.env.WALLET_WEBHOOK_SECRET || '',
  WALLET_PROVIDER_COLLECTION_URL: process.env.WALLET_PROVIDER_COLLECTION_URL || '',
  WALLET_PROVIDER_PAYOUT_URL: process.env.WALLET_PROVIDER_PAYOUT_URL || '',
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || '',
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || '',
  FOUNDING_CHECKOUT_PROVIDER: process.env.FOUNDING_CHECKOUT_PROVIDER || '',
  FOUNDING_PSP_SECRET_KEY: process.env.FOUNDING_PSP_SECRET_KEY || '',
  FOUNDING_WEBHOOK_SECRET: process.env.FOUNDING_WEBHOOK_SECRET || '',
  FOUNDING_CHECKOUT_URL: process.env.FOUNDING_CHECKOUT_URL || '',
  FOUNDING_VERIFY_URL: process.env.FOUNDING_VERIFY_URL || '',
  async VIDEO_FRAME_EXTRACTOR({ bytes, mimeType }) {
    const execFile = (cmd, args, timeoutMs = 10000) =>
      new Promise((resolve, reject) => {
        cpExecFile(cmd, args, { timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
          if (err) return reject(Object.assign(err, { stderr: String(stderr || '') }));
          resolve({ stdout, stderr });
        });
      });
    const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'procinity-vid-'));
    const ext = String(mimeType || '').toLowerCase().includes('webm') ? 'webm' : 'mp4';
    const inPath = path.join(tmpDir, `input.${ext}`);
    try {
      await fs.promises.writeFile(inPath, bytes);
      let probeJson = null;
      try {
        const { stdout } = await execFile('ffprobe', [
          '-v', 'error',
          '-show_entries', 'format=duration,format_name:stream=codec_type,codec_name,width,height',
          '-of', 'json',
          inPath,
        ], 8000);
        probeJson = JSON.parse(String(stdout || '{}'));
      } catch {
        return {
          valid: false,
          disguised: true,
          failClosed: true,
          reason: 'Uploaded file failed video container inspection and cannot be published.',
        };
      }
      const streams = Array.isArray(probeJson && probeJson.streams) ? probeJson.streams : [];
      const videoStream = streams.find((s) => s && s.codec_type === 'video');
      if (!videoStream) {
        return { valid: false, failClosed: true, reason: 'No valid video stream found in uploaded file.' };
      }
      const durRaw = Number((probeJson && probeJson.format && probeJson.format.duration) || 0);
      const durationSec = Number.isFinite(durRaw) && durRaw > 0 ? durRaw : 1;
      if (durationSec > 65) {
        return { valid: false, failClosed: false, reason: 'Videos must be 60 seconds or shorter.' };
      }
      const sampleRatios = durationSec >= 3 ? [0.08, 0.35, 0.65, 0.9] : [0.1, 0.5];
      const frames = [];
      for (let i = 0; i < sampleRatios.length; i++) {
        const ts = Math.max(0, Math.min(Math.max(0, durationSec - 0.1), durationSec * sampleRatios[i]));
        const outPath = path.join(tmpDir, `frame_${i}.jpg`);
        try {
          await execFile('ffmpeg', [
            '-y', '-ss', ts.toFixed(2), '-i', inPath,
            '-frames:v', '1', '-q:v', '4', '-vf', "scale='min(640,iw)':-2", outPath,
          ], 8000);
          const fBytes = await fs.promises.readFile(outPath);
          if (fBytes && fBytes.byteLength > 32) {
            frames.push({ mimeType: 'image/jpeg', bytes: new Uint8Array(fBytes) });
          }
        } catch {}
      }
      if (!frames.length) {
        const outPath = path.join(tmpDir, 'frame_fallback.jpg');
        try {
          await execFile('ffmpeg', [
            '-y', '-i', inPath, '-frames:v', '1', '-q:v', '4', '-vf', "scale='min(640,iw)':-2", outPath,
          ], 8000);
          const fBytes = await fs.promises.readFile(outPath);
          if (fBytes && fBytes.byteLength > 32) {
            frames.push({ mimeType: 'image/jpeg', bytes: new Uint8Array(fBytes) });
          }
        } catch {}
      }
      if (!frames.length) {
        return { valid: false, failClosed: true, reason: 'Could not sample video frames for safety verification; upload blocked.' };
      }
      return {
        valid: true,
        durationSec,
        width: Number(videoStream.width || 0),
        height: Number(videoStream.height || 0),
        codec: String(videoStream.codec_name || ''),
        frames,
      };
    } finally {
      await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  },
};

const app = express();
app.set('trust proxy', true);

// Parse raw body for /api routes to feed into Web Request (supports up to 50 MB video uploads)
app.use('/api', express.raw({ type: '*/*', limit: '55mb' }));

// Forward /api requests to Cloudflare Worker backend
app.use('/api', async (req, res, next) => {
  try {
    const rawOrigin = req.headers['origin'];
    const validOrigin = typeof rawOrigin === 'string' && rawOrigin !== 'null' && /^https?:\/\//i.test(rawOrigin) ? rawOrigin : '';
    const forwardedHost = typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : '';
    const hostHeader = forwardedHost || req.headers['host'] || `localhost:${PORT}`;
    const rawProto = typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : (req.protocol || 'http');
    const protoHeader = rawProto === 'https' || rawProto === 'http' ? rawProto : 'http';
    let validOriginUrl = null;
    try {
      if (validOrigin) validOriginUrl = new URL(validOrigin);
    } catch {}
    const rawReferer = typeof req.headers['referer'] === 'string' ? req.headers['referer'] : '';
    let validRefererUrl = null;
    try {
      if (rawReferer) validRefererUrl = new URL(rawReferer);
    } catch {}

    const originMatchesHost = !!(validOriginUrl && validOriginUrl.host.toLowerCase() === hostHeader.toLowerCase());
    const refererMatchesHost = !!(validRefererUrl && validRefererUrl.host.toLowerCase() === hostHeader.toLowerCase());
    const isForwardedHttps = !!(forwardedHost && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(hostHeader));

    const effectiveProto = originMatchesHost
      ? validOriginUrl.protocol.slice(0, -1)
      : (refererMatchesHost
        ? validRefererUrl.protocol.slice(0, -1)
        : (isForwardedHttps ? 'https' : protoHeader));

    const isLocalHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(hostHeader);
    const baseUrl = (!forwardedHost && isLocalHost && validOrigin)
      ? validOrigin
      : `${effectiveProto}://${hostHeader}`;
    const fullUrl = new URL(req.originalUrl, baseUrl).href;

    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (value == null) continue;
      if (Array.isArray(value)) {
        for (const v of value) headers.append(key, v);
      } else {
        headers.set(key, value);
      }
    }
    if (!headers.has('cf-connecting-ip')) {
      const forwardedFor = typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '';
      headers.set('cf-connecting-ip', forwardedFor || req.ip || '127.0.0.1');
    }

    const init = {
      method: req.method,
      headers,
    };

    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body && Buffer.isBuffer(req.body) && req.body.length > 0) {
      init.body = req.body;
      init.duplex = 'half';
    }

    const webRequest = new Request(fullUrl, init);
    const ctx = {
      waitUntil(promise) {
        Promise.resolve(promise).catch((err) => {
          console.warn('[WaitUntil Warning]', err && err.message ? err.message : err);
        });
      },
      passThroughOnException() {},
    };
    const webResponse = await worker.fetch(webRequest, env, ctx);

    res.status(webResponse.status);

    // Forward headers
    let setCookies = [];
    if (typeof webResponse.headers.getSetCookie === 'function') {
      setCookies = webResponse.headers.getSetCookie() || [];
    } else if (webResponse.headers.has('set-cookie')) {
      const single = webResponse.headers.get('set-cookie');
      if (single) setCookies = [single];
    }

    if (setCookies.length > 0) {
      if (effectiveProto === 'https' || isForwardedHttps) {
        setCookies = setCookies.map((cookieStr) => {
          let s = cookieStr;
          if (!/;\s*Secure\b/i.test(s)) {
            s += '; Secure';
          }
          if (/;\s*SameSite=[^;]+/i.test(s)) {
            s = s.replace(/;\s*SameSite=[^;]+/i, '; SameSite=None');
          } else {
            s += '; SameSite=None';
          }
          if (!/;\s*Partitioned\b/i.test(s)) {
            s += '; Partitioned';
          }
          return s;
        });
      }
      res.setHeader('set-cookie', setCookies);
    }

    for (const [key, value] of webResponse.headers.entries()) {
      if (key.toLowerCase() !== 'set-cookie') {
        res.setHeader(key, value);
      }
    }

    const arrayBuffer = await webResponse.arrayBuffer();
    res.end(Buffer.from(arrayBuffer));
  } catch (err) {
    next(err);
  }
});

// Serve static assets from public/ directory
const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir, {
  etag: false,
  lastModified: false,
  maxAge: 0,
  setHeaders(res, filePath) {
    if (!/[\\/](images|icons|assets)[\\/]/.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }
  },
}));

// SPA fallback: any unhandled GET request serves public/index.html
app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    return res.sendFile(path.join(publicDir, 'index.html'));
  }
  next();
});

// Error handling middleware
app.use((err, req, res, _next) => {
  console.error('[Server Error]', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
  // Warm up and periodically refresh real external job listings
  setTimeout(() => {
    syncJobs(env, { force: false, verify: true }).catch((err) => {
      console.warn('[Jobs Sync] Initial warm-up warning:', err?.message || err);
    });
  }, 1500).unref();
  setInterval(() => {
    syncJobs(env, { force: true, verify: true }).catch((err) => {
      console.warn('[Jobs Sync] Scheduled refresh warning:', err?.message || err);
    });
  }, SYNC_INTERVAL_MS).unref();

  // Warm up and periodically refresh real external free courses
  setTimeout(() => {
    syncCourses(env, { force: false }).catch((err) => {
      console.warn('[Courses Sync] Initial warm-up warning:', err?.message || err);
    });
  }, 2000).unref();
  setInterval(() => {
    syncCourses(env, { force: true }).catch((err) => {
      console.warn('[Courses Sync] Scheduled refresh warning:', err?.message || err);
    });
  }, COURSE_SYNC_INTERVAL_MS).unref();

  // Warm up and periodically refresh real open-access research studies
  setTimeout(() => {
    syncStudies(env, { force: false }).catch((err) => {
      console.warn('[Studies Sync] Initial warm-up warning:', err?.message || err);
    });
  }, 2500).unref();
  setInterval(() => {
    syncStudies(env, { force: true }).catch((err) => {
      console.warn('[Studies Sync] Scheduled refresh warning:', err?.message || err);
    });
  }, STUDIES_SYNC_INTERVAL_MS).unref();

  // Warm up and periodically refresh expanded Bookings directory pools
  setTimeout(() => {
    warmBookingsDirectory(env, { force: false }).catch((err) => {
      console.warn('[Bookings Directory] Initial warm-up warning:', err?.message || err);
    });
  }, 1000).unref();
  setInterval(() => {
    warmBookingsDirectory(env, { force: true }).catch((err) => {
      console.warn('[Bookings Directory] Scheduled refresh warning:', err?.message || err);
    });
  }, 6 * 60 * 60 * 1000).unref();

  // Warm up and periodically refresh external Social feed (Bluesky + RSS/Atom) & ensure placeholder backup
  setTimeout(() => {
    syncSocialFeed(env, { force: false, fullSync: true, includeProfiles: true, includeCommunities: true }).catch((err) => {
      console.warn('[Social Sync] Initial warm-up warning:', err?.message || err);
    });
  }, 3000).unref();
  setInterval(() => {
    syncSocialFeed(env, { force: true, fullSync: true, includeProfiles: true, includeCommunities: true }).catch((err) => {
      console.warn('[Social Sync] Scheduled refresh warning:', err?.message || err);
    });
  }, SOCIAL_SYNC_INTERVAL_MS).unref();

  // Warm up and periodically run the same Discover sync jobs as Cloudflare Workers scheduled()
  const runDiscoverSyncs = (opts = {}) => Promise.allSettled([
    syncDiscoverSocialSources(env, { maxSources: opts.initial ? 13 : 6 }).catch((err) => {
      console.warn('[Discover Social Sync] warning:', err?.message || err);
    }),
    syncDiscoverOEmbedSources(env, { maxSources: 8 }).catch((err) => {
      console.warn('[Discover oEmbed Sync] warning:', err?.message || err);
    }),
    syncWikimediaSources(env, { maxSources: opts.initial ? 33 : 12 }).catch((err) => {
      console.warn('[Discover Wikimedia Sync] warning:', err?.message || err);
    }),
    verifyAndSyncDiscoverVideos(env).catch((err) => {
      console.warn('[Discover Videos Sync] warning:', err?.message || err);
    }),
    syncPersonalCreatorSocialVideos(env, { force: false, includeDiscovery: true, maxItems: 6 }).catch((err) => {
      console.warn('[Discover Creator Videos Sync] warning:', err?.message || err);
    }),
  ]);
  setTimeout(() => {
    ensureInstantDiscoverSocial(env).catch(() => {});
    runDiscoverSyncs({ initial: true }).catch((err) => {
      console.warn('[Discover Sync] Initial warm-up warning:', err?.message || err);
    });
  }, 3500).unref();
  setInterval(() => {
    runDiscoverSyncs({ initial: false }).catch((err) => {
      console.warn('[Discover Sync] Scheduled refresh warning:', err?.message || err);
    });
  }, 30 * 60 * 1000).unref();
});

process.on('unhandledRejection', (err) => {
  console.warn('[Unhandled Rejection]', err && err.message ? err.message : err);
});
