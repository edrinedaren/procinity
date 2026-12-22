import test from "node:test";
import assert from "node:assert/strict";
import { buildDiscoverBusinessGalleryPhotos } from "../src/discoverBusinessGallery.js";

test("verified business gallery images become distinct photo posts, not generic listings", () => {
  const approved = new Set([
    "https://restaurant.example/menu.jpg",
    "https://restaurant.example/interior.jpg",
    "https://restaurant.example/food.jpg"
  ]);
  const item = {
    id: "restaurant-1",
    n: "Table House",
    c: "Restaurants",
    loc: "Kampala, Uganda",
    t: "Restaurant serving grilled dishes and fresh meals.",
    img: "https://restaurant.example/cover.jpg",
    imgs: [
      "https://restaurant.example/cover.jpg",
      "https://restaurant.example/menu.jpg",
      "https://restaurant.example/interior.jpg",
      "https://restaurant.example/food.jpg",
      "https://unverified.example/random.jpg"
    ]
  };
  const posts = buildDiscoverBusinessGalleryPhotos(item, {
    isApprovedImage: (url) => approved.has(url)
  });
  assert.equal(posts.length, 3);
  assert.ok(posts.every((post) => post.kind === "photo" && post.noCard === true));
  assert.ok(posts.every((post) => post.n === "Table House" && post.c === "Restaurants"));
  assert.ok(posts.every((post) => post.t.includes("Food and dining at Table House")));
  assert.equal(new Set(posts.map((post) => post.img)).size, 3);
});

test("business gallery photos are capped and duplicate primary images are skipped", () => {
  const item = {
    id: "boutique-1",
    n: "Kampala Style",
    c: "Boutiques",
    img: "https://shop.example/hero.jpg",
    imgs: [
      "https://shop.example/hero.jpg",
      ...Array.from({ length: 7 }, (_, i) => "https://shop.example/item-" + i + ".jpg")
    ]
  };
  const posts = buildDiscoverBusinessGalleryPhotos(item, { isApprovedImage: () => true });
  assert.equal(posts.length, 4);
  assert.ok(posts.every((post) => post.t.includes("Products and in-store selection at Kampala Style")));
  assert.ok(posts.every((post) => post.img !== item.img));
});

test("unverified or missing business gallery images are not emitted", () => {
  assert.deepEqual(buildDiscoverBusinessGalleryPhotos({
    id: "x", n: "Unknown", c: "Shops", imgs: ["https://unknown.example/item.jpg"]
  }, { isApprovedImage: () => false }), []);
  assert.deepEqual(buildDiscoverBusinessGalleryPhotos(null, { isApprovedImage: () => true }), []);
});
