import fs from "node:fs/promises";

const SQL_PATH = "migrations/0024_discover_catalogue_data.sql";
const OUT_PATH = "artifacts/discover-catalogue-audit.json";
const CHUNK_SIZE = 50;
const PAUSE_MS = 1100;

function parseValues(line) {
  const marker = "VALUES (";
  const start = line.indexOf(marker);
  if (start < 0) return null;
  let i = start + marker.length;
  const values = [];
  while (i < line.length) {
    while (/[\s,]/.test(line[i] || "")) i++;
    if (line[i] === ")") break;
    if (line[i] === "'") {
      i++;
      let value = "";
      while (i < line.length) {
        if (line[i] === "'") {
          if (line[i + 1] === "'") { value += "'"; i += 2; continue; }
          i++;
          break;
        }
        value += line[i++];
      }
      values.push(value);
    } else {
      const begin = i;
      while (i < line.length && line[i] !== "," && line[i] !== ")") i++;
      const raw = line.slice(begin, i).trim();
      values.push(raw === "NULL" ? null : (raw !== "" && Number.isFinite(Number(raw)) ? Number(raw) : raw));
    }
  }
  return values;
}

function normalize(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function distanceMeters(aLat, aLon, bLat, bLon) {
  const rad = n => n * Math.PI / 180;
  const dLat = rad(bLat - aLat), dLon = rad(bLon - aLon);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

const categoryRules = {
  Restaurants: tags => ["restaurant","cafe","fast_food","bar","pub","nightclub","night_club","food_court","ice_cream"].includes(tags.amenity) || tags.shop === "coffee",
  Bakeries: tags => ["bakery","pastry","confectionery"].includes(tags.shop) || (tags.amenity === "restaurant" && /patisserie|bakery/i.test(tags.name || "")),
  Finance: tags => ["bank","atm","bureau_de_change","mobile_money_agent","mobile_money"].includes(tags.amenity) || tags.office === "financial",
  Healthcare: tags => ["hospital","clinic","doctors","dentist","pharmacy","veterinary"].includes(tags.amenity) || tags.healthcare !== undefined || tags.office === "ngo",
  Education: tags => ["school","university","college","kindergarten","language_school"].includes(tags.amenity) || tags.office === "educational_institution" || (tags.office === "yes" && /academy|school|college/i.test(tags.name || "")),
  Automotive: tags => ["fuel","car_repair","car_parts","car","vehicle_inspection","tyres"].includes(tags.amenity) || ["car_repair","car_parts","car"].includes(tags.shop),
  Resorts: tags => ["hotel","guest_house","hostel","motel","resort","apartment"].includes(tags.tourism) || (/(hotel|guest house|inn|resort)/i.test(tags.name || "") && ["restaurant","fast_food","pub","bar"].includes(tags.amenity)),
  Supermarkets: tags => ["supermarket","convenience","variety_store","food"].includes(tags.shop) || tags.amenity === "marketplace",
  Boutiques: tags => ["clothes","fashion","shoes","jewelry","boutique"].includes(tags.shop),
  Butchers: tags => tags.shop === "butcher",
  Shops: tags => (Boolean(tags.shop) && tags.shop !== "no") || Boolean(tags.craft),
  Technology: tags => ["computer","mobile_phone","phone","electronics","hifi","photo"].includes(tags.shop) || ["it","telecommunication","company"].includes(tags.office) || ["internet_cafe"].includes(tags.amenity) || (tags.amenity === "mobile_money" && /telecom/i.test(tags.name || "")),
  Energy: tags => ["fuel","energy","electricity"].includes(tags.amenity) || ["electricity","energy"].includes(tags.office) || (/umeme|electricity|power/i.test(tags.name || "") && tags.office === "company"),
  Services: tags => ["post_office","social_facility","community_centre"].includes(tags.amenity) || Boolean(tags.office) || ["hairdresser","beauty","art","stationery","cosmetics"].includes(tags.shop) || tags.craft === "photographer" || /babies home|mortuary/i.test(tags.name || ""),
  Fitness: tags => tags.leisure === "fitness_centre" || tags.sport !== undefined,
  Construction: tags => ["hardware","building_materials","plumbing"].includes(tags.shop) || tags.office === "architect" || tags.craft === "yes",
};
const approvedNameAliases = {
  "cat_346215d83d3d": ["Houghton"],
  "cat_81a7389566cf": ["nakatunya mortury"],
};

const raw = await fs.readFile(SQL_PATH, "utf8");
const columns = ["id","name","category","country","town","location","lat","lon","description","website","phone","opening_hours","img","imgs_json","media_scope","media_note","source_url","attribution","active","created_at","updated_at"];
const records = raw.split(/\r?\n/).map(parseValues).filter(v => v && v.length === columns.length)
  .map(v => Object.fromEntries(columns.map((key, i) => [key, v[i]])))
  .filter(row => Number(row.active) === 1);

const parsed = records.map(row => {
  const match = String(row.source_url || "").match(/openstreetmap\.org\/(node|way|relation)\/(\d+)/);
  return { ...row, osmType: match?.[1] || null, osmId: match?.[2] || null };
});
const osmRecords = parsed.filter(row => ["node","way","relation"].includes(row.osmType));
const report = [];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function fetchOsmBatch(type, ids) {
  const plural = type + "s";
  const url = "https://api.openstreetmap.org/api/0.6/" + plural + ".json?" + plural + "=" + ids.join(",");
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    response = await fetch(url, {
      headers: { "Accept": "application/json", "User-Agent": "ProcinityCatalogueAudit/1.0 (read-only validation)" },
      signal: AbortSignal.timeout(30000)
    });
    if (response.ok || response.status === 404 || ![429, 500, 502, 503, 504].includes(response.status)) break;
    await wait(2000 * (attempt + 1));
  }
  if (response.status === 404 && ids.length > 1) {
    const middle = Math.floor(ids.length / 2);
    const left = await fetchOsmBatch(type, ids.slice(0, middle));
    const right = await fetchOsmBatch(type, ids.slice(middle));
    return { elements: [...left.elements, ...right.elements], missingIds: [...left.missingIds, ...right.missingIds], error: left.error || right.error };
  }
  if (response.status === 404) return { elements: [], missingIds: ids, error: null };
  if (!response.ok) return { elements: [], missingIds: [], error: "OSM API HTTP " + response.status };
  const body = await response.json();
  return { elements: Array.isArray(body) ? body : (body.elements || body.nodes || []), missingIds: [], error: null };
}

for (const type of ["node","way","relation"]) {
for (let offset = 0; offset < osmRecords.filter(row => row.osmType === type).length; offset += CHUNK_SIZE) {
  const typedRecords = osmRecords.filter(row => row.osmType === type);
  const batch = typedRecords.slice(offset, offset + CHUNK_SIZE);
  const ids = batch.map(row => row.osmId);
  let elements = [], apiError = null, missingIds = [];
  try {
    const fetched = await fetchOsmBatch(type, ids);
    elements = fetched.elements;
    missingIds = fetched.missingIds;
    apiError = fetched.error;
  } catch (error) {
    apiError = String(error?.message || error);
  }
  const byId = new Map(elements.map(element => [String(element.id), element]));
  for (const row of batch) {
    const element = byId.get(String(row.osmId));
    const flags = [];
    if (apiError) flags.push("osm_api_unavailable");
    else if (missingIds.includes(String(row.osmId)) || !element || element.visible === false) flags.push("osm_object_missing_or_deleted");
    let actualName = null, metres = null, osmTags = null;
    if (element && element.visible !== false) {
      const tags = element.tags || {};
      osmTags = tags;
      actualName = tags.name || tags["name:en"] || tags.official_name || tags.brand || null;
      if (!actualName) flags.push("osm_name_missing");
      else if (normalize(actualName) !== normalize(row.name) && !(approvedNameAliases[row.id] || []).some(alias => normalize(alias) === normalize(actualName))) flags.push("name_mismatch");
      if (type === "node" && Number.isFinite(Number(element.lat)) && Number.isFinite(Number(element.lon))) {
        metres = Math.round(distanceMeters(Number(row.lat), Number(row.lon), Number(element.lat), Number(element.lon)));
        if (metres > 100) flags.push("coordinates_shifted_over_100m");
      }
      const rule = categoryRules[row.category];
      if (rule && !rule(tags)) flags.push("category_tag_needs_review");
      if (Object.keys(tags).some(key => /^(disused|abandoned|demolished|was|removed|construction|proposed):/.test(key)) ||
          /^(disused|abandoned|demolished|closed|vacant)$/i.test(tags.lifecycle || "")) flags.push("possible_closed_or_lifecycle_tag");
    }
    report.push({
      id: row.id, name: row.name, category: row.category, country: row.country, town: row.town,
      source_url: row.source_url, osm_type: type, osm_id: row.osmId,
      osm_status: apiError ? "api_error" : (missingIds.includes(String(row.osmId)) || !element || element.visible === false ? "missing_or_deleted" : "present"),
      osm_name: actualName, osm_distance_m: metres, osm_tags: osmTags, flags,
      operational_status: "NOT_VERIFIED_BY_OPENSTREETMAP_NODE_CHECK"
    });
  }
  if (offset + CHUNK_SIZE < typedRecords.length) await wait(PAUSE_MS);
}
}

for (const row of parsed.filter(row => !["node","way","relation"].includes(row.osmType))) {
  report.push({ id: row.id, name: row.name, category: row.category, country: row.country, town: row.town,
    source_url: row.source_url, osm_id: row.osmId, osm_status: "unsupported_source_type",
    flags: ["source_is_not_an_osm_node"], operational_status: "NOT_VERIFIED" });
}

const counts = {
  total_active: records.length, osm_objects_checked: osmRecords.length, other_sources: records.length - osmRecords.length,
  present: report.filter(row => row.osm_status === "present").length,
  missing_or_deleted: report.filter(row => row.osm_status === "missing_or_deleted").length,
  api_errors: report.filter(row => row.osm_status === "api_error").length,
  flagged_for_review: report.filter(row => row.flags.length > 0).length,
  operational_status_confirmed: 0
};
const result = { generated_at: new Date().toISOString(),
  method: "Read-only OpenStreetMap API multi-fetch; checks source-object existence, name, node coordinates where available, and broad category tags. It does not establish that a business is currently operating.",
  counts, records: report };
await fs.mkdir("artifacts", { recursive: true });
await fs.writeFile(OUT_PATH, JSON.stringify(result, null, 2));
console.log(JSON.stringify(counts, null, 2));
console.log("Full per-record report: " + OUT_PATH);
