import test from "node:test";
import assert from "node:assert/strict";
import { clearDiscoverCatalogueCache, loadDiscoverCatalogue } from "../src/discoverCatalogue.js";

function database(results, error) {
  return {
    prepare(sql) {
      assert.match(sql, /FROM discover_catalogue WHERE active=1/);
      return {
        async all() {
          if (error) throw error;
          return { results };
        },
      };
    },
  };
}

test("loads active catalogue rows and normalizes image metadata", async () => {
  clearDiscoverCatalogueCache();
  const rows = await loadDiscoverCatalogue({
    DB: database([{
      id: "cat_1",
      name: "Example Shop",
      category: "Shops",
      location: "Kampala",
      img: "https://example.com/cover.jpg",
      imgs_json: JSON.stringify([
        { url: "https://example.com/cover.jpg" },
        "https://example.com/inside.jpg",
      ]),
      lat: "0.31",
      lon: "32.58",
    }]),
  });

  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, "cat_1");
  assert.equal(rows[0].img, "https://example.com/cover.jpg");
  assert.deepEqual(rows[0].imgs, [
    "https://example.com/cover.jpg",
    "https://example.com/inside.jpg",
  ]);
  assert.equal(rows[0].lat, 0.31);
  assert.equal(rows[0].lon, 32.58);
  assert.equal(rows[0]._kind, "photo");
});

test("uses the first imgs_json URL when the primary image is empty", async () => {
  clearDiscoverCatalogueCache();
  const rows = await loadDiscoverCatalogue({
    DB: database([{
      id: "cat_2",
      name: "Fallback Image Shop",
      img: "",
      imgs_json: JSON.stringify(["https://example.com/fallback.jpg"]),
    }]),
  });

  assert.equal(rows.length, 1);
  assert.equal(rows[0].img, "https://example.com/fallback.jpg");
});

test("ignores malformed rows and malformed image JSON without throwing", async () => {
  clearDiscoverCatalogueCache();
  const rows = await loadDiscoverCatalogue({
    DB: database([
      { id: "", name: "Missing ID", img: "https://example.com/a.jpg" },
      { id: "cat_3", name: "Missing image", img: "", imgs_json: "not-json" },
      { id: "cat_4", name: "Valid row", img: "https://example.com/b.jpg", imgs_json: "not-json" },
    ]),
  });

  assert.deepEqual(rows.map((row) => row.id), ["cat_4"]);
  assert.deepEqual(rows[0].imgs, []);
});

test("returns an empty list when D1 is not bound", async () => {
  clearDiscoverCatalogueCache();
  assert.deepEqual(await loadDiscoverCatalogue({}), []);
  assert.deepEqual(await loadDiscoverCatalogue(null), []);
});

test("keeps the last successful catalogue when a later D1 query fails", async () => {
  clearDiscoverCatalogueCache();
  const initial = await loadDiscoverCatalogue({
    DB: database([{
      id: "cat_5",
      name: "Cached Shop",
      img: "https://example.com/cached.jpg",
      imgs_json: "[]",
    }]),
  });

  const realNow = Date.now;
  let cached;
  try {
    Date.now = () => realNow() + 6 * 60 * 1000;
    cached = await loadDiscoverCatalogue({
      DB: database([], new Error("temporary D1 failure")),
    });
  } finally {
    Date.now = realNow;
  }

  assert.equal(cached, initial);
  assert.equal(cached[0].name, "Cached Shop");
  clearDiscoverCatalogueCache();
});
