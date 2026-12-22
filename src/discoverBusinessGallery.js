// Build additional photo posts from a verified business's own image gallery.
// The caller supplies the same official-host validator used for business covers.
export function buildDiscoverBusinessGalleryPhotos(item, { isApprovedImage } = {}) {
  if (!item || !item.id || !item.n || typeof isApprovedImage !== "function") return [];
  const primary = String(item.img || "").trim().toLowerCase();
  const seen = new Set(primary ? [primary] : []);
  const images = Array.isArray(item.imgs) ? item.imgs : [];
  const category = String(item.c || "");
  const description = String(item.t || "").trim();
  const subject = /restaurant|bakery|butcher|food/i.test(category)
    ? "Food and dining"
    : /boutique|shop|supermarket|technology/i.test(category)
      ? "Products and in-store selection"
      : "Business showcase";
  const out = [];
  for (const raw of images) {
    const img = typeof raw === "string" ? raw.trim() : "";
    const key = img.toLowerCase();
    if (!img || seen.has(key) || !isApprovedImage(img)) continue;
    seen.add(key);
    out.push({
      id: "disc_gallery_" + String(item.id).replace(/[^a-z0-9_-]/gi, "_") + "_" + out.length,
      kind: "photo",
      n: String(item.n).trim(),
      c: category,
      e: item.e || "🏪",
      loc: String(item.loc || ""),
      hours: "",
      t: subject + " at " + String(item.n).trim() + (description ? ". " + description : "."),
      logo: "",
      cardImg: "",
      img,
      imgs: [img],
      noCard: true,
      real: true,
      createdAt: Number(item.createdAt) || 0,
      contact: item.contact || {},
    });
    if (out.length >= 4) break;
  }
  return out;
}
