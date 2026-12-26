// Discover reads public YouTube/Pinterest feeds and an explicitly approved
// D1 catalog of business posts from TikTok, Instagram, YouTube and Pinterest.
// Posts are cached in D1 and refreshed a few sources at a time (cron + lazily
// from the feed request) so the Worker subrequest budget is never exhausted.
//
// To add a business: append one line to DISCOVER_SOCIAL_SOURCES.
//   youtube   -> ref is the channel id (UC...)
//   pinterest -> ref is the Pinterest username

import { DISCOVER_CURATED_POSTS } from "./discoverCuratedPosts.js";
import { parseOEmbedPostUrl, registeredOEmbedSourceKeys, ensureDiscoverOEmbedSeeded, syncDiscoverOEmbedSources } from "./discoverOEmbed.js";
import { DISCOVER_OEMBED_SEEDS } from "./discoverOEmbedSeeds.js";
import { DISCOVER_WIKIMEDIA_SOURCES, syncWikimediaSources } from "./discoverWikimediaSources.js";

export const DISCOVER_SOCIAL_SOURCES = [
  { platform: "youtube", ref: "UCkSpILjq7SlAWweh1JKwYkg", name: "MTN Uganda", category: "Technology", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCiMZ2VBtu9Z_ZF_TcslZfeA", name: "Uganda Wildlife Authority", category: "Resorts", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCoWrVNGHEQHQuw0Kf6HNZ2g", name: "Carrefour Uganda", category: "Supermarkets", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UClldNHIPJ95tnv55L3WXEeg", name: "TotalEnergies Uganda", category: "Energy", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCkB8LkjyT2BymhLnkSRyoHQ", name: "Mestil Hotel", category: "Resorts", loc: "Nsambya, Kampala" },
  { platform: "youtube", ref: "UChXVusCfMokelZBxOj-9g1g", name: "Jiji Uganda", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UC5sf89mP6MwWI7n9Q2RWWfQ", name: "Mukwano Industries", category: "Manufacturing", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCAu8Tm0SJgwW1X52toStTow", name: "JESA Farm Dairy", category: "Agriculture", loc: "Busunju, Uganda" },
  { platform: "youtube", ref: "UCQKZl21eIyWMYqLnYBRwEcQ", name: "Uganda Tourism Board", category: "Resorts", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCKA5nKMQ9GBT8-zWRdFAejA", name: "Gorilla Highlands Experts", category: "Resorts", loc: "Kabale, Uganda" },
  { platform: "youtube", ref: "UCKfcrfog2XDYEHhwVrMmN2A", name: "Volcanoes Safaris", category: "Resorts", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "visituganda", name: "Visit Uganda", category: "Resorts", loc: "Uganda" },
  { platform: "pinterest", ref: "gorillahighlands", name: "Gorilla Highlands Experts", category: "Resorts", loc: "Kabale, Uganda" },
  { platform: "pinterest", ref: "jijiuganda", name: "Jiji Uganda", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "mtnuganda", name: "MTN Uganda", category: "Technology", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "nkuringosafaris", name: "Nkuringo Safaris", category: "Resorts", loc: "Entebbe, Uganda" },
  { platform: "pinterest", ref: "kampalafair", name: "Kampala Fair", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "definitionafrica", name: "Definition Africa", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "lakebunyonyi", name: "Lake Bunyonyi Rock Resort", category: "Resorts", loc: "Lake Bunyonyi, Kabale" },
  { platform: "pinterest", ref: "kazingatours", name: "Kazinga Tours", category: "Resorts", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "journeysuganda", name: "Journeys Uganda", category: "Resorts", loc: "Kampala, Uganda" },
  // --- Curated expansion round 1 (verified Dec 2026): own profiles/channels ---
  { platform: "pinterest", ref: "joanjadefashionsltd", name: "JOAN JADE", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "tugumefaith", name: "OJEN Bags and Accessories", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "fairwayhotel", name: "Fairway Hotel", category: "Resorts", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCFtykpTQJJ9rLxDDBk-ZdUw", name: "Lavie Boutique", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCJPixF58XM9XfMd3G1mnr6Q", name: "CN Uganda Tours and Travels", category: "Resorts", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UC4PvTVS10U4sqDEMo3Y4kXg", name: "Delight Supplies Limited", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_handle", ref: "@angelsdolls7945", name: "Angels & Dolls", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "youtube_handle", ref: "@WhereToDineUganda", name: "Where To Dine Uganda", category: "Restaurants", loc: "Kampala, Uganda" },
  // --- Multi-channel search feeds: each query pulls the latest videos from
  // MANY different business channels at once (hundreds of distinct sources
  // overall). Every post is attributed to the channel that published it, so
  // the per-business diversity rules still apply downstream.
  { platform: "youtube_search", ref: "Kampala restaurant food", name: "Kampala restaurants", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Kampala street food", name: "Kampala street food", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Ugandan food restaurant", name: "Ugandan food", category: "Restaurants", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala cafe coffee shop", name: "Kampala cafes", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Kampala bakery cakes", name: "Kampala bakeries", category: "Bakeries", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Kampala boutique fashion", name: "Kampala boutiques", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda fashion dresses", name: "Uganda fashion", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala hair salon", name: "Kampala salons", category: "Fitness", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Kampala spa massage", name: "Kampala spas", category: "Fitness", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Kampala supermarket grocery", name: "Kampala supermarkets", category: "Supermarkets", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda furniture makers", name: "Uganda furniture", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala home decor store", name: "Kampala home decor", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda tour company travel", name: "Uganda tours", category: "Resorts", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda safari lodge hotel", name: "Uganda safari lodges", category: "Resorts", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala gym fitness", name: "Kampala gyms", category: "Fitness", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda cosmetics skincare products", name: "Uganda cosmetics", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala jewelry shop", name: "Kampala jewelry", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda agriculture farm produce", name: "Uganda farms", category: "Agriculture", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala electronics phone shop", name: "Kampala electronics", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda shoes store", name: "Uganda shoe stores", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala wedding events decor", name: "Kampala events decor", category: "Entertainment", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda construction hardware", name: "Uganda hardware", category: "Construction", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala butcher meat shop", name: "Kampala butchers", category: "Butchers", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda fruits vegetables market", name: "Uganda fresh market", category: "Supermarkets", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala bar lounge nightlife", name: "Kampala lounges", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "made in Uganda products business", name: "Made in Uganda", category: "Shops", loc: "Uganda" },
  // --- Curated expansion round 2 (Dec 2026): more multi-channel search feeds
  // so the pool reaches hundreds of posts from hundreds of distinct channels.
  { platform: "youtube_search", ref: "Entebbe restaurant lake view", name: "Entebbe dining", category: "Restaurants", loc: "Entebbe, Uganda" },
  { platform: "youtube_search", ref: "Jinja restaurant Nile", name: "Jinja dining", category: "Restaurants", loc: "Jinja, Uganda" },
  { platform: "youtube_search", ref: "Uganda catering services events", name: "Uganda caterers", category: "Restaurants", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala fast food chicken", name: "Kampala fast food", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda pizza restaurant", name: "Uganda pizzerias", category: "Restaurants", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala shawarma snacks", name: "Kampala snacks", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda ice cream dessert shop", name: "Uganda desserts", category: "Restaurants", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala coffee roastery", name: "Uganda coffee roasters", category: "Agriculture", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda gomesi kitenge tailor", name: "Uganda tailors", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala bridal wedding dress", name: "Kampala bridal", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda African print clothing brand", name: "Uganda clothing brands", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala thrift market clothes", name: "Kampala thrift", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda sneakers shop streetwear", name: "Uganda streetwear", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala nails beauty studio", name: "Kampala beauty studios", category: "Fitness", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda barber shop haircut", name: "Uganda barbers", category: "Fitness", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala makeup artist studio", name: "Kampala makeup artists", category: "Fitness", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda yoga wellness center", name: "Uganda wellness", category: "Fitness", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala pharmacy clinic health", name: "Kampala pharmacies", category: "Health", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda dental clinic dentist", name: "Uganda dental clinics", category: "Health", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala hospital medical center", name: "Kampala clinics", category: "Health", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda solar panels installation", name: "Uganda solar", category: "Energy", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala car rental hire", name: "Uganda car rentals", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda garage car repair mechanic", name: "Uganda garages", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala boda motorcycle dealer", name: "Kampala bike dealers", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda real estate houses for sale", name: "Uganda real estate", category: "Construction", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala apartments rent property", name: "Kampala rentals", category: "Construction", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda interior design company", name: "Uganda interior design", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala printing press branding", name: "Kampala printers", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda photography studio videographer", name: "Uganda photographers", category: "Entertainment", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala event planner party", name: "Kampala event planners", category: "Entertainment", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda DJ sound system events", name: "Uganda DJs", category: "Entertainment", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala cinema entertainment", name: "Kampala entertainment", category: "Entertainment", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda music artist label studio", name: "Uganda music labels", category: "Entertainment", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala school international education", name: "Kampala schools", category: "Education", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda university college campus", name: "Uganda colleges", category: "Education", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda vocational training skills", name: "Uganda training centers", category: "Education", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala day care kids activities", name: "Kampala kids services", category: "Education", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda tech startup software company", name: "Uganda tech startups", category: "Technology", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala phone repair computer services", name: "Kampala tech repair", category: "Technology", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda internet provider telecom", name: "Uganda ISPs", category: "Technology", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda logistics delivery courier", name: "Uganda logistics", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala moving company transport", name: "Uganda transport", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda poultry farm chicken eggs", name: "Uganda poultry farms", category: "Agriculture", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda dairy milk processing", name: "Uganda dairy", category: "Agriculture", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda fishing fresh fish supplier", name: "Uganda fish suppliers", category: "Agriculture", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda honey beekeeping organic", name: "Uganda honey", category: "Agriculture", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda flour milling grain", name: "Uganda millers", category: "Manufacturing", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda plastics manufacturing factory", name: "Uganda plastics", category: "Manufacturing", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda beverages drinks company", name: "Uganda beverages", category: "Manufacturing", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala hardware building materials", name: "Kampala building materials", category: "Construction", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda paint shop colors", name: "Uganda paint shops", category: "Construction", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda plumbing services water", name: "Uganda plumbers", category: "Construction", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda electrical services wiring", name: "Uganda electricians", category: "Construction", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala security company alarm", name: "Uganda security firms", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda cleaning services company", name: "Uganda cleaners", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda pet shop veterinary dog", name: "Uganda pet services", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala flowers gift shop", name: "Kampala florists", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda books stationery shop", name: "Uganda bookshops", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda sports fitness equipment", name: "Uganda sports shops", category: "Fitness", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda art gallery crafts market", name: "Uganda crafts", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda safari gorilla trekking tour", name: "Uganda gorilla tours", category: "Resorts", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda hotel booking rooms", name: "Uganda hotels", category: "Resorts", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda campsite adventure travel", name: "Uganda adventures", category: "Resorts", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala night club party weekend", name: "Kampala clubs", category: "Entertainment", loc: "Kampala, Uganda" },
  // --- People advertising their own products: each search returns posts from
  // many individual sellers, attributed to whoever published them.
  { platform: "youtube_search", ref: "phones for sale Kampala price call", name: "Phones for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "laptops for sale Uganda price whatsapp", name: "Laptops for sale", category: "Technology", loc: "Uganda" },
  { platform: "youtube_search", ref: "used cars for sale Uganda price", name: "Cars for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "motorcycle for sale Uganda price", name: "Bikes for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "shoes for sale Kampala we deliver", name: "Shoes for sale", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "dresses for sale Kampala order now", name: "Dresses for sale", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "handbags for sale Kampala whatsapp", name: "Handbags for sale", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "wigs hair for sale Kampala price", name: "Wigs for sale", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "perfumes for sale Kampala delivery", name: "Perfumes for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "cakes order Kampala delivery call", name: "Cakes to order", category: "Bakeries", loc: "Uganda" },
  { platform: "youtube_search", ref: "furniture for sale Kampala sofa price", name: "Furniture for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "beds mattresses for sale Uganda price", name: "Beds for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "kitchen appliances for sale Kampala", name: "Kitchenware for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "TV for sale Kampala price", name: "TVs for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "fridge for sale Uganda price", name: "Fridges for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "curtains for sale Kampala call", name: "Curtains for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "kids clothes for sale Kampala", name: "Kids clothes for sale", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "men suits for sale Kampala price", name: "Suits for sale", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "jewelry watches for sale Kampala", name: "Watches for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "skincare products for sale Uganda order", name: "Skincare for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "house for sale Kampala call whatsapp", name: "Houses for sale", category: "Construction", loc: "Uganda" },
  { platform: "youtube_search", ref: "plots land for sale Uganda call", name: "Land for sale", category: "Construction", loc: "Uganda" },
  { platform: "youtube_search", ref: "chicks piglets for sale Uganda farm", name: "Livestock for sale", category: "Agriculture", loc: "Uganda" },
  { platform: "youtube_search", ref: "goats cows for sale Uganda farm price", name: "Animals for sale", category: "Agriculture", loc: "Uganda" },
  { platform: "youtube_search", ref: "seedlings for sale Uganda farm", name: "Seedlings for sale", category: "Agriculture", loc: "Uganda" },
  { platform: "youtube_search", ref: "solar for sale Uganda price installation", name: "Solar for sale", category: "Energy", loc: "Uganda" },
  { platform: "youtube_search", ref: "generators machines for sale Kampala", name: "Machines for sale", category: "Manufacturing", loc: "Uganda" },
  { platform: "youtube_search", ref: "building materials for sale Kampala price", name: "Building materials for sale", category: "Construction", loc: "Uganda" },
  { platform: "youtube_search", ref: "spare parts for sale Kampala Kisekka", name: "Spare parts for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "gaming playstation for sale Kampala", name: "Gaming for sale", category: "Technology", loc: "Uganda" },
  { platform: "youtube_search", ref: "my small business Kampala products we sell", name: "Kampala small sellers", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kikuubo wholesale prices Kampala", name: "Kikuubo wholesalers", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Owino market vendor Kampala", name: "Owino vendors", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "handmade crafts for sale Uganda order", name: "Handmade for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "homemade snacks juice for sale Kampala", name: "Homemade food for sale", category: "Restaurants", loc: "Uganda" },
  { platform: "youtube_search", ref: "bicycles for sale Kampala price", name: "Bicycles for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "baby products for sale Kampala", name: "Baby items for sale", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "hair products braids for sale Kampala", name: "Hair products for sale", category: "Fitness", loc: "Uganda" },
  { platform: "youtube_search", ref: "sewing tailoring orders Kampala whatsapp", name: "Tailoring orders", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "new stock arrived Kampala shop call", name: "New stock Kampala", category: "Shops", loc: "Uganda" },
]; 

// YouTube embeds cannot provide a clean Procinity-native player. Disable every
// YouTube source (including search and handle feeds) without touching the
// existing cached database rows or other social providers.
for (let i = DISCOVER_SOCIAL_SOURCES.length - 1; i >= 0; i--) {
  if (String(DISCOVER_SOCIAL_SOURCES[i].platform || "").toLowerCase().startsWith("youtube")) {
    DISCOVER_SOCIAL_SOURCES.splice(i, 1);
  }
}

// --- Official oEmbed-managed TikTok / Instagram business posts -------------
// Each seed is one hand-verified public post (discoverOEmbedSeeds.js). They
// join the same D1 cache and feed pipeline below; syncDiscoverOEmbedSources
// (called alongside the RSS sync) re-validates them on a rolling schedule,
// refreshes previews, and retires posts whose original is gone.
for (const seed of DISCOVER_OEMBED_SEEDS) {
  const parsed = parseOEmbedPostUrl(seed.url);
  if (parsed) DISCOVER_SOCIAL_SOURCES.push({ platform: parsed.platform, ref: parsed.ref, oembed: true, name: seed.name, category: seed.category, loc: seed.loc });
}

// --- Media quality -------------------------------------------------------
// Discover cards render up to ~700 CSS px wide, twice that on retina screens,
// so the old 480x360 `hqdefault` YouTube thumbnails looked soft and letterboxed.
// Store the largest variant each platform serves. The client keeps a small
// step-down ladder (public/index.html) in case a variant is unavailable.
export function youtubeThumbUrl(vid, size) {
  const v = String(vid || "").trim();
  if (!/^[\w-]{6,20}$/.test(v)) return "";
  const file = size === "max" ? "maxresdefault" : size === "sd" ? "sddefault" : "hqdefault";
  return "https://i.ytimg.com/vi/" + v + "/" + file + ".jpg";
}

/** Highest-resolution Pinterest variant — /originals/ is the full upload. */
export function pinterestHiRes(u) {
  const s = String(u || "");
  if (!/^https:\/\/i\.pinimg\.com\//i.test(s)) return s;
  if (/\/originals\//.test(s)) return s;
  return s.replace(/\/\d+x\d*\//, "/originals/");
}

export const DISCOVER_SOCIAL_RULES = Object.freeze({
  SOURCE_REFRESH_MS: 3 * 60 * 60 * 1000,
  MAX_POSTS_PER_SOURCE: 40,
  MAX_POSTS_PER_BUSINESS: 20,
  LAZY_SYNC_GAP_MS: 2 * 60 * 1000,
  FETCH_TIMEOUT_MS: 8000,
  // Image validation for Discover social posts: only https URLs whose host is
  // an approved social-platform CDN may pass. Hosts match exactly, or via a
  // `*.` wildcard that requires a non-empty subdomain of the platform CDN.
  ALLOWED_IMAGE_HOSTS: Object.freeze([
    "i.ytimg.com",
    "i9.ytimg.com",
    "*.ggpht.com", // YouTube channel avatars
    "i.pinimg.com", // Pinterest media CDN
    "*.cdninstagram.com", // Instagram media CDN (scontent*.cdninstagram.com)
    "*.fbcdn.net", // Instagram / Meta CDN (scontent*.fbcdn.net)
    "*.tiktokcdn.com", // TikTok photo/media CDN
    "*.tiktokcdn-us.com",
    "*.byteoversea.com", // TikTok regional CDN
    "upload.wikimedia.org", // Wikimedia Commons media (CC-licensed)
  ]),
});

/**
 * True when `url` is an https URL on an approved social-platform CDN host.
 * Applied ONLY to Discover social posts — never to registered-business or
 * listings imagery, which keeps the existing isVerifiedOfficialCoverUrl rules.
 */
export function isDiscoverSocialImageUrl(u) {
  if (typeof u !== "string") return false;
  const s = u.trim();
  // First-party branded posters (Worker-served) for verified oEmbed posts
  // whose platform response carries no authorized thumbnail.
  if (s.startsWith("/api/discover/social/poster/")) return true;
  if (!/^https:\/\//i.test(s)) return false;
  let host = "";
  try {
    host = new URL(s).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (!host || !host.includes(".")) return false;
  for (const raw of DISCOVER_SOCIAL_RULES.ALLOWED_IMAGE_HOSTS) {
    const pat = String(raw).toLowerCase();
    if (pat.startsWith("*.")) {
      const suffix = pat.slice(1); // ".ggpht.com"
      if (host.endsWith(suffix) && host.length > suffix.length) return true;
    } else if (host === pat) {
      return true;
    }
  }
  return false;
}

const UA = "Mozilla/5.0 (compatible; ProcinityDiscover/1.0; +https://procinity.app)";
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

function decodeEntities(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => { try { return String.fromCodePoint(Number(n)); } catch { return ""; } })
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch { return ""; } })
    .replace(/&amp;/g, "&");
}

function plainText(s, max = 300) {
  const t = decodeEntities(decodeEntities(s)).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}

function tag(block, name) {
  const m = block.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"));
  return m ? m[1] : "";
}

function httpsUrl(u) {
  const s = decodeEntities(String(u || "")).trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : "";
}

export function sourceKey(src) {
  return String(src.platform) + ":" + String(src.ref);
}

/** YouTube feed (channel or multi-channel search) -> posts (newest first). */
export function parseYouTubeFeed(xml, src) {
  const out = [];
  const entries = String(xml || "").split(/<entry>/i).slice(1);
  const isSearch = src.platform === "youtube_search";
  for (const e of entries) {
    const vid = tag(e, "yt:videoId").trim();
    if (!/^[\w-]{6,20}$/.test(vid)) continue;
    const caption = plainText(tag(e, "title"));
    if (!caption) continue;
    // Search feeds aggregate many channels: attribute each post to the
    // channel that published it so distinct businesses stay distinct.
    const author = plainText(tag(tag(e, "author"), "name"));
    const name = isSearch && author ? author : src.name;
    out.push({
      id: "youtube_" + vid,
      platform: "youtube",
      sourceRef: isSearch ? "search:" + src.ref : src.ref,
      name,
      category: src.category,
      loc: src.loc || "",
      caption,
      image: youtubeThumbUrl(vid, "max"),
      link: "https://www.youtube.com/watch?v=" + vid,
      createdAt: Date.parse(tag(e, "published").trim()) || 0,
    });
  }
  return out;
}

/** Pinterest profile RSS feed -> posts (newest first). */
export function parsePinterestFeed(xml, src) {
  const out = [];
  const items = String(xml || "").split(/<item>/i).slice(1);
  for (const it of items) {
    const link = httpsUrl(tag(it, "link"));
    const pin = (link.match(/\/pin\/([\w-]+)/) || [])[1];
    if (!pin) continue;
    const desc = decodeEntities(tag(it, "description"));
    const img = httpsUrl((desc.match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1]);
    if (!img || !/^https:\/\/i\.pinimg\.com\//i.test(img)) continue;
    const caption = plainText(tag(it, "title")) || plainText(desc) || src.name;
    out.push({
      id: "pinterest_" + pin,
      platform: "pinterest",
      sourceRef: src.ref,
      name: src.name,
      category: src.category,
      loc: src.loc || "",
      caption,
      image: pinterestHiRes(img),
      link: "https://www.pinterest.com/pin/" + pin + "/",
      createdAt: Date.parse(tag(it, "pubDate").trim()) || 0,
    });
  }
  return out;
}

const AGO_UNIT = { second: "second", sec: "second", s: "second", minute: "minute", min: "minute", m: "minute", hour: "hour", hr: "hour", h: "hour", day: "day", d: "day", week: "week", wk: "week", w: "week", month: "month", mo: "month", year: "year", yr: "year", y: "year" };
const AGO_MS = { second: 1e3, minute: 6e4, hour: 36e5, day: 864e5, week: 6048e5, month: 2592e6, year: 31536e6 };

// Discover is a business platform: search-sourced posts whose caption is
// generic entertainment (vlogs, pranks, memes, motivational edits...) are
// dropped even when they surface in a business-category query. Real business
// showcase captions (products, menus, collections, offers, locations) pass.
const ENTERTAINMENT_CAPTION_RE = /\b(?:vlog|vlogging|pranks?|storytime|story time|motivational|reaction|reactions|asmr|fan ?edit|amv|memes?|funny (?:videos?|compilations?)|tiktok compilation|shorts compilation|gaming highlights|try not to laugh)\b/i;

/** YouTube search results page -> posts from the many accounts it lists. */
export function parseYouTubeSearchHtml(html, src, now = Date.now()) {
  const out = [];
  const m = String(html || "").match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
  if (!m) return out;
  let data;
  try { data = JSON.parse(m[1]); } catch { return out; }
  const seen = new Set();
  const stack = [data];
  const found = [];
  while (stack.length) {
    const o = stack.pop();
    if (!o || typeof o !== "object") continue;
    if (Array.isArray(o)) { for (let i = o.length - 1; i >= 0; i--) stack.push(o[i]); continue; }
    if (o.videoRenderer && o.videoRenderer.videoId) { found.push(o.videoRenderer); continue; }
    const vals = Object.values(o);
    for (let i = vals.length - 1; i >= 0; i--) stack.push(vals[i]);
  }
  const text = (t) => (t && (t.simpleText || (Array.isArray(t.runs) ? t.runs.map((r) => r.text || "").join("") : ""))) || "";
  for (const v of found) {
    const vid = String(v.videoId || "");
    if (!/^[\w-]{6,20}$/.test(vid) || seen.has(vid)) continue;
    const caption = plainText(text(v.title));
    const name = plainText(text(v.ownerText) || text(v.longBylineText), 150);
    if (!caption || !name) continue;
    if (src.platform === "youtube_search" && ENTERTAINMENT_CAPTION_RE.test(caption)) continue;
    seen.add(vid);
    // "2y ago", "3 weeks ago", "8mo ago" -> approximate publish time.
    const ago = text(v.publishedTimeText).match(/(\d+)\s*(second|sec|minute|min|hour|hr|day|week|wk|month|mo|year|yr|[smhdwy])/i);
    const unit = ago ? AGO_UNIT[ago[2].toLowerCase()] : "";
    const createdAt = unit ? now - Number(ago[1]) * AGO_MS[unit] : 0;
    out.push({
      id: "youtube_" + vid, platform: "youtube", sourceRef: "search:" + src.ref, name,
      category: src.category, loc: src.loc || "", caption,
      image: youtubeThumbUrl(vid, "max"),
      link: "https://www.youtube.com/watch?v=" + vid,
      createdAt,
    });
  }
  return out;
}

function feedUrl(src) {
  if (src.platform === "youtube") return "https://www.youtube.com/feeds/videos.xml?channel_id=" + encodeURIComponent(src.ref);
  if (src.platform === "youtube_search") return "https://www.youtube.com/results?sp=EgIQAQ%253D%253D&search_query=" + encodeURIComponent(src.ref);
  if (src.platform === "pinterest") return "https://www.pinterest.com/" + encodeURIComponent(src.ref) + "/feed.rss";
  return "";
}

// youtube_handle sources let curators list a business with a plain @handle
// instead of hunting for its UC... channel id. The handle is resolved to a
// channel id once, cached in D1, and reused for every later sync.
let channelCacheReady = false;
async function ensureChannelCacheTable(env) {
  if (channelCacheReady) return;
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS discover_social_channel_cache (handle TEXT PRIMARY KEY, channel_id TEXT NOT NULL, resolved_at INTEGER NOT NULL DEFAULT 0)"
  ).run();
  channelCacheReady = true;
}

async function resolveYouTubeHandle(handle, env, fetchImpl) {
  const h = String(handle || "").trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9._-]{3,40}$/.test(h)) return "";
  await ensureChannelCacheTable(env);
  try {
    const hit = await env.DB.prepare("SELECT channel_id FROM discover_social_channel_cache WHERE handle=?").bind(h).first();
    if (hit && hit.channel_id) return String(hit.channel_id);
  } catch {}
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), DISCOVER_SOCIAL_RULES.FETCH_TIMEOUT_MS) : null;
  try {
    const res = await fetchImpl("https://www.youtube.com/@" + encodeURIComponent(h), {
      headers: { "User-Agent": UA, Accept: "text/html" },
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (!res.ok) return "";
    const html = await res.text();
    const m = html.match(/"(?:channelId|externalId)":"(UC[\w-]{22})"/) || html.match(/channel\/(UC[\w-]{22})/);
    const cid = m ? m[1] : "";
    if (cid) {
      try {
        await env.DB.prepare("INSERT OR REPLACE INTO discover_social_channel_cache (handle, channel_id, resolved_at) VALUES (?,?,?)").bind(h, cid, Date.now()).run();
      } catch {}
    }
    return cid;
  } catch {
    return "";
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchSocialSourcePosts(src, fetchImpl = fetch) {
  const url = feedUrl(src);
  if (!url) return [];
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), DISCOVER_SOCIAL_RULES.FETCH_TIMEOUT_MS) : null;
  try {
    const res = await fetchImpl(url, {
      headers: src.platform === "youtube_search"
        ? { "User-Agent": BROWSER_UA, "Accept-Language": "en", Accept: "text/html", Cookie: "CONSENT=YES+1; SOCS=CAI" }
        : { "User-Agent": UA, Accept: "application/atom+xml, application/rss+xml, application/xml, text/xml" },
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const xml = await res.text();
    if (src.platform === "youtube_search") {
      return parseYouTubeSearchHtml(xml, src).slice(0, DISCOVER_SOCIAL_RULES.MAX_POSTS_PER_SOURCE);
    }
    const posts = (src.platform === "youtube" || src.platform === "youtube_search") ? parseYouTubeFeed(xml, src) : parsePinterestFeed(xml, src);
    return posts.slice(0, DISCOVER_SOCIAL_RULES.MAX_POSTS_PER_SOURCE);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

let tablesReady = false;
async function ensureTables(env) {
  if (tablesReady) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS discover_social_posts (id TEXT PRIMARY KEY, platform TEXT NOT NULL, source_key TEXT NOT NULL, business_name TEXT NOT NULL, category TEXT, location TEXT, caption TEXT, image TEXT NOT NULL, link TEXT, created_at INTEGER NOT NULL DEFAULT 0, fetched_at INTEGER NOT NULL DEFAULT 0)"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_discover_social_posts_source ON discover_social_posts (source_key, created_at DESC)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS discover_social_sync (source_key TEXT PRIMARY KEY, synced_at INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, posts INTEGER NOT NULL DEFAULT 0, error TEXT)"
    ),
  ]);
  tablesReady = true;
}

let syncRunning = false;
let lastLazySyncAt = 0;

/**
 * Refreshes the `maxSources` sources that were synced longest ago (never
 * synced first). One subrequest per source.
 */
export async function syncDiscoverSocialSources(env, { maxSources = 5, force = false, fetchImpl = fetch } = {}) {
  const report = { synced: 0, posts: 0, failed: 0, skipped: 0 };
  if (!env || !env.DB || syncRunning) return report;
  syncRunning = true;
  try {
    await ensureTables(env);
    const res = await env.DB.prepare("SELECT source_key, synced_at FROM discover_social_sync").all();
    const syncedAt = new Map(((res && res.results) || []).map((r) => [String(r.source_key), Number(r.synced_at) || 0]));
    const now = Date.now();
    const due = DISCOVER_SOCIAL_SOURCES
      .map((src) => ({ src, key: sourceKey(src), at: syncedAt.get(sourceKey(src)) || 0 }))
      .filter((x) => !x.src.oembed && (force || now - x.at >= DISCOVER_SOCIAL_RULES.SOURCE_REFRESH_MS))
      .sort((a, b) => a.at - b.at)
      .slice(0, Math.max(1, maxSources));
    report.skipped = DISCOVER_SOCIAL_SOURCES.length - due.length;

    await Promise.all(due.map(async ({ src, key }) => {
      // Resolve @handle sources to a real channel feed before fetching.
      let effSrc = src;
      if (src.platform === "youtube_handle") {
        const cid = await resolveYouTubeHandle(src.ref, env, fetchImpl);
        effSrc = cid ? { ...src, platform: "youtube", ref: cid } : null;
      }
      let posts = [];
      let error = "";
      try {
        if (!effSrc) throw new Error("YouTube handle could not be resolved");
        posts = await fetchSocialSourcePosts(effSrc, fetchImpl);
      } catch (err) {
        error = String((err && err.message) || err).slice(0, 200);
      }
      const stmts = [];
      if (posts.length) {
        // Replace this source's posts so removed posts disappear from Discover.
        stmts.push(env.DB.prepare("DELETE FROM discover_social_posts WHERE source_key=?").bind(key));
        for (const p of posts) {
          stmts.push(env.DB.prepare(
            "INSERT OR REPLACE INTO discover_social_posts (id, platform, source_key, business_name, category, location, caption, image, link, created_at, fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
          ).bind(p.id, p.platform, key, p.name, p.category || "", p.loc || "", p.caption, p.image, p.link, p.createdAt, now));
        }
      }
      stmts.push(env.DB.prepare(
        "INSERT INTO discover_social_sync (source_key, synced_at, ok, posts, error) VALUES (?,?,?,?,?) ON CONFLICT(source_key) DO UPDATE SET synced_at=excluded.synced_at, ok=excluded.ok, posts=excluded.posts, error=excluded.error"
      ).bind(key, now, error ? 0 : 1, posts.length, error));
      await env.DB.batch(stmts);
      if (error) report.failed++;
      else { report.synced++; report.posts += posts.length; }
    }));
  } catch (err) {
    console.error("[Discover Social Sync Error]", err && err.message ? err.message : err);
  } finally {
    syncRunning = false;
  }
  return report;
}

/** Background refresh triggered by feed requests, at most once per gap. */
export function maybeLazySyncDiscoverSocial(env, ctx) {
  const now = Date.now();
  if (!env || !env.DB || !ctx || typeof ctx.waitUntil !== "function" || now - lastLazySyncAt < DISCOVER_SOCIAL_RULES.LAZY_SYNC_GAP_MS) return;
  lastLazySyncAt = now;
  ctx.waitUntil(syncDiscoverSocialSources(env, { maxSources: 5 }).catch(() => {}));
  ctx.waitUntil(syncDiscoverOEmbedSources(env, { maxSources: 6 }).catch(() => {}));
  // Run the first-load bootstrap once per Worker isolate. It publishes the
  // verified oEmbed seeds immediately and warms the first Wikimedia batch.
  // Later isolates continue through this same path; the scheduled sync fills
  // the remaining sources.
  ctx.waitUntil(ensureInstantDiscoverSocial(env).catch(() => {}));
}

/**
 * First-load bootstrap so Discover is never empty: publishes the verified
 * oEmbed seeds instantly (zero network) and warms a bounded batch of
 * Wikimedia Commons photo sources inline (a few fast public-API requests,
 * capped). Remaining Commons sources fill in through the lazy/scheduled
 * syncs within minutes. Runs at most once per isolate.
 */
let instantReady = false;
export async function ensureInstantDiscoverSocial(env) {
  if (!env || !env.DB || instantReady) return;
  instantReady = true;
  try {
    await ensureDiscoverOEmbedSeeded(env);
    const counts = await env.DB.prepare("SELECT COUNT(*) AS n FROM discover_wikimedia_sync").first().catch(() => null);
    if (!counts || Number(counts.n) < DISCOVER_WIKIMEDIA_SOURCES.length) {
      await Promise.race([
        syncWikimediaSources(env, { maxSources: 8 }),
        new Promise((resolve) => setTimeout(resolve, 9000)),
      ]);
    }
  } catch (err) {
    console.error("[Discover Instant Bootstrap Error]", err && err.message ? err.message : err);
  }
}

// Only canonical HTTPS post URLs on known platform domains can be published.
// Return the canonical identity too, so catalog and RSS copies merge.
export function discoverSocialLink(platform, raw, ref) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.port || u.username || u.password) return "";
    const host = u.hostname.replace(/^www\./, "");
    if (platform === "youtube" && host === "youtube.com" && u.pathname === "/watch" && u.searchParams.get("v") === ref && /^[\w-]{11}$/.test(ref)) return `https://www.youtube.com/watch?v=${ref}`;
    if (platform === "instagram" && host === "instagram.com" && /^\/(?:p|reel)\/[\w-]+\/?$/.test(u.pathname) && u.pathname.split("/")[2] === ref) return `https://www.instagram.com${u.pathname.replace(/\/$/, "")}/`;
    if (platform === "tiktok" && host === "tiktok.com" && /^\/@[\w.]+\/(?:video|photo)\/\d+\/?$/.test(u.pathname) && u.pathname.split("/")[3] === ref) return `https://www.tiktok.com${u.pathname.replace(/\/$/, "")}`;
    if (platform === "pinterest" && host === "pinterest.com" && /^\/pin\/\d+\/?$/.test(u.pathname) && u.pathname.split("/")[2] === ref) return `https://www.pinterest.com/pin/${ref}/`;
  } catch {}
  return "";
}

async function getApprovedDiscoverSocialPosts(env) {
  try {
    // Take the best post per account first, then extra posts. Reserve
    // capacity per platform so a large import cannot evict other platforms.
    const { results = [] } = await env.DB.prepare(`
      WITH per_business AS (
        SELECT *, ROW_NUMBER() OVER (
          PARTITION BY platform, business_name COLLATE NOCASE ORDER BY published_at DESC, post_ref
        ) AS business_rank
        FROM discover_approved_social_posts WHERE approved = 1
      ), balanced AS (
        SELECT *, ROW_NUMBER() OVER (
          PARTITION BY platform ORDER BY business_rank, published_at DESC, post_ref
        ) AS platform_rank
        FROM per_business WHERE business_rank <= 3
      )
      SELECT platform, post_ref, business_name, category, location, caption, preview_url, post_url, published_at
      FROM balanced WHERE platform_rank <= 600 ORDER BY business_rank, platform_rank, platform
    `).all();
    return results.flatMap((r) => {
      const name = plainText(r.business_name, 150);
      const link = discoverSocialLink(r.platform, r.post_url, r.post_ref);
      if (!name || !link || !isDiscoverSocialImageUrl(r.preview_url)) return [];
      return [{
        id: `${r.platform}_${r.post_ref}`, platform: r.platform, name,
        category: r.category, loc: r.location, caption: plainText(r.caption),
        image: r.preview_url.trim(), link, createdAt: Number(r.published_at) || 0,
      }];
    });
  } catch {
    return []; // deployments still applying the migration retain their RSS inventory
  }
}

/** Read curated and cached posts; curated metadata wins a duplicate post ID. */
export async function getDiscoverSocialPosts(env) {
  if (!env || !env.DB) return [];
  const [approved, cached] = await Promise.all([getApprovedDiscoverSocialPosts(env), getCachedDiscoverSocialPosts(env)]);
  const posts = new Map();
  // Hand-checked posts shipped with the app come last, so the approved
  // catalog and the live feeds keep priority for a post they also hold.
  // Set the DISCOVER_CURATED_POSTS variable to "off" to hide them all.
  const curated = String(env.DISCOVER_CURATED_POSTS || "").toLowerCase() === "off" ? [] : getCuratedDiscoverSocialPosts();
  for (const post of [...approved, ...cached, ...curated]) if (!posts.has(post.id)) posts.set(post.id, post);
  return [...posts.values()].filter((post) => {
    const platform = String(post && post.platform || "").trim().toLowerCase();
    const postId = String(post && post.id || "").trim().toLowerCase();
    const postLink = String(post && post.link || "").trim().toLowerCase();
    if (
      platform.startsWith("youtube") ||
      postId.startsWith("youtube_") ||
      /(?:^|\/\/|\.)(?:youtube(?:-nocookie)?\.com|youtu\.be)(?:\/|$)/i.test(postLink)
    ) {
      return false;
    }
    const businessName = String(post && post.name || "").trim().toLowerCase();
    if (businessName === "kampala fair") return false;
    const qualityText = String(post && post.caption || "");
    // Remove the specifically reported unwanted Discover post, including cached/approved copies.
    if (/luiesaint restaurant cafe gilbert/i.test(qualityText) || /luiesaint/i.test(businessName)) return false;
    // Remove the reported India heritage saree boutiques post from all social feed sources.
    if (/heritage saree boutiques/i.test(qualityText)) return false;
    return !/\b(postcard|poster|flyer|brochure|menu design|flower bouquet|bouquet of flowers)\b/i.test(qualityText);
  });
}

/**
 * Posts listed in discoverCuratedPosts.js: real public posts checked by hand.
 * Only YouTube is supported here because its preview images have permanent
 * addresses; TikTok and Instagram previews expire and need the approved catalog.
 */
export function getCuratedDiscoverSocialPosts(list = DISCOVER_CURATED_POSTS) {
  const out = [];
  const seen = new Set();
  for (const p of list || []) {
    if (!p || p.platform !== "youtube") continue;
    const ref = String(p.ref || "").trim();
    const link = discoverSocialLink("youtube", "https://www.youtube.com/watch?v=" + ref, ref);
    const name = plainText(p.name, 150);
    const caption = plainText(p.caption);
    const image = youtubeThumbUrl(ref, "max");
    if (!link || !name || !caption || !image || seen.has(ref)) continue;
    seen.add(ref);
    out.push({
      id: "youtube_" + ref, platform: "youtube", name,
      category: String(p.category || "Shops"), loc: String(p.loc || "Uganda"),
      caption, image, link, createdAt: Number(p.createdAt) || 0,
    });
  }
  return out;
}

/** Cached social posts, newest first, only for sources still in the list. */
async function getCachedDiscoverSocialPosts(env) {
  if (!env || !env.DB) return [];
  try {
    await ensureTables(env);
    const res = await env.DB.prepare(
      "SELECT id, platform, source_key, business_name, category, location, caption, image, link, created_at FROM discover_social_posts ORDER BY created_at DESC, id DESC LIMIT 2000"
    ).all();
    const active = new Set(DISCOVER_SOCIAL_SOURCES.map(sourceKey));
    // Cached oEmbed posts are valid only while their source is still
    // registered in the seed catalog — a removed seed must not keep serving
    // (the next sync also purges the stale rows entirely).
    for (const k of registeredOEmbedSourceKeys()) active.add(k);
    // Wikimedia Commons photo sources (openly licensed, public APIs).
    for (const s of DISCOVER_WIKIMEDIA_SOURCES) active.add("wikimedia:" + s.ref);
    const out = [];
    for (const r of (res && res.results) || []) {
      if (!r || !r.id || !r.image || !r.business_name) continue;
      if (!active.has(String(r.source_key))) continue;
      out.push({
        id: String(r.id),
        platform: String(r.platform),
        name: String(r.business_name),
        category: String(r.category || ""),
        loc: String(r.location || ""),
        caption: String(r.caption || ""),
        image: String(r.image),
        link: String(r.link || ""),
        createdAt: Number(r.created_at) || 0,
      });
    }
    return out;
  } catch {
    return [];
  }
}
