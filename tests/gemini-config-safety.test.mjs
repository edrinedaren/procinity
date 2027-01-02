import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { classifyWithGemini, hasAiClassifierConfigured } from "../src/contentModeration.js";

const ROOT = path.resolve(import.meta.dirname, "..");

test("server-side Gemini API integration and metadata preserve AI Studio & Cloudflare configuration", () => {
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, "metadata.json"), "utf8"));
  assert.ok(Array.isArray(meta.capabilities) && meta.capabilities.includes("MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API"));

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.ok(pkg.dependencies && pkg.dependencies["@google/genai"], "Expected @google/genai dependency");

  const wranglerToml = fs.readFileSync(path.join(ROOT, "wrangler.toml"), "utf8");
  assert.ok(wranglerToml.includes('name = "procinity"'));
  assert.ok(wranglerToml.includes('database_name = "procinity"'));
  assert.ok(wranglerToml.includes('database_id = "17c6024d-df21-48d4-9be9-afbbbbe2d770"'));
  assert.ok(wranglerToml.includes('run_worker_first = ["/api/*"]'));

  const envExample = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
  assert.ok(envExample.includes("GEMINI_API_KEY="));

  const modSrc = fs.readFileSync(path.join(ROOT, "src/contentModeration.js"), "utf8");
  assert.ok(modSrc.includes('import { GoogleGenAI } from "@google/genai"'));
  assert.ok(modSrc.includes('"User-Agent": "aistudio-build"') || modSrc.includes("'User-Agent': 'aistudio-build'"));
  assert.ok(modSrc.includes("ai.interactions.create("));
  assert.ok(!modSrc.includes("gemini-3.8-flash") && !modSrc.includes("gemini-3.7-flash") && !modSrc.includes("gemini-3.6-flash"));
  assert.ok(!modSrc.includes("response_format:[{type:"));
  assert.ok(!modSrc.includes("?key="), "Must pass x-goog-api-key header rather than query string key");
});

test("no frontend file in public/ imports @google/genai or exposes Gemini keys", () => {
  const pubDir = path.join(ROOT, "public");
  for (const name of fs.readdirSync(pubDir)) {
    const full = path.join(pubDir, name);
    if (!fs.statSync(full).isFile() || !/\.(html|js|mjs|ts|json|webmanifest)$/i.test(name)) continue;
    const text = fs.readFileSync(full, "utf8");
    assert.ok(!text.includes("@google/genai"), `${name} must not import @google/genai`);
    assert.ok(!text.includes("generativelanguage.googleapis.com"), `${name} must not call Gemini endpoints directly`);
    assert.ok(!text.includes("window.aistudio"), `${name} must not contain legacy window.aistudio calls`);
    assert.ok(!text.includes("AIzaSy"), `${name} must not contain embedded API keys`);
  }
});

test("classifyWithGemini fails closed cleanly when GEMINI_API_KEY is absent", async () => {
  assert.equal(hasAiClassifierConfigured({ GEMINI_API_KEY: "" }), false);
  const res = await classifyWithGemini({ text: "hello", env: { GEMINI_API_KEY: "" } });
  assert.equal(res.ok, false);
  assert.equal(res.failClosed, true);
  assert.equal(res.available, false);
});
