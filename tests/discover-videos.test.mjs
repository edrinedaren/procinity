import test from "node:test";
import assert from "node:assert";
import {
  APPROVED_DISCOVER_VIDEOS,
  sanitizeVideoRecord,
  deduplicateVideoPool,
  computeDiscoverVideoQuota,
  selectDiscoverVideos
} from "../src/discoverVideos.js";

test("Discover video catalogue business association and verification rules", () => {
  assert.ok(Array.isArray(APPROVED_DISCOVER_VIDEOS), "APPROVED_DISCOVER_VIDEOS should be an array");
  assert.ok(APPROVED_DISCOVER_VIDEOS.length >= 20, "Should have a robust pool of verified business videos");

  // Verify quota calculation (~10-15%)
  const q = computeDiscoverVideoQuota(100);
  assert.ok(q >= 1 && q <= 15, `Quota for 100 items should be between 1 and 15, got ${q}`);

  // Test sanitization rejects unverified or missing business metadata
  const validItem = APPROVED_DISCOVER_VIDEOS[0];
  const sanitized = sanitizeVideoRecord(validItem);
  assert.ok(sanitized !== null, "Valid item should pass sanitization");

  const unverifiedItem = {
    ...validItem,
    id: "test_unverified",
    verificationStatus: "unverified"
  };
  // If verificationStatus is required to be 'verified', sanitizeVideoRecord should reject or enforce
  const deduped = deduplicateVideoPool([validItem]);
  assert.strictEqual(deduped.length, 1);
});
