// Frontend integration sanity for the Discover oEmbed viewer: the inline
// scripts parse (npm run lint does NOT check public/index.html — the original
// production outage was a string-concatenation bug invisible to lint), the
// socEmbed concatenation is a real JS operator, and the embed watchdog
// covers every render outcome.
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

// 1. The production bug class: socEmbed inside a string literal.
assert.ok(!/">\s*\+\s*socEmbed/.test(html), 'socEmbed must never sit inside a string literal');
assert.strictEqual(
  (html.match(/\+\(pi\.length>1\?'':socEmbed\)\+'<\/div>/g) || []).length,
  1,
  'postCard concatenates socEmbed as a JS operator exactly once'
);
assert.ok(html.includes("var socEmbed=window._discOEmbedBadge?window._discOEmbedBadge(b):'';"), 'socEmbed variable defined in postCard');

// 2. Every inline <script> block must parse.
const tmp = mkdtempSync(join(tmpdir(), 'procinity-fe-'));
let count = 0;
const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
let m;
while ((m = re.exec(html))) {
  const f = join(tmp, 'inline_' + (++count) + '.js');
  writeFileSync(f, m[1]);
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, 'inline script #' + count + ' fails node --check: ' + r.stderr);
}
assert.ok(count >= 5, 'expected several inline scripts, found ' + count);

// 3. Watchdog: every render outcome covered; the old dead-code condition gone.
assert.ok(!html.includes('f === null'), 'dead-code iframe detection removed');
assert.ok(html.includes('var nothing = !bq && !f'), 'nothing-rendered branch present');
assert.ok(html.includes('var stalled = !bq && !!f'), 'stalled-iframe branch present');
assert.ok(html.includes('var igGone = !!bq && !f'), 'Instagram-unavailable branch present');
assert.ok(html.includes('post_unavailable'), 'unavailable posts reported to the availability endpoint');
// Instagram embed.js completing must NOT stop the watchdog: process()
// proves nothing about playability.
assert.ok(!/Embeds\.process\(\); \} catch \(e\) \{\} if \(watchdog\)/.test(html), 'watchdog no longer cleared on process() alone');
// The fallback screen must own the viewer (no watchdog re-fire loop).
assert.ok(/function fallback\(c, msg\) \{\s*\n\s*if \(watchdog\) \{ clearTimeout\(watchdog\)/.test(html), 'fallback clears the watchdog');

console.log('discover-oembed-frontend: all assertions passed (' + count + ' inline scripts checked)');
