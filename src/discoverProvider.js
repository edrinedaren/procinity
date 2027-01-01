// Verified real-business provider for Discover feed background refresh
// Deployment trigger check: no runtime behavior changed.
import {
  VERIFIED_OFFICIAL_RESTAURANTS,
  VERIFIED_UGANDA_HOTELS,
  VERIFIED_UGANDA_ACCOMMODATION_RENTALS,
  VERIFIED_UGANDA_SERVICES,
  VERIFIED_UGANDA_TRIPS,
  VERIFIED_UGANDA_VEHICLE_RENTALS,
} from "./bookingsProvider.js";
import { clearDiscoverCatalogueCache, loadDiscoverCatalogue } from "./discoverCatalogue.js";
import { DISCOVER_BUSINESS_IMAGE_POSTS } from "./discoverBusinessImagePosts.js";
import {
  DISCOVER_FEED_RULES,
  discoverBusinessKey,
  discoverNameKey,
  rankDiscoverFeed,
} from "./discoverFeed.js";
import { getActiveDiscoverVideoPool } from "./discoverVideos.js";
import { DISCOVER_SOCIAL_RULES, getDiscoverSocialPosts, isDiscoverSocialImageUrl, maybeLazySyncDiscoverSocial } from "./discoverSocialSources.js";

function normKey(s) {
  return String(s || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

const VALID_CATS = new Set([
  "Shops",
  "Boutiques",
  "Bakeries",
  "Restaurants",
  "Resorts",
  "Supermarkets",
  "Butchers",
  "Services",
  "Healthcare",
  "Education",
  "Finance",
  "Legal",
  "Real Estate",
  "Logistics",
  "Manufacturing",
  "Agriculture",
  "Energy",
  "Technology",
  "Entertainment",
  "Fitness",
  "Automotive",
  "Construction",
  "Others",
]);

function mapCategory(raw) {
  const c = String(raw || "").trim();
  if (VALID_CATS.has(c)) return c;
  const low = c.toLowerCase();
  if (/resort|hotel|lodge|inn|villa|cottages|tourism|travel/.test(low)) return "Resorts";
  if (/bakery|patisserie|bread|pastry|confectionery/.test(low)) return "Bakeries";
  if (/supermarket|grocery|market|convenience/.test(low)) return "Supermarkets";
  if (/butcher|meat|poultry/.test(low)) return "Butchers";
  if (/boutique|fashion|apparel|clothing|wear|tailor/.test(low)) return "Boutiques";
  if (/restaurant|cafe|bistro|coffee|grill|dining|bar|club|lounge|pub/.test(low)) return "Restaurants";
  if (/hospital|clinic|dental|vet|pharmacy|optica|health|medical/.test(low)) return "Healthcare";
  if (/school|university|college|academy|driving|training|education/.test(low)) return "Education";
  if (/bank|fintech|insurance|investment|financial|accounting|audit/.test(low)) return "Finance";
  if (/law|legal|attorney|advocate|solicitor|consulting/.test(low)) return "Legal";
  if (/real estate|property|housing|architecture|interior/.test(low)) return "Real Estate";
  if (/logistics|transport|shipping|freight|courier|moving|delivery/.test(low)) return "Logistics";
  if (/manufactur|factory|steel|industrial|wholesale|supplier/.test(low)) return "Manufacturing";
  if (/agricultur|farm|crop|livestock|agro/.test(low)) return "Agriculture";
  if (/energy|solar|power|utility|utilities|clean tech/.test(low)) return "Energy";
  if (/tech|software|it|computer|electronics|digital|telecom/.test(low)) return "Technology";
  if (/entertainment|media|production|studio|event|arts|music/.test(low)) return "Entertainment";
  if (/fitness|gym|spa|salon|wellness|massage/.test(low)) return "Fitness";
  if (/auto|car|repair|tyre|motor|mechanic|garage|vehicle/.test(low)) return "Automotive";
  if (/construct|hardware|building|tile|plumbing|electrical/.test(low)) return "Construction";
  if (/service|cleaning|laundry|security|catering/.test(low)) return "Services";
  return "Others";
}

export const VERIFIED_DISCOVER_BIZ = [
  {
    id: "disc_cafe_javas",
    n: "Café Javas (CJ's)",
    c: "Restaurants",
    e: "☕",
    loc: "Plot 9A/9B Kira Road, Kamwokya, Kampala",
    hours: "Mon–Thu & Sun 6:30 AM – 11:00 PM · Fri–Sat until 12:00 AM",
    t: "All-day Kampala restaurant serving breakfast platters, grilled steaks and chicken, burgers, fajitas, cakes, and specialty coffees.",
    logo: "https://cafejavas.co.ug/root-assets/images/logo-white.png",
    logoBg: "#0f0f12",
    cardImg: "https://cafejavas.co.ug/root-assets/images/logo-white.png",
    cardBg: "#0f0f12",
    img: "https://cafejavas.co.ug/root-assets/images/banner-3.jpg",
    imgs: [
      "https://cafejavas.co.ug/root-assets/images/banner-3.jpg",
      "https://cafejavas.co.ug/root-assets/images/banner-4.jpg",
      "https://cafejavas.co.ug/root-assets/images/banner-5.jpg",
      "https://cafejavas.co.ug/root-assets/images/banner-6.jpg",
      "https://cafejavas.co.ug/root-assets/images/banner-7.jpg",
    ],
    contact: { phone: "+256 313 720 000", email: "info@cafejavas.co.ug", website: "https://cafejavas.co.ug/" },
  },
  {
    id: "disc_the_lawns",
    n: "The Lawns Restaurant",
    c: "Restaurants",
    e: "🥩",
    loc: "Plot 3A, Lower Kololo Terrace, Kampala",
    hours: "Daily 11:30 AM – 11:00 PM",
    t: "Serene Kololo garden restaurant celebrated for outdoor dining, chargrilled pork ribs, steaks, and signature wild game barbecue.",
    logo: "https://thelawns.co.ug/wp-content/uploads/2024/08/cropped-My-Website-200x200.png",
    logoBg: "#ffffff",
    cardImg: "https://thelawns.co.ug/wp-content/uploads/2024/09/lawns-logo-with-tagline-11.png",
    cardBg: "#ffffff",
    img: "https://thelawns.co.ug/wp-content/uploads/2024/10/MixGrillPlatter.jpg",
    imgs: [
      "https://thelawns.co.ug/wp-content/uploads/2024/10/MixGrillPlatter.jpg",
      "https://thelawns.co.ug/wp-content/uploads/2024/10/BuffaloBurger.jpg",
      "https://thelawns.co.ug/wp-content/uploads/2024/10/Signature5.jpg",
      "https://thelawns.co.ug/wp-content/uploads/2024/10/Signature2.jpg",
      "https://thelawns.co.ug/wp-content/uploads/2024/10/GrilledPorkChop.jpg",
    ],
    contact: { phone: "+256 705 091 278", whatsapp: "https://wa.me/256705091278", email: "reservation@thelawns.co.ug", website: "https://thelawns.co.ug/" },
  },
  {
    id: "disc_yujo_izakaya",
    n: "Yujo Izakaya",
    c: "Restaurants",
    e: "🍣",
    loc: "36 Kyadondo Road, Nakasero, Kampala",
    hours: "Daily 12:00 PM – 3:00 PM · 6:00 PM – 10:30 PM",
    t: "Kampala Japanese restaurant and izakaya pub serving sushi and sashimi platters, tonkotsu ramen, table-side Teppanyaki, and sake cocktails.",
    logo: "https://www.yujo.ug/icon.svg",
    logoBg: "#c91b22",
    logoPad: false,
    logoFit: "cover",
    cardImg: "https://www.yujo.ug/yujo-landing-logo-transparent.webp",
    cardBg: "#0f0f12",
    img: "https://www.yujo.ug/photos/teppan-flame-og.jpg",
    imgs: ["https://www.yujo.ug/photos/teppan-flame-og.jpg"],
    contact: { phone: "+256 708 109 856", email: "yujoizakayaug@gmail.com", website: "https://www.yujo.ug/" },
  },
  {
    id: "disc_endiro_coffee",
    n: "Endiro Coffee",
    c: "Restaurants",
    e: "🥐",
    loc: "Plot 23B Cooper Road, Kisementi, Kampala",
    hours: "Daily 7:00 AM – 10:00 PM",
    t: "Tree-to-cup Ugandan specialty coffee house and garden cafe serving single-origin pour-overs, breakfast plates, rolex wraps, and waffles.",
    logo: "https://images.squarespace-cdn.com/content/v1/5c1af8961aef1dce259843fc/1553058491152-JF1NXJN7XI73ZDH1ZRJE/whitelogo.png",
    logoBg: "#0f0f12",
    cardImg: "https://images.squarespace-cdn.com/content/v1/5c1af8961aef1dce259843fc/1553058491152-JF1NXJN7XI73ZDH1ZRJE/whitelogo.png",
    cardBg: "#0f0f12",
    img: "https://images.squarespace-cdn.com/content/v1/5c1af8961aef1dce259843fc/1626726058943-YUMBSXGU78RE99HXTCSL/BannerHD.jpg",
    imgs: [
      "https://images.squarespace-cdn.com/content/v1/5c1af8961aef1dce259843fc/1626726058943-YUMBSXGU78RE99HXTCSL/BannerHD.jpg",
      "https://images.squarespace-cdn.com/content/v1/5c1af8961aef1dce259843fc/1683619690424-WPAWRTYRA8PU8D4BGZ6R/Latte+Art+Aurora+Uganda.jpg",
      "https://images.squarespace-cdn.com/content/v1/5c1af8961aef1dce259843fc/1626731232789-LTQ77Z5T145APQ1IPGB3/coffee-bags-1.jpg",
      "https://images.squarespace-cdn.com/content/v1/5c1af8961aef1dce259843fc/1626731249400-1RNDZBSA80UO6T4M5QUR/comfortable-1.jpg",
    ],
    contact: { phone: "+256 312 515 322", email: "contact@endirocoffee.com", website: "https://endirocoffee.com/" },
  },
  {
    id: "disc_piato",
    n: "Piato Restaurant",
    c: "Restaurants",
    e: "🍽️",
    loc: "Plot 20 Lumumba Avenue, Nakasero, Kampala",
    hours: "Mon–Sat 6:30 AM – 10:00 PM",
    t: "Kampala restaurant and café serving breakfast, lunch, dinner platters, grilled dishes, burgers, salads, and takeaway orders.",
    logo: "https://piatokampala.com/wp-content/uploads/2024/02/cropped-favi-192x192.png",
    logoBg: "#4a1e14",
    logoPad: false,
    logoFit: "cover",
    cardImg: "https://piatokampala.com/wp-content/uploads/2021/06/piato-logo-1.png",
    cardBg: "#0f0f12",
    img: "https://piatokampala.com/wp-content/uploads/2024/02/slider4-min.jpg",
    imgs: [
      "https://piatokampala.com/wp-content/uploads/2024/02/slider4-min.jpg",
      "https://piatokampala.com/wp-content/uploads/2024/03/Teriyaki-Pork-Supreme-Chicken-Decker-min.jpg",
      "https://piatokampala.com/wp-content/uploads/2026/03/slider8.jpg",
      "https://piatokampala.com/wp-content/uploads/2024/03/Piato-Restaurant-min.jpg",
      "https://piatokampala.com/wp-content/uploads/2026/03/slider7.jpg",
    ],
    contact: { phone: "+256 756 568 945", email: "info@piatokampala.com", website: "https://piatokampala.com/" },
  },
  {
    id: "disc_cafe_pap",
    n: "Cafe Pap",
    c: "Restaurants",
    e: "☕",
    loc: "Nyonyi Gardens, Kololo & Ntinda, Kampala",
    hours: "",
    t: "Ugandan coffee house and bistro founded in 2003 serving artisan coffees, all-day meals, freshly pressed juices, and pastries.",
    logo: "https://cafepap.com/assets/img/apple-touch-icon.png",
    logoBg: "#ffffff",
    logoPad: false,
    logoFit: "cover",
    cardImg: "https://cafepap.com/assets/img/cafepap-logo-white.png",
    cardBg: "#0f0f12",
    img: "https://cafepap.com/assets/img/home-our-story.jpg",
    imgs: [
      "https://cafepap.com/assets/img/home-our-story.jpg",
      "https://cafepap.com/assets/img/home-coffee-houses.jpg",
      "https://cafepap.com/assets/img/feature-jolly.jpg",
      "https://cafepap.com/assets/img/shop-coffee.jpg",
    ],
    contact: { phone: "+256 414 254 647", whatsapp: "https://wa.me/256759430718", email: "cafepap@infocom.co.ug", website: "https://cafepap.com/" },
  },
  {
    id: "disc_le_gourmet",
    n: "Le Gourmet Delicatessen",
    c: "Bakeries",
    e: "🥐",
    loc: "Le Petit Village Hotel, Plot 1273 Ggaba Road, Kampala",
    hours: "Daily 7:30 AM – 8:00 PM",
    t: "Artisan French patisserie, gourmet deli, and cafe offering handmade pastries, celebration cakes, sourdough, cheeses, and coffee.",
    logo: "https://legourmetkampala.com/cdn/shop/t/19/assets/logo.png?v=44636466337433974371721914008",
    logoBg: "#0f0f12",
    cardImg: "https://legourmetkampala.com/cdn/shop/t/19/assets/logo.png?v=44636466337433974371721914008",
    cardBg: "#0f0f12",
    img: "https://cdn.shopify.com/s/files/1/0512/8870/3144/files/37296D71-A2F1-41C0-9400-E8E759BCF397_d2cc6249-2077-4e7a-92e9-e9f00e5a783c.jpg?v=1738807027",
    imgs: ["https://cdn.shopify.com/s/files/1/0512/8870/3144/files/37296D71-A2F1-41C0-9400-E8E759BCF397_d2cc6249-2077-4e7a-92e9-e9f00e5a783c.jpg?v=1738807027"],
    contact: { phone: "+256 761 061 843", email: "store@legourmetkampala.com", website: "https://legourmetkampala.com/" },
  },
  {
    id: "disc_karveli",
    n: "Karveli Restaurant & Bakery",
    c: "Bakeries",
    e: "🍞",
    loc: "Plot 2 Lumumba Avenue, Nakasero, Kampala",
    hours: "Daily 7:30 AM – 10:00 PM",
    t: "Artisan Kampala bakery and bistro crafting handcrafted sourdough breads, pastries, custom cakes, and all-day brunch.",
    logo: "https://karvelifood.com/wp-content/uploads/thegem/logos/logo_a848dd14720ad7beac72bb39d7d8f5a4_2x.png",
    logoBg: "#ffffff",
    cardImg: "https://karvelifood.com/wp-content/uploads/thegem/logos/logo_a848dd14720ad7beac72bb39d7d8f5a4_2x.png",
    cardBg: "#ffffff",
    img: "https://karvelifood.com/wp-content/uploads/2026/05/Slider3.jpg",
    imgs: ["https://karvelifood.com/wp-content/uploads/2026/05/Slider3.jpg"],
    contact: { phone: "+256 392 001 524", whatsapp: "https://wa.me/256709743475", email: "info@karvelifood.com", website: "https://karvelifood.com/" },
  },
  {
    id: "disc_hot_loaf",
    n: "Hot Loaf Bakery",
    c: "Bakeries",
    e: "🥖",
    loc: "Plot 89 Jinja Road & Luwum Street, Kampala",
    hours: "Daily 6:00 AM – 10:00 PM",
    t: "Kampala bakery operating since 1986 baking fresh bread loaves, pastries, cakes, and whole-grain baked goods daily.",
    logo: "https://hotloaf.ug/wp-content/uploads/2025/05/cropped-cropped-icon-2.png",
    logoBg: "#0f0f12",
    cardImg: "https://hotloaf.ug/wp-content/uploads/2025/05/cropped-cropped-icon-2.png",
    cardBg: "#0f0f12",
    img: "https://hotloaf.ug/wp-content/uploads/2025/04/Black-forest-4x4-1.jpg",
    imgs: [
      "https://hotloaf.ug/wp-content/uploads/2025/04/Black-forest-4x4-1.jpg",
      "https://hotloaf.ug/wp-content/uploads/2025/04/53.jpg",
      "https://hotloaf.ug/wp-content/uploads/2025/04/30.jpg",
      "https://hotloaf.ug/wp-content/uploads/2025/04/Frecnch-b-1.jpg",
    ],
    contact: { phone: "+256 754 504 583", website: "https://hotloaf.ug/" },
  },
  {
    id: "disc_mega_standard",
    n: "Mega Standard Supermarket",
    c: "Supermarkets",
    e: "🛒",
    loc: "Aponye Mall, Burton Street & Garden City, Kampala",
    hours: "",
    t: "Kampala grocery and household supermarket established in 2003, stocked with fresh produce, pantry staples, bakery items, and everyday essentials.",
    logo: "https://megastandardug.com/wp-content/uploads/2025/04/cropped-logo-removebg-preview-192x192.png",
    logoBg: "#ffffff",
    cardImg: "https://megastandardug.com/wp-content/uploads/2025/08/standard-supermarket-logo-with-crown_1.png",
    cardBg: "#ffffff",
    img: "https://megastandardug.com/wp-content/uploads/2025/04/Old-taxi-park-branch.jpg",
    imgs: ["https://megastandardug.com/wp-content/uploads/2025/04/Old-taxi-park-branch.jpg"],
    contact: { phone: "+256 705 344 416", email: "megastandardug@gmail.com", website: "https://megastandardug.com/" },
  },
  {
    id: "disc_online_supermarket",
    n: "Online Supermarket Uganda",
    c: "Supermarkets",
    e: "🛒",
    loc: "Plot 1001, Suzie Plaza, Ggaba Rd, Nsambya, Kampala",
    hours: "",
    t: "Kampala grocery supermarket offering fresh fruits, vegetables, dairy, bakery, pantry staples, and doorstep delivery.",
    logo: "https://supermarket.co.ug/img/logo-1749141366.jpg",
    logoBg: "#ffffff",
    cardImg: "https://supermarket.co.ug/img/logo-1749141366.jpg",
    cardBg: "#ffffff",
    img: "https://supermarket.co.ug/modules/wbimageslider/views/img/120f00d10a28b142dd1c9ad3443ef4f546882091_supermarket%20kampala.jpg",
    imgs: ["https://supermarket.co.ug/modules/wbimageslider/views/img/120f00d10a28b142dd1c9ad3443ef4f546882091_supermarket%20kampala.jpg"],
    contact: { phone: "+256 705 044 444", email: "info@hellouganda.com", website: "https://supermarket.co.ug/" },
  },
  {
    id: "disc_fresh_cuts",
    n: "Fresh Cuts (U) Limited",
    c: "Butchers",
    e: "🥩",
    loc: "Plot 244, Entebbe Road, Seguku, Kampala",
    hours: "",
    t: "Ugandan meat processor and butchery supplying fresh beef, pork, poultry, sausages, and specialty cuts for retail and hospitality.",
    logo: "https://freshcuts.biz/images/logob.png",
    logoBg: "#ffffff",
    cardImg: "https://freshcuts.biz/images/logob.png",
    cardBg: "#ffffff",
    img: "https://freshcuts.biz/images/slide3.jpg",
    imgs: [
      "https://freshcuts.biz/images/slide3.jpg",
      "https://freshcuts.biz/images/slide2.jpg",
      "https://freshcuts.biz/images/slide4.jpg",
    ],
    contact: { phone: "+256 200 908 012", whatsapp: "https://wa.me/256707512003", email: "sales@freshcuts.biz", website: "https://freshcuts.biz/" },
  },
  {
    id: "disc_quality_cuts",
    n: "Quality Cuts Butchery",
    c: "Butchers",
    e: "🥩",
    loc: "Forest Mall, Lugogo By-Pass & Kisementi, Kampala",
    hours: "",
    t: "Kampala butchery and delicatessen offering prime beef steaks, goat, lamb, poultry, sausages, and cold cuts.",
    logo: "https://qualitycuts.biz/wp-content/uploads/2020/10/cropped-hir-192x192.png",
    logoBg: "#ffffff",
    logoPad: false,
    logoFit: "cover",
    cardImg: "https://qualitycuts.biz/wp-content/uploads/2020/06/logo.png",
    cardBg: "#ffffff",
    img: "https://qualitycuts.biz/wp-content/uploads/2020/10/home.jpg",
    imgs: [
      "https://qualitycuts.biz/wp-content/uploads/2020/10/home.jpg",
      "https://qualitycuts.biz/wp-content/uploads/slide/quality3.jpg",
      "https://qualitycuts.biz/wp-content/uploads/slide/quality8.jpg",
      "https://qualitycuts.biz/wp-content/uploads/slide/quality2.jpg",
    ],
    contact: { phone: "+256 707 571 658", whatsapp: "https://wa.me/256707512003", email: "sales@qualitycuts.biz", website: "https://qualitycuts.biz/" },
  },
  {
    id: "disc_abryanz",
    n: "Abryanz Collection",
    c: "Boutiques",
    e: "🧥",
    loc: "Kings Gate 2 Mall, Kabalagala, Gaba Road, Kampala",
    hours: "",
    t: "Kampala fashion boutique and streetwear house offering curated menswear, womenswear, footwear, jerseys, and accessories.",
    logo: "https://shop.abryanz.com/apple-touch-icon.png",
    logoBg: "#ffffff",
    logoPad: false,
    logoFit: "cover",
    cardImg: "https://shop.abryanz.com/assets/brand/abryanz-logo.png",
    cardBg: "#0f0f12",
    img: "https://shop.abryanz.com/assets/img/og.jpg",
    imgs: [
      "https://shop.abryanz.com/assets/img/og.jpg",
      "https://shop.abryanz.com/assets/img/home-flagship-01-2560.webp",
      "https://shop.abryanz.com/assets/img/home-flagship-03-2560.webp",
      "https://shop.abryanz.com/assets/img/beauty-mega-1200.webp",
    ],
    contact: { phone: "+256 784 106 875", email: "info@abryanz.com", website: "https://shop.abryanz.com/" },
  },
  {
    id: "disc_karaspace",
    n: "KaraSpace Boutique",
    c: "Boutiques",
    e: "👗",
    loc: "Plot 9, Bazarabusa Drive, Bugolobi, Kampala",
    hours: "",
    t: "Bugolobi fashion and lifestyle boutique showcasing African ready-to-wear apparel, accessories, and artisan designs.",
    logo: "https://karaspaceug.com/assets/logo-maroon.png",
    logoBg: "#ffffff",
    cardImg: "https://karaspaceug.com/assets/logo-maroon.png",
    cardBg: "#ffffff",
    img: "https://karaspaceug.com/assets/boutique-interior.jpg",
    imgs: [
      "https://karaspaceug.com/assets/boutique-interior.jpg",
      "https://karaspaceug.com/assets/cafe-plate-mains.jpg",
      "https://karaspaceug.com/assets/bnb-mural-courtyard.jpg",
      "https://karaspaceug.com/assets/garden-lights.jpeg",
    ],
    contact: { phone: "+256 772 463 077", email: "karaspace24@gmail.com", website: "https://karaspaceug.com/" },
  },
  {
    id: "disc_multi_sports",
    n: "Multi Sports Centre Ltd",
    c: "Shops",
    e: "⚽",
    loc: "Ambassador House, Plot 56-60 Kampala Road, Kampala",
    hours: "",
    t: "Kampala sports shop stocking footballs, team sportswear, jerseys, fitness equipment, and court gear.",
    logo: "https://static.wixstatic.com/media/e57d2f_ce5619560087415f9874cc5a2cbdad41~mv2_d_3000_3000_s_4_2.png/v1/fill/w_1000,h_1000,al_c/e57d2f_ce5619560087415f9874cc5a2cbdad41~mv2_d_3000_3000_s_4_2.png",
    logoBg: "#ffffff",
    cardImg: "https://static.wixstatic.com/media/e57d2f_ce5619560087415f9874cc5a2cbdad41~mv2_d_3000_3000_s_4_2.png/v1/fill/w_1000,h_1000,al_c/e57d2f_ce5619560087415f9874cc5a2cbdad41~mv2_d_3000_3000_s_4_2.png",
    cardBg: "#ffffff",
    img: "https://static.wixstatic.com/media/e57d2f_6c404fcd6b2f406a970e143e1cb2c23f~mv2_d_1920_1280_s_2.jpg",
    imgs: ["https://static.wixstatic.com/media/e57d2f_6c404fcd6b2f406a970e143e1cb2c23f~mv2_d_1920_1280_s_2.jpg"],
    contact: { phone: "+256 777 254 901", email: "multisportskla@gmail.com", website: "https://www.mscug.net/" },
  },
  {
    id: "disc_kitman_uganda",
    n: "Kitman Uganda",
    c: "Shops",
    e: "⚽",
    loc: "William Street, Nyumba Kubwa Shop No. ZX177, Kampala",
    hours: "",
    t: "Kampala sports gear and jersey shop offering authentic football club and national team kits, boots, rugby, basketball, and gym gear with custom printing.",
    logo: "https://kitmanug.com/logo.png",
    logoBg: "#ffffff",
    cardImg: "https://kitmanug.com/logo.png",
    cardBg: "#ffffff",
    img: "https://kitmanug.com/assets/hero-2-CApDetAN.jpeg",
    imgs: [
      "https://kitmanug.com/images/kit.jpeg",
      "https://kitmanug.com/images/kit1.jpeg",
      "https://kitmanug.com/images/kit2.jpeg",
      "https://kitmanug.com/images/kit3.jpeg",
      "https://kitmanug.com/images/kit4.jpeg",
    ],
    contact: { phone: "+256 744 691 654", email: "sales@kitmanug.com", website: "https://kitmanug.com/" },
  },
  {
    id: "disc_fridge_guy",
    n: "The Fridge Guy",
    c: "Services",
    e: "🔧",
    loc: "Kireka, Kamuli Road, Kampala",
    hours: "Mon–Fri 8:00 AM – 6:00 PM · Sat 9:00 AM – 5:00 PM",
    t: "Kampala appliance repair service fixing fridges, freezers, washing machines, cookers, ovens, microwaves, and air conditioners.",
    logo: "https://www.thefridgeguy.org/brand/icon-512.png",
    logoBg: "#ffffff",
    cardImg: "https://www.thefridgeguy.org/brand/icon-512.png",
    cardBg: "#0f0f12",
    img: "https://www.thefridgeguy.org/uploads/work/fridge-technician-kampala.jpg",
    imgs: [
      "https://www.thefridgeguy.org/uploads/work/fridge-technician-kampala.jpg",
      "https://www.thefridgeguy.org/uploads/work/ac-installation-outdoor-unit-kampala.jpg",
      "https://www.thefridgeguy.org/uploads/work/commercial-display-cooler-repair.jpg",
      "https://www.thefridgeguy.org/uploads/work/dishwasher-repair-kampala.jpg",
    ],
    contact: { phone: "+256 759 577 157", whatsapp: "https://wa.me/256759577157", email: "info@thefridgeguy.org", website: "https://www.thefridgeguy.org/" },
  },
  {
    id: "disc_cafesserie",
    n: "Cafesserie Kampala",
    c: "Restaurants",
    e: "☕",
    loc: "Acacia Mall, Kololo, Kampala",
    hours: "Daily 7:30 AM – 10:30 PM",
    t: "Popular Kampala French-inspired bakery cafe and bistro known for freshly baked croissants, brunch plates, wood-fired pizzas, gourmet sandwiches, and espresso.",
    img: "https://www.cafesserie.com/assets/media/DSC_1293-scaled-v1.webp",
    imgs: [
      "https://www.cafesserie.com/assets/media/DSC_1293-scaled-v1.webp",
      "https://www.cafesserie.com/assets/media/acacia-mall-v1.webp",
      "https://www.cafesserie.com/assets/media/DSC_1166-scaled-v1.webp",
      "https://www.cafesserie.com/assets/media/Muesli-scaled-v1.webp",
    ],
    noCard: true,
    contact: { website: "https://www.cafesserie.com/" },
  },
  {
    id: "disc_le_chateau",
    n: "Le Château Brasserie Belge",
    c: "Restaurants",
    e: "🍷",
    loc: "Plot 1273 Ggaba Road, Nsambya, Kampala",
    hours: "Mon–Sat 7:00 AM – 11:00 PM · Sun 7:00 AM – 10:00 PM",
    t: "Upscale Belgian and European brasserie inside Le Petit Village Hotel & Spa, renowned for dry-aged Angus and Wagyu steaks, seafood platters, tapas, and Sunday brunch.",
    img: "https://static.wixstatic.com/media/8575db_649a7ef77fd7435d85de42500963cac5~mv2.jpg/v1/fit/w_1600,h_1600,al_c,q_95/8575db_649a7ef77fd7435d85de42500963cac5~mv2.jpg",
    imgs: [
      "https://static.wixstatic.com/media/8575db_649a7ef77fd7435d85de42500963cac5~mv2.jpg/v1/fit/w_1600,h_1600,al_c,q_95/8575db_649a7ef77fd7435d85de42500963cac5~mv2.jpg",
      "https://static.wixstatic.com/media/8575db_6c602fbc1a0b40cc9b4c617d69f990f0~mv2.jpg/v1/fit/w_1600,h_1600,al_c,q_95/8575db_6c602fbc1a0b40cc9b4c617d69f990f0~mv2.jpg",
      "https://static.wixstatic.com/media/8575db_168d33f62b9f4a89b88d68cc6ec2bc41~mv2.jpeg/v1/fit/w_1600,h_1600,al_c,q_95/8575db_168d33f62b9f4a89b88d68cc6ec2bc41~mv2.jpeg",
    ],
    noCard: true,
    contact: { website: "https://lechateaukla.com/" },
  },
  {
    id: "disc_golden_hill",
    n: "Golden Hill Restaurant & Lounge",
    c: "Restaurants",
    e: "🥂",
    loc: "Tank Hill Road, Muyenga, Kampala",
    hours: "Daily 10:00 AM – 11:30 PM",
    t: "Hilltop restaurant and rooftop lounge on Tank Hill in Muyenga offering panoramic 360-degree views of Kampala alongside seafood, steaks, and platters.",
    img: "https://goldenhillrestaurant.com/wp-content/uploads/2024/05/aswed.jpg",
    imgs: [
      "https://goldenhillrestaurant.com/wp-content/uploads/2024/05/aswed.jpg",
      "https://goldenhillrestaurant.com/wp-content/uploads/2024/03/gdhltp3-1.jpg",
      "https://goldenhillrestaurant.com/wp-content/uploads/2024/03/aswer1qw.jpg",
      "https://goldenhillrestaurant.com/wp-content/uploads/2024/03/fd2.jpg",
    ],
    noCard: true,
    contact: { website: "https://goldenhillrestaurant.com/" },
  },
  // Additional verified official Ugandan businesses (visually verified photos from official sites)
  {
    id: "disc_banana_bar",
    n: "Banana Bar & Bistro",
    c: "Restaurants",
    e: "🍹",
    loc: "26 Luthuli Rise, Bugolobi, Kampala",
    hours: "Daily 9:00 AM – 2:00 AM",
    t: "Vibrant Bugolobi garden bistro and lounge loved for weekend brunches, hanging meat skewers, stone-baked pizzas, nyama choma platters, and cocktails.",
    logo: "https://www.bananabarug.com/assets/images/logo.png",
    logoBg: "#0f0f12",
    cardImg: "https://www.bananabarug.com/assets/images/logo.png",
    cardBg: "#0f0f12",
    img: "https://www.bananabarug.com/assets/images/promotions/brunch.jpg",
    imgs: ["https://www.bananabarug.com/assets/images/promotions/brunch.jpg"],
    contact: { website: "https://www.bananabarug.com/" },
  },
  {
    id: "disc_hickory",
    n: "The Hickory Kampala",
    c: "Restaurants",
    e: "🥩",
    loc: "Kololo, Kampala",
    hours: "Daily 12:00 PM – 11:00 PM",
    t: "Contemporary Kololo dining room and bar featuring slow-smoked meats, chargrilled steaks, craft cocktails, and open garden seating.",
    logo: "https://thehickorykampala.com/wp-content/uploads/2018/07/favicon.png",
    logoBg: "#ffffff",
    cardImg: "https://thehickorykampala.com/wp-content/uploads/2018/08/home-5-logo-3.png",
    cardBg: "#0f0f12",
    img: "https://thehickorykampala.com/wp-content/uploads/2021/04/hickory-slider-1-1.jpg",
    imgs: [
      "https://thehickorykampala.com/wp-content/uploads/2021/04/hickory-slider-1-1.jpg",
      "https://thehickorykampala.com/wp-content/uploads/2021/04/hickory-slider-1.jpg",
      "https://thehickorykampala.com/wp-content/uploads/2021/04/hickory-slider-4.jpg",
      "https://thehickorykampala.com/wp-content/uploads/2021/04/hickory-slider-3-1.jpg",
    ],
    contact: { website: "https://thehickorykampala.com/" },
  },
  {
    id: "disc_anderita",
    n: "Anderita Beach Restaurant",
    c: "Restaurants",
    e: "🐟",
    loc: "Nambi Road, Entebbe",
    hours: "Daily 7:00 AM – 10:30 PM",
    t: "Lake Victoria beachfront hotel and restaurant in Entebbe celebrated for fresh grilled Nile perch, whole tilapia, and lakeside dining.",
    logo: "https://anderitabeachhotel.com/wp-content/uploads/2018/04/web_png-2-244x300.png",
    logoBg: "#ffffff",
    logoPad: false,
    cardImg: "https://anderitabeachhotel.com/wp-content/uploads/2018/04/web_png-2-244x300.png",
    cardBg: "#ffffff",
    img: "https://anderitabeachhotel.com/wp-content/uploads/2015/05/featured_image-750x450.jpg",
    imgs: ["https://anderitabeachhotel.com/wp-content/uploads/2015/05/featured_image-750x450.jpg"],
    contact: { website: "https://anderitabeachhotel.com/" },
  },
  {
    id: "disc_nile_porch",
    n: "The Nile Porch Restaurant",
    c: "Restaurants",
    e: "🌊",
    loc: "Bujagali Falls, Jinja",
    hours: "Daily 7:00 AM – 10:00 PM",
    t: "Open-air timber deck restaurant suspended above the River Nile rapids at Bujagali, serving wood-fired pizzas, fresh salads, and Nile-side dinners.",
    logo: "https://nileporch.com/apple-touch-icon.png",
    logoBg: "#0f0f12",
    logoPad: false,
    logoFit: "cover",
    cardImg: "https://nileporch.com/wp-content/uploads/2022/09/the-nile-porch-river-lodge-v3.png",
    cardBg: "#0f0f12",
    img: "https://nileporch.com/wp-content/uploads/2022/11/the-nile-porch-river-lodge-og-2.jpg",
    imgs: ["https://nileporch.com/wp-content/uploads/2022/11/the-nile-porch-river-lodge-og-2.jpg"],
    contact: { website: "https://nileporch.com/" },
  },
  {
    id: "disc_all_friends",
    n: "All Friends Restaurant & Bar",
    c: "Restaurants",
    e: "🍽️",
    loc: "Plot 2 Jackson Crescent, Jinja",
    hours: "Daily 7:00 AM – 10:30 PM",
    t: "Garden terrace restaurant in Jinja known for stone-baked pizzas, tropical garden breakfasts, fresh Lake Victoria fish, and evening cocktails.",
    logo: "https://www.2friendsjinja.com/wp-content/uploads/2021/10/cropped-palm-tree-192x192.png",
    logoBg: "#0f0f12",
    cardImg: "https://www.2friendsjinja.com/wp-content/uploads/2021/09/newlogo.png",
    cardBg: "#0f0f12",
    img: "https://www.2friendsjinja.com/wp-content/uploads/elementor/thumbs/DJI_0057-scaled-pv4yght62drcw4rdgay8k10z4qy20oyic8s73d3gn4.jpg",
    imgs: ["https://www.2friendsjinja.com/wp-content/uploads/elementor/thumbs/DJI_0057-scaled-pv4yght62drcw4rdgay8k10z4qy20oyic8s73d3gn4.jpg"],
    contact: { website: "https://www.2friendsjinja.com/" },
  },
  {
    id: "disc_baoli",
    n: "Baoli Restaurant & Lounge",
    c: "Restaurants",
    e: "🍸",
    loc: "Kololo, Kampala",
    hours: "Daily 12:00 PM – 12:00 AM",
    t: "Upscale Kololo dining destination and cocktail lounge combining Mediterranean, Asian-fusion small plates, sushi, and charcoal-grilled mains.",
    logo: "https://baolikampala.ug/assets/img/favicon.svg",
    logoBg: "#132924",
    logoPad: false,
    logoFit: "cover",
    cardImg: "https://baolikampala.ug/assets/img/logo.png",
    cardBg: "#0f0f12",
    img: "https://baolikampala.ug/assets/img/about_bg.jpg",
    imgs: [
      "https://baolikampala.ug/assets/img/about_bg.jpg",
      "https://baolikampala.ug/assets/img/openingHour.jpg",
      "https://baolikampala.ug/assets/img/food_item_1.jpg",
      "https://baolikampala.ug/assets/img/food_item_2.jpg",
    ],
    contact: { website: "https://baolikampala.ug/" },
  },
  {
    id: "disc_serena",
    n: "Kampala Serena Hotel",
    c: "Resorts",
    e: "🏨",
    loc: "Kintu Road, Nakasero, Kampala",
    hours: "",
    t: "Set in lush tropical gardens in central Kampala, offering luxury rooms, lagoon pool, Maisha spa, and multiple dining venues.",
    logo: "https://image-tc.galaxy.tf/wisvg-bi229ernbdmha2wkvss5sc3ia/favicon.svg",
    logoBg: "#0f0f12",
    cardImg: "https://image-tc.galaxy.tf/wisvg-dwfnsxf5n3o0xxaokbqaao6ev/serena-hotel-colored-logo-3.svg",
    cardBg: "#0f0f12",
    img: "https://image-tc.galaxy.tf/wijpeg-emu7mgfn0p3zbfq2rell7p6gm/swimming-pool-aerial-kshu.jpg?width=2560",
    imgs: [
      "https://image-tc.galaxy.tf/wijpeg-emu7mgfn0p3zbfq2rell7p6gm/swimming-pool-aerial-kshu.jpg?width=2560",
      "https://image-tc.galaxy.tf/wijpeg-dz5b44fxjywcmtf5edmrdc9po/royal-suite-kshu.jpg?width=2560",
      "https://image-tc.galaxy.tf/wijpeg-d0to2dzuko7ejejvcom4rc3tn/kshu-maisha-hero-image-1.jpg?width=2560",
    ],
    contact: { website: "https://www.serenahotels.com/kampala" },
  },
  {
    id: "disc_speke_resort",
    n: "Speke Resort Munyonyo",
    c: "Resorts",
    e: "🏖️",
    loc: "Wavamunno Road, Munyonyo, Kampala",
    hours: "",
    t: "Lakefront resort on the shores of Lake Victoria featuring luxury rooms, Olympic-size pool, equestrian center, conference halls, and marina.",
    logo: "https://www.spekeresort.com/wp-content/uploads/2025/08/Speke-Resort-Munyonyo-150x150.png",
    logoBg: "#ffffff",
    cardImg: "https://www.spekeresort.com/wp-content/uploads/2025/08/Speke-Resort-Munyonyo.png",
    cardBg: "#ffffff",
    img: "https://www.spekeresort.com/wp-content/uploads/2025/12/speke-resort-munyonyo-delux-room.jpg",
    imgs: [
      "https://www.spekeresort.com/wp-content/uploads/2025/12/speke-resort-munyonyo-delux-room.jpg",
      "https://www.spekeresort.com/wp-content/uploads/2025/10/Speke-Resort-Conference-venue-0x0-1-755x550.jpg",
    ],
    contact: { website: "https://www.spekeresort.com/" },
  },
  {
    id: "disc_latitude0",
    n: "Latitude 0 Degrees",
    c: "Resorts",
    e: "🏨",
    loc: "Mobutu Road, Makindye, Kampala",
    hours: "",
    t: "Design hotel atop Makindye hill featuring contemporary African art, rooftop pool, co-working lounges, and Lake Victoria views.",
    logo: "https://0.thelatitudehotels.com/images/favicon/apple-icon-180x180.png",
    logoBg: "#ffffff",
    logoPad: false,
    logoFit: "cover",
    cardImg: "https://0.thelatitudehotels.com/images/logo-white.png",
    cardBg: "#0f0f12",
    img: "https://0.thelatitudehotels.com/images/slides/slide1.jpg",
    imgs: [
      "https://0.thelatitudehotels.com/images/slides/slide1.jpg",
      "https://0.thelatitudehotels.com/images/slides/slide2.jpg",
      "https://0.thelatitudehotels.com/images/slides/slide3.jpg",
      "https://0.thelatitudehotels.com/images/slides/slide4.jpg",
    ],
    contact: { website: "https://0.thelatitudehotels.com/" },
  },
  {
    id: "disc_wildwaters",
    n: "Lemala Wildwaters Lodge",
    c: "Resorts",
    e: "🌿",
    loc: "Kalagala Island, Kangulumira, Kayunga, Uganda",
    hours: "",
    t: "Private island lodge on the River Nile connected by boardwalks, offering thatched suites overlooking the Nile rapids.",
    logo: "https://www.lemalacamps.com/app/uploads/2021/10/cropped-lemala-favicon-192x192.png",
    logoBg: "#ffffff",
    logoPad: false,
    logoFit: "cover",
    cardImg: "https://www.lemalacamps.com/app/uploads/2021/10/Lemala-Camps-Lodges-Logo.png",
    cardBg: "#0f0f12",
    img: "https://www.lemalacamps.com/app/uploads/2023/03/Lemala-WWL-pool-0827-scaled.jpg",
    imgs: ["https://www.lemalacamps.com/app/uploads/2023/03/Lemala-WWL-pool-0827-scaled.jpg"],
    contact: { website: "https://www.lemalacamps.com/stay/wildwaters-lodge/" },
  },
  {
    id: "disc_chobe",
    n: "Chobe Safari Lodge",
    c: "Resorts",
    e: "🦁",
    loc: "Murchison Falls National Park, Uganda",
    hours: "",
    t: "Safari lodge overlooking the Victoria Nile in Murchison Falls National Park with river-view rooms and tiered infinity pool.",
    logo: "https://chobelodgeuganda.com/wp-content/uploads/2025/08/cropped-New-Marasa-Logo-33-192x192.png",
    logoBg: "#0f0f12",
    cardImg: "https://chobelodgeuganda.com/wp-content/uploads/2025/08/New-Marasa-Logo-32.png",
    cardBg: "#0f0f12",
    img: "https://chobelodgeuganda.com/wp-content/uploads/2023/08/KKP-205-copy-3-1024x576.jpg",
    imgs: ["https://chobelodgeuganda.com/wp-content/uploads/2023/08/KKP-205-copy-3-1024x576.jpg"],
    contact: { website: "https://chobelodgeuganda.com/" },
  },
  {
    id: "disc_forest_cottages",
    n: "Forest Cottages",
    c: "Resorts",
    e: "🌳",
    loc: "Naguru Hill, Bukoto, Kampala",
    hours: "",
    t: "Eco-friendly boutique cottages tucked inside a quiet woodland setting on Naguru Hill in Kampala.",
    logo: "https://forest-cottages.com/wp-content/uploads/2022/03/Forest-Cottages-logo.png",
    logoBg: "#0f0f12",
    cardImg: "https://forest-cottages.com/wp-content/uploads/2022/03/Forest-Cottages-logo.png",
    cardBg: "#0f0f12",
    img: "https://forest-cottages.com/wp-content/uploads/2022/03/Forest-Cottages-Bird-Watching-3_.jpg",
    imgs: ["https://forest-cottages.com/wp-content/uploads/2022/03/Forest-Cottages-Bird-Watching-3_.jpg"],
    contact: { website: "https://forest-cottages.com/" },
  },
  {
    id: "disc_mihingo",
    n: "Mihingo Lodge",
    c: "Resorts",
    e: "🦒",
    loc: "Lake Mburo National Park, Uganda",
    hours: "",
    t: "Luxury safari lodge adjacent to Lake Mburo National Park featuring thatched rooms on wooden platforms and infinity pool.",
    logo: "https://mihingolodge.com/wp-content/uploads/2015/02/cropped-logo-breit-70px.png",
    logoBg: "#ffffff",
    cardImg: "https://mihingolodge.com/wp-content/uploads/2015/02/cropped-logo-breit-70px.png",
    cardBg: "#ffffff",
    img: "https://mihingolodge.com/wp-content/uploads/2015/02/slider22.jpg",
    imgs: ["https://mihingolodge.com/wp-content/uploads/2015/02/slider22.jpg"],
    contact: { website: "https://mihingolodge.com/" },
  },
  {
    id: "disc_fairway",
    n: "Fairway Boutique Hotel",
    c: "Resorts",
    e: "🏨",
    loc: "Kafu Road, Nakasero, Kampala",
    hours: "",
    t: "Established Kampala boutique hotel opposite the Uganda Golf Course featuring an outdoor pool and garden courtyard.",
    logo: "https://fairwayhotel.co.ug/wp-content/uploads/2022/09/cropped-Fairway-Logo-192x192.png",
    logoBg: "#ffffff",
    logoPad: false,
    logoFit: "cover",
    cardImg: "https://fairwayhotel.co.ug/wp-content/uploads/2022/08/png-fir-1-1536x939.png",
    cardBg: "#0f0f12",
    img: "https://fairwayhotel.co.ug/wp-content/uploads/2026/07/executive-001.png",
    imgs: ["https://fairwayhotel.co.ug/wp-content/uploads/2026/07/executive-001.png"],
    contact: { website: "https://fairwayhotel.co.ug/" },
  },
  {
    id: "disc_onomo",
    n: "Onomo Hotel Kampala",
    c: "Resorts",
    e: "🏨",
    loc: "18A Akii-Bua Road, Nakasero, Kampala",
    hours: "",
    t: "Contemporary Nakasero business and leisure hotel offering modern rooms, pool terrace, gym, and restaurant lounge.",
    logo: "https://www.onomohotels.com/app/themes/onomo/public/build/storage/favicon.png",
    logoBg: "#ffffff",
    logoPad: false,
    logoFit: "cover",
    cardImg: "https://www.onomohotels.com/app/themes/onomo/public/build/storage/core/onomo_logo_horizontal_ivory.png",
    cardBg: "#0f0f12",
    img: "https://www.onomohotels.com/app/uploads/2023/04/Onomo-Featured-Hotels-Kampala-sm.webp",
    imgs: ["https://www.onomohotels.com/app/uploads/2023/04/Onomo-Featured-Hotels-Kampala-sm.webp"],
    contact: { website: "https://www.onomohotels.com/kampala" },
  },
  {
    id: "disc_pan_dental",
    n: "Pan Dental Surgery",
    c: "Services",
    e: "🦷",
    loc: "Buganda Road, Nakasero, Kampala",
    hours: "",
    t: "Full-service dental clinic in Kampala providing preventive dentistry, orthodontics, root canals, oral surgery, and whitening.",
    logo: "https://pandentalsurgery.com/wp-content/uploads/2021/10/cropped-site_icon-192x192.png",
    logoBg: "#ffffff",
    logoPad: false,
    logoFit: "cover",
    cardImg: "https://pandentalsurgery.com/wp-content/uploads/2021/10/cropped-pds_logo.png",
    cardBg: "#ffffff",
    img: "https://pandentalsurgery.com/wp-content/uploads/2024/03/073A7675-1-scaled.jpg",
    imgs: ["https://pandentalsurgery.com/wp-content/uploads/2024/03/073A7675-1-scaled.jpg"],
    contact: { website: "https://pandentalsurgery.com/" },
  },
  {
    id: "disc_primecare_dental",
    n: "Primecare Dental Clinics",
    c: "Services",
    e: "😁",
    loc: "Kampala, Uganda",
    hours: "",
    t: "Modern dental practice in Kampala offering scaling, fillings, crowns, pediatric dentistry, and emergency dental treatments.",
    logo: "https://primecaredentalclinics.com/images/fav.png",
    logoBg: "#ffffff",
    cardImg: "https://primecaredentalclinics.com/images/logo.png",
    cardBg: "#ffffff",
    img: "https://primecaredentalclinics.com/images/slider/slide-1.jpg",
    imgs: ["https://primecaredentalclinics.com/images/slider/slide-1.jpg"],
    contact: { website: "https://primecaredentalclinics.com/" },
  },
  {
    id: "disc_kampala_vets",
    n: "Kampala Veterinary Surgery",
    c: "Services",
    e: "🐾",
    loc: "Kololo, Kampala",
    hours: "",
    t: "Small-animal veterinary practice in Kampala offering pet consultations, vaccinations, surgery, grooming, and international pet travel.",
    logo: "https://kampalavets.com/logo.gif",
    logoBg: "#ffffff",
    cardImg: "https://kampalavets.com/logo.gif",
    cardBg: "#ffffff",
    img: "https://kampalavets.com/images/Untitled-1.png",
    imgs: ["https://kampalavets.com/images/Untitled-1.png"],
    contact: { website: "https://kampalavets.com/" },
  },
  {
    id: "disc_motorcare",
    n: "Motorcare Uganda Service Centre",
    c: "Services",
    e: "🚗",
    loc: "Plot 95 Jinja Road, Kampala",
    hours: "",
    t: "Authorized Kampala vehicle service center providing scheduled maintenance, genuine parts replacement, and fleet servicing.",
    logo: "https://motorcareuganda.com/uploads/logo/logo.png",
    logoBg: "#ffffff",
    cardImg: "https://motorcareuganda.com/uploads/logo/logo.png",
    cardBg: "#ffffff",
    img: "https://motorcareuganda.com/uploads/home/hyundai.jpg",
    imgs: ["https://motorcareuganda.com/uploads/home/hyundai.jpg"],
    contact: { website: "https://motorcareuganda.com/" },
  },
  {
    id: "disc_positive_emotions",
    n: "Positive Emotions Fitness & Spa",
    c: "Services",
    e: "🏋️",
    loc: "Garden City Mall, Kampala",
    hours: "",
    t: "Central Kampala fitness club and spa inside Garden City offering personal training, group classes, sauna, and recovery massages.",
    logo: "https://positive-emotions-fitnessandspa.com/images/logo.png",
    logoBg: "#ffffff",
    cardImg: "https://positive-emotions-fitnessandspa.com/images/logo.png",
    cardBg: "#ffffff",
    img: "https://positive-emotions-fitnessandspa.com/images/og-image.jpg",
    imgs: ["https://positive-emotions-fitnessandspa.com/images/og-image.jpg"],
    contact: { website: "https://positive-emotions-fitnessandspa.com/" },
  },
  {
    id: "disc_calabash",
    n: "Calabash Spa & Salon",
    c: "Services",
    e: "💆",
    loc: "Munyonyo, Kampala",
    hours: "",
    t: "Full-service spa and hair salon in Munyonyo providing hair styling, manicures, pedicures, facials, and aromatherapy massages.",
    logo: "https://calabashspa.com/wp-content/uploads/2021/12/Calabash-spa-salon-logo-white-300x300.png",
    logoBg: "#0f0f12",
    cardImg: "https://calabashspa.com/wp-content/uploads/2023/01/Calabash-Spa-Salon-logo-white.svg",
    cardBg: "#0f0f12",
    img: "https://calabashspa.com/wp-content/uploads/2023/03/Calabash-Spa-salon-The-Lady-Within.jpg",
    imgs: ["https://calabashspa.com/wp-content/uploads/2023/03/Calabash-Spa-salon-The-Lady-Within.jpg"],
    contact: { website: "https://calabashspa.com/" },
  },
  // Hospitals, Clinics & Pharmacies
  {
    id: "disc_nakasero_hospital",
    n: "Nakasero Hospital",
    c: "Services",
    subType: "Hospital",
    e: "🏥",
    loc: "14A Akii-Bua Road, Nakasero, Kampala",
    hours: "Open 24 Hours",
    t: "Multi-specialty private hospital in Nakasero providing emergency care, surgery, cardiology, diagnostics, maternity, and specialist outpatient clinics.",
    logo: "https://nakaserohospital.com/wp-content/uploads/2026/04/cropped-nhl-logo-300x300.png",
    logoBg: "#ffffff",
    img: "https://nakaserohospital.com/wp-content/uploads/2026/05/image-2-1-768x480.jpg",
    imgs: ["https://nakaserohospital.com/wp-content/uploads/2026/05/image-2-1-768x480.jpg"],
    contact: { website: "https://nakaserohospital.com/" },
  },
  {
    id: "disc_case_hospital",
    n: "Case Hospital",
    c: "Services",
    subType: "Hospital",
    e: "🏥",
    loc: "Plot 69-71 Buganda Road, Kampala",
    hours: "Open 24 Hours",
    t: "Full-service medical centre and hospital on Buganda Road offering 24-hour emergency care, surgery, diagnostics, and pharmacy services.",
    logo: "https://www.caseclinic.org/assets/case-logo-official.png",
    logoBg: "#ffffff",
    img: "https://www.caseclinic.org/assets/case-clinic-doctor-patient-consultation.webp",
    imgs: ["https://www.caseclinic.org/assets/case-clinic-doctor-patient-consultation.webp"],
    contact: { website: "https://www.caseclinic.org/" },
  },
  {
    id: "disc_kampala_hospital",
    n: "Kampala Hospital",
    c: "Services",
    subType: "Hospital",
    e: "🏥",
    loc: "6C Makindu Close, Kololo, Kampala",
    hours: "Open 24 Hours",
    t: "Specialist private hospital in Kololo offering maternity, pediatrics, internal medicine, imaging, and surgical care.",
    logo: "https://kampalahospital.com/wp-content/uploads/2023/04/cropped-KHL-Site-icon-192x192.png",
    logoBg: "#ffffff",
    img: "https://kampalahospital.com/wp-content/uploads/2023/02/Specialists-4.jpg",
    imgs: ["https://kampalahospital.com/wp-content/uploads/2023/02/Specialists-4.jpg"],
    contact: { website: "https://kampalahospital.com/" },
  },
  {
    id: "disc_eye_care_centre",
    n: "Eye Care Centre Uganda",
    c: "Services",
    subType: "Clinic",
    e: "👓",
    loc: "Kampala Road & Acacia Mall, Kampala",
    hours: "Mon–Sat 8:30 AM – 6:30 PM",
    t: "Optical clinic and eyewear specialist operating since 1996, offering comprehensive eye exams, prescription lenses, and designer frames.",
    logo: "https://eyecareug.com/wp-content/uploads/2018/03/Eye-Care-Centre-logo-main-w-e1522141845487.png",
    logoBg: "#0f0f12",
    img: "https://eyecareug.com/wp-content/uploads/2024/09/Your-Best-Choice-for-Exceptional-Vision-and-Comprehensive-Eye-Care.-lr.png",
    imgs: ["https://eyecareug.com/wp-content/uploads/2024/09/Your-Best-Choice-for-Exceptional-Vision-and-Comprehensive-Eye-Care.-lr.png"],
    contact: { website: "https://eyecareug.com/" },
  },
  {
    id: "disc_goodlife_pharmacy",
    n: "Goodlife Pharmacy",
    c: "Shops",
    subType: "Pharmacy",
    e: "💊",
    loc: "Kololo, Bugolobi & Entebbe, Kampala",
    hours: "Daily 8:00 AM – 10:00 PM",
    t: "Retail pharmacy chain across Kampala, Entebbe, and Jinja supplying prescription medicines, vitamins, skincare, and wellness essentials.",
    logo: "https://www.goodlife.co.ug/apple-touch-icon.png",
    logoBg: "#ffffff",
    logoPad: false,
    logoFit: "cover",
    img: "https://www.goodlife.co.ug/banners/dec-garnier-desktop.webp",
    imgs: ["https://www.goodlife.co.ug/banners/dec-garnier-desktop.webp"],
    contact: { website: "https://www.goodlife.co.ug/" },
  },
  {
    id: "disc_ecopharm_uganda",
    n: "Ecopharm Uganda",
    c: "Shops",
    subType: "Pharmacy",
    e: "💊",
    loc: "Kampala & Wakiso, Uganda",
    hours: "Daily 8:00 AM – 10:00 PM",
    t: "Community pharmacy network dispensing genuine prescription medications, clinical consultations, baby care, and health supplements.",
    logo: "https://ecopharmug.com/wp-content/uploads/2024/11/Ecopharm_Logo_New_1__page-0001-removebg-preview.png",
    logoBg: "#ffffff",
    img: "https://i0.wp.com/ecopharmug.com/wp-content/uploads/2024/11/DSC1561-scaled.webp?resize=1536%2C1024&ssl=1",
    imgs: ["https://i0.wp.com/ecopharmug.com/wp-content/uploads/2024/11/DSC1561-scaled.webp?resize=1536%2C1024&ssl=1"],
    contact: { website: "https://ecopharmug.com/" },
  },
  // Schools, Universities & Training Institutes
  {
    id: "disc_greenhill_academy",
    n: "Greenhill Academy",
    c: "Services",
    subType: "School",
    e: "🎓",
    loc: "Mbogo Road, Kibuli & Buwaate, Kampala",
    hours: "Mon–Fri 7:30 AM – 5:00 PM",
    t: "Leading Kampala nursery, primary, and secondary school network offering national and international curricula across Kibuli and Buwaate campuses.",
    logo: "https://www.greenhillacademy.ac.ug/storage/logos/1794472773_site_logo.jpeg",
    logoBg: "#ffffff",
    img: "https://www.greenhillacademy.ac.ug/storage/heroes/hero-international.jpg",
    imgs: ["https://www.greenhillacademy.ac.ug/storage/heroes/hero-international.jpg"],
    contact: { website: "https://www.greenhillacademy.ac.ug/" },
  },
  {
    id: "disc_victoria_university",
    n: "Victoria University",
    c: "Services",
    subType: "University",
    e: "🎓",
    loc: "Victoria Towers, Jinja Road, Kampala",
    hours: "Mon–Sat 8:00 AM – 6:00 PM",
    t: "Chartered private university in central Kampala offering degree, diploma, and professional programs in business, computing, and health sciences.",
    logo: "https://vu.ac.ug/_nuxt/vu-logo-with-words.D9F_ScYN.png",
    logoBg: "#ffffff",
    img: "https://vu.ac.ug/_nuxt/discover.C5Bocn6e.png",
    imgs: ["https://vu.ac.ug/_nuxt/discover.C5Bocn6e.png"],
    contact: { website: "https://vu.ac.ug/" },
  },
  {
    id: "disc_limtai_driving",
    n: "Limtai Driving School",
    c: "Services",
    subType: "DrivingSchool",
    e: "🚘",
    loc: "Kamwokya & Kireka, Kampala",
    hours: "Mon–Sat 7:00 AM – 6:00 PM",
    t: "Kampala driving school offering manual and automatic driving instruction, defensive driving courses, and permit preparation.",
    logo: "https://limtaidrivingschool.com/assets/logo.png",
    logoBg: "#0f0f12",
    img: "https://limtaidrivingschool.com/assets/hero.jpg",
    imgs: ["https://limtaidrivingschool.com/assets/hero.jpg"],
    contact: { website: "https://limtaidrivingschool.com/" },
  },
  // Clubs & Bars
  {
    id: "disc_club_guvnor",
    n: "Club Guvnor",
    c: "Restaurants",
    subType: "ClubBar",
    e: "🪩",
    loc: "1st Street, Industrial Area, Kampala",
    hours: "Wed–Sun 8:00 PM – Late",
    t: "Premier Kampala nightclub and VIP lounge in the Industrial Area hosting resident DJs, live themed nights, and bottle service.",
    logo: "https://www.clubguvnorug.com/logo.png",
    logoBg: "#0f0f12",
    img: "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202026-07-06%20at%202.05.14%20PM-gVhRA7UmAwFTGeGhWKA4sfJUM2SnfB.jpeg",
    imgs: ["https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202026-07-06%20at%202.05.14%20PM-gVhRA7UmAwFTGeGhWKA4sfJUM2SnfB.jpeg"],
    contact: { website: "https://www.clubguvnorug.com/dashboard" },
  },
  {
    id: "disc_nomad_kampala",
    n: "Nomad Kampala",
    c: "Restaurants",
    subType: "ClubBar",
    e: "🍸",
    loc: "Bunga–Ggaba Road, Kampala",
    hours: "Wed–Sun 6:00 PM – Late",
    t: "Upscale Kampala nightclub and VIP lounge on Ggaba Road known for live guest performers, DJ sets, cocktails, and private table booths.",
    logo: "https://www.nomadkampala.com/images/nomad-logo-sm.png",
    logoBg: "#0f0f12",
    img: "https://www.nomadkampala.com/images/w/1920/hero/park-and-chill-green-venue.jpg.webp",
    imgs: ["https://www.nomadkampala.com/images/w/1920/hero/park-and-chill-green-venue.jpg.webp"],
    contact: { website: "https://www.nomadkampala.com/" },
  },
  {
    id: "disc_bushpig_kampala",
    n: "The Bushpig Kampala",
    c: "Restaurants",
    subType: "ClubBar",
    e: "🍻",
    loc: "31 Acacia Avenue, Kololo, Kampala",
    hours: "Daily 7:30 AM – Midnight",
    t: "Popular Kololo hangout bar, garden terrace, and lodge serving cold beers, cocktails, gourmet burgers, and lively evening socials.",
    logo: "https://i0.wp.com/www.bushpigkampala.com/wp-content/uploads/2022/10/cropped-Logo-New.png?fit=192%2C192&ssl=1",
    logoBg: "#ffffff",
    logoPad: false,
    logoFit: "cover",
    img: "https://i0.wp.com/www.bushpigkampala.com/wp-content/uploads/2022/10/bush-pig-backpackers-moh-latif-photography-3-13-Large.jpeg?resize=768%2C512&ssl=1",
    imgs: ["https://i0.wp.com/www.bushpigkampala.com/wp-content/uploads/2022/10/bush-pig-backpackers-moh-latif-photography-3-13-Large.jpeg?resize=768%2C512&ssl=1"],
    contact: { website: "https://www.bushpigkampala.com/" },
  },
  // Boutiques & Clothing Shops
  {
    id: "disc_the_looks_bespoke",
    n: "The Looks Bespoke",
    c: "Boutiques",
    subType: "Boutique",
    e: "🤵",
    loc: "Nsambya, Kampala",
    hours: "Mon–Sat 9:00 AM – 7:00 PM",
    t: "Kampala bespoke tailoring house crafting made-to-measure suits, tuxedos, kaftans, and custom groom and Kwanjula attire since 2014.",
    logo: "https://www.thelooksbespoke.com/assets/logo.png",
    logoBg: "#ffffff",
    img: "https://www.thelooksbespoke.com/assets/_v/site/suit-14-800.webp",
    imgs: ["https://www.thelooksbespoke.com/assets/_v/site/suit-14-800.webp"],
    contact: { website: "https://www.thelooksbespoke.com/" },
  },
  {
    id: "disc_yimba_fashions",
    n: "Yimba Fashions",
    c: "Boutiques",
    subType: "Boutique",
    e: "🧵",
    loc: "Kampala, Uganda",
    hours: "Mon–Sat 9:00 AM – 6:30 PM",
    t: "Ugandan fashion studio creating custom-tailored kitenge and African-print garments for women, men, and children.",
    logo: "https://yimbafashions.com/wp-content/uploads/2020/02/yimba-logo-website.png",
    logoBg: "#ffffff",
    img: "https://yimbafashions.com/wp-content/uploads/2020/02/yimbafashionshorizontal000.jpg",
    imgs: ["https://yimbafashions.com/wp-content/uploads/2020/02/yimbafashionshorizontal000.jpg"],
    contact: { website: "https://yimbafashions.com/" },
  },
  {
    id: "disc_igc_fashion",
    n: "IGC Fashion",
    c: "Boutiques",
    subType: "Boutique",
    e: "👗",
    loc: "Kampala, Uganda",
    hours: "Mon–Sat 9:00 AM – 6:00 PM",
    t: "Contemporary Ugandan fashion label crafting sustainable barkcloth and indigenous textile womenswear and statement collections.",
    logo: "https://www.igcfashion.africa/_next/image/?url=%2Fimages%2Figc-logo-white.PNG&w=256&q=90",
    logoBg: "#0f0f12",
    img: "https://www.igcfashion.africa/_next/image/?url=https%3A%2F%2Fa.storyblok.com%2Ff%2F300256%2F3553x4441%2F5891b2a06d%2Figc-fashion-barkcloth-sustainable-african-high-fashion-uganda-upcycling-indigenous-materials-2.jpg&w=1920&q=100",
    imgs: ["https://www.igcfashion.africa/_next/image/?url=https%3A%2F%2Fa.storyblok.com%2Ff%2F300256%2F3553x4441%2F5891b2a06d%2Figc-fashion-barkcloth-sustainable-african-high-fashion-uganda-upcycling-indigenous-materials-2.jpg&w=1920&q=100"],
    contact: { website: "https://www.igcfashion.africa/" },
  },
  {
    id: "disc_kwesh_uganda",
    n: "Kwesh Uganda",
    c: "Boutiques",
    subType: "Boutique",
    e: "👚",
    loc: "Kampala, Uganda",
    hours: "Mon–Sat 9:00 AM – 6:30 PM",
    t: "Kampala clothing label designing and ethically producing modern everyday womenswear sets, dresses, and resort wear.",
    logo: "https://static.wixstatic.com/media/90df0f_34885df05a9c487389d4f5909e94b5d6~mv2.png/v1/fill/w_320,h_160,al_c,q_90,usm_0.66_1.00_0.01,enc_avif,quality_auto/Kwesh%2520WEBpng_edited.png",
    logoBg: "#ffffff",
    img: "https://static.wixstatic.com/media/90df0f_4b0ea19505c64181acb38e472a2223ef~mv2.jpg/v1/fill/w_1280,h_744,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/90df0f_4b0ea19505c64181acb38e472a2223ef~mv2.jpg",
    imgs: ["https://static.wixstatic.com/media/90df0f_4b0ea19505c64181acb38e472a2223ef~mv2.jpg/v1/fill/w_1280,h_744,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/90df0f_4b0ea19505c64181acb38e472a2223ef~mv2.jpg"],
    contact: { website: "https://www.kwesh.ug/" },
  },
  // Furniture, Hardware, Electronics & Wholesale Shops
  {
    id: "disc_nina_interiors",
    n: "Nina Interiors",
    c: "Shops",
    subType: "FurnitureShop",
    e: "🛋️",
    loc: "Jinja Road & Ntinda, Kampala",
    hours: "Mon–Sat 9:00 AM – 6:30 PM",
    t: "Kampala home and office furniture showroom offering living room sofas, dining sets, office desks, lighting, and interior decor.",
    logo: "https://i0.wp.com/ninainteriors.co.ug/wp-content/uploads/2026/07/logo.png?resize=1536%2C444&ssl=1",
    logoBg: "#ffffff",
    img: "https://i0.wp.com/ninainteriors.co.ug/wp-content/uploads/2026/10/endofyear1-1.webp?ssl=1",
    imgs: ["https://i0.wp.com/ninainteriors.co.ug/wp-content/uploads/2026/10/endofyear1-1.webp?ssl=1"],
    contact: { website: "https://ninainteriors.co.ug/" },
  },
  {
    id: "disc_buildmax_hardware",
    n: "Buildmax Hardware",
    c: "Shops",
    subType: "HardwareShop",
    e: "🔨",
    loc: "Kampala, Uganda",
    hours: "Mon–Sat 8:00 AM – 6:00 PM",
    t: "Hardware store supplying power tools, electrical fittings, fencing wire, plumbing supplies, and construction equipment across Uganda.",
    logo: "https://buildmaxhardware.com/img/lo.png",
    logoBg: "#ffffff",
    img: "https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=1200&q=80",
    imgs: ["https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=1200&q=80"],
    contact: { website: "https://buildmaxhardware.com/" },
  },
  {
    id: "disc_tile_centre",
    n: "Tile Centre Limited",
    c: "Shops",
    subType: "HardwareShop",
    e: "🧱",
    loc: "6th Street, Industrial Area, Kampala",
    hours: "Mon–Sat 8:30 AM – 5:30 PM",
    t: "Leading Kampala showroom and wholesaler for ceramic and porcelain tiles, sanitaryware, bathroom vanities, and adhesives.",
    logo: "https://tilecentre.co.ug/wp-content/uploads/2025/02/Tiles-Centre-Uganda-Logo.png",
    logoBg: "#0f0f12",
    img: "https://tilecentre.co.ug/wp-content/uploads/brizy/imgs/Buy-tiles-in-Uganda04-1071x803x0x0x1071x803x1739971888.jpg",
    imgs: ["https://tilecentre.co.ug/wp-content/uploads/brizy/imgs/Buy-tiles-in-Uganda04-1071x803x0x0x1071x803x1739971888.jpg"],
    contact: { website: "https://tilecentre.co.ug/" },
  },
  {
    id: "disc_roofings_group",
    n: "Roofings Group",
    c: "Shops",
    subType: "Wholesale",
    e: "🏗️",
    loc: "Plot 126 Lubowa, Entebbe Road & Namanve, Kampala",
    hours: "Mon–Sat 8:00 AM – 5:00 PM",
    t: "Uganda's largest steel and construction manufacturer and wholesale supplier of roofing sheets, rebar, wire products, and pipes.",
    logo: "https://www.roofingsgroup.com/media/logo/stores/1/roofing.png",
    logoBg: "#0f0f12",
    img: "https://www.roofingsgroup.com/media/.renditions/wysiwyg/roofing-ltd.png",
    imgs: ["https://www.roofingsgroup.com/media/.renditions/wysiwyg/roofing-ltd.png"],
    contact: { website: "https://www.roofingsgroup.com/" },
  },
  {
    id: "disc_zzimba_online",
    n: "Zzimba Online",
    c: "Shops",
    subType: "Wholesale",
    e: "🧱",
    loc: "Kampala, Uganda",
    hours: "Mon–Sat 8:00 AM – 6:00 PM",
    t: "Bulk building materials supplier connecting homeowners and contractors with wholesale cement, steel, timber, and hardware depots.",
    logo: "https://zzimbaonline.com/site/images/logo.png",
    logoBg: "#ffffff",
    img: "https://res.cloudinary.com/at6khwze/image/upload/v1793893104/editly-cms/20261105-153820-1793893100-550472-construction-marketplace-carouse-zzimba.jpg",
    imgs: ["https://res.cloudinary.com/at6khwze/image/upload/v1793893104/editly-cms/20261105-153820-1793893100-550472-construction-marketplace-carouse-zzimba.jpg"],
    contact: { website: "https://zzimbaonline.com/" },
  },
  // Wholesale Grocery & Bakery
  {
    id: "disc_kikuubo_suppliers",
    n: "Kikuubo Suppliers Uganda",
    c: "Supermarkets",
    subType: "Wholesale",
    e: "📦",
    loc: "Kikuubo, Central Kampala",
    hours: "Mon–Sat 8:00 AM – 7:00 PM",
    t: "Kampala wholesale and bulk household grocery supplier offering packaged foods, beverages, cooking essentials, and cleaning goods.",
    logo: "https://kikuubosuppliersug.com/image/logo.webp",
    logoBg: "#ffffff",
    img: "https://kikuubosuppliersug.com/image/combos/breakfast-combo-640.webp",
    imgs: ["https://kikuubosuppliersug.com/image/combos/breakfast-combo-640.webp"],
    contact: { website: "https://kikuubosuppliersug.com/" },
  },
  {
    id: "disc_ntake_bakery",
    n: "Ntake Bakery",
    c: "Bakeries",
    subType: "Bakery",
    e: "🍞",
    loc: "Nalukolongo Industrial Area, Kampala",
    hours: "Daily 6:00 AM – 9:00 PM",
    t: "Ugandan bakery and grain miller in Nalukolongo producing fresh sliced bread, buns, pizzas, confectionery, and fortified wheat flour.",
    logo: "https://static.wixstatic.com/media/fc7e0b_fc8f1bc146fd4be29199c1c461cd756a~mv2.png/v1/fill/w_240,h_206,al_c,q_90,usm_0.66_1.00_0.01,enc_avif,quality_auto/New%20Logo.png",
    logoBg: "#ffffff",
    img: "https://static.wixstatic.com/media/fc7e0b_7cd59c8dc9c742da95a6b1327c89207e~mv2.jpg/v1/fill/w_1280,h_600,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/fc7e0b_7cd59c8dc9c742da95a6b1327c89207e~mv2.jpg",
    imgs: ["https://static.wixstatic.com/media/fc7e0b_7cd59c8dc9c742da95a6b1327c89207e~mv2.jpg/v1/fill/w_1280,h_600,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/fc7e0b_7cd59c8dc9c742da95a6b1327c89207e~mv2.jpg"],
    contact: { website: "https://www.ntakegroup.co/" },
  },
  // Repair Shops (Auto, Tyres, Phones, Laptops) & Laundries / Wellness / Catering
  {
    id: "disc_wamuco_motors",
    n: "Wamuco Motors (U) Ltd",
    c: "Services",
    subType: "Repair",
    e: "🔧",
    loc: "6th Street, Industrial Area, Kampala",
    hours: "Mon–Sat 8:00 AM – 5:30 PM",
    t: "Established Kampala automotive repair workshop offering routine vehicle servicing, panel beating, computerized diagnostics, and alignment.",
    logo: "https://www.wamuco.co.ug/images/demo/footer-logo.png",
    logoBg: "#0f0f12",
    img: "https://www.wamuco.co.ug/images/demo/slider/bg4.jpg",
    imgs: ["https://www.wamuco.co.ug/images/demo/slider/bg4.jpg"],
    contact: { website: "https://www.wamuco.co.ug/" },
  },
  {
    id: "disc_sline_motors",
    n: "S-Line Motors Uganda",
    c: "Services",
    subType: "Repair",
    e: "🔧",
    loc: "Kampala, Uganda",
    hours: "Mon–Sat 8:00 AM – 6:00 PM",
    t: "Specialized auto repair and diagnostic garage servicing Volkswagen, Audi, and European passenger vehicles across Kampala.",
    logo: "https://slinemotors.co.ug/img/logos/logo1.png",
    logoBg: "#ffffff",
    img: "https://slinemotors.co.ug/img/IMG_4633.jpg",
    imgs: ["https://slinemotors.co.ug/img/IMG_4633.jpg"],
    contact: { website: "https://slinemotors.co.ug/" },
  },
  {
    id: "disc_tyre_express",
    n: "Tyre Express Uganda",
    c: "Services",
    subType: "Repair",
    e: "🛞",
    loc: "Kampala, Uganda",
    hours: "Mon–Sat 8:00 AM – 6:00 PM",
    t: "Automotive tyre and service centre providing new passenger, SUV, and commercial tyres, wheel balancing, and 3D alignment.",
    logo: "https://tyreexpressuganda.com/wp-content/uploads/2025/10/tyre-express-logo.jpg",
    logoBg: "#ffffff",
    img: "https://tyreexpressuganda.com/wp-content/uploads/2026/07/tyreexpress.webp",
    imgs: ["https://tyreexpressuganda.com/wp-content/uploads/2026/07/tyreexpress.webp"],
    contact: { website: "https://tyreexpressuganda.com/" },
  },
  {
    id: "disc_iphone_doctor",
    n: "iPhone Doctor UG",
    c: "Services",
    subType: "Repair",
    e: "📱",
    loc: "Kampala, Uganda",
    hours: "Mon–Sat 9:00 AM – 7:00 PM",
    t: "Smartphone repair workshop in Kampala specializing in screen replacements, batteries, back glass repairs, and board-level diagnostics.",
    logo: "https://iphonedoctorug.com/logo-light.png",
    logoBg: "#ffffff",
    img: "https://iphonedoctorug.com/hero-photo-backglass-1-1100.avif?v=20261127e",
    imgs: ["https://iphonedoctorug.com/hero-photo-backglass-1-1100.avif?v=20261127e"],
    contact: { website: "https://iphonedoctorug.com/" },
  },
  {
    id: "disc_fix_it_uganda",
    n: "Fix It Uganda",
    c: "Services",
    subType: "Repair",
    e: "📱",
    loc: "Kampala, Uganda",
    hours: "Mon–Sat 9:00 AM – 7:30 PM",
    t: "Kampala mobile phone repair hub and smartphone store offering screen repairs, device trade-ins, and warranty replacements.",
    logo: "https://fixitug.com/favicon.png",
    logoBg: "#ffffff",
    logoPad: false,
    logoFit: "cover",
    img: "https://fixitug.com/i18/lineup.jpg",
    imgs: ["https://fixitug.com/i18/lineup.jpg"],
    contact: { website: "https://fixitug.com/" },
  },
  {
    id: "disc_imaraedge_ict",
    n: "ImaraEdge ICT",
    c: "Services",
    subType: "Repair",
    e: "💻",
    loc: "Kampala, Uganda",
    hours: "Mon–Sat 8:30 AM – 6:00 PM",
    t: "Kampala IT support and computer repair workshop providing laptop servicing, data recovery, networking, and office hardware maintenance.",
    logo: "https://www.imaraedge.com/wp-content/uploads/2026/11/imaraedge-imaraedge-logo-white.png",
    logoBg: "#0f0f12",
    img: "https://www.imaraedge.com/wp-content/uploads/2026/11/imaraedge-about-1536x1229.jpg",
    imgs: ["https://www.imaraedge.com/wp-content/uploads/2026/11/imaraedge-about-1536x1229.jpg"],
    contact: { website: "https://www.imaraedge.com/" },
  },
  {
    id: "disc_spotclean",
    n: "Spotclean Drycleaners",
    c: "Services",
    subType: "Laundry",
    e: "👔",
    loc: "Kololo, Bugolobi & Entebbe, Kampala",
    hours: "Mon–Sat 8:00 AM – 7:00 PM",
    t: "Professional dry cleaning and garment care chain across Kampala and Entebbe handling suits, wedding gowns, curtains, and express laundry.",
    logo: "https://spotclean.co.ug/wp-content/uploads/2024/02/spotclean-logo.png",
    logoBg: "#ffffff",
    img: "https://spotclean.co.ug/wp-content/uploads/2021/02/looking-sharp-all-year-round-spotclean-notice-the-difference.webp",
    imgs: ["https://spotclean.co.ug/wp-content/uploads/2021/02/looking-sharp-all-year-round-spotclean-notice-the-difference.webp"],
    contact: { website: "https://spotclean.co.ug/" },
  },
  {
    id: "disc_washout_drycleaners",
    n: "Washout Dry Cleaners",
    c: "Services",
    subType: "Laundry",
    e: "🧺",
    loc: "Naguru, Kampala",
    hours: "Mon–Sat 8:00 AM – 7:00 PM",
    t: "Naguru laundry and dry cleaning service offering steam pressing, stain removal, duvet washing, and doorstep pickup across Kampala.",
    logo: "https://www.washoutug.com/assets/img/logo/logo.png",
    logoBg: "#ffffff",
    img: "https://www.washoutug.com/assets/img/gallery/carousel-2.jpg",
    imgs: ["https://www.washoutug.com/assets/img/gallery/carousel-2.jpg"],
    contact: { website: "https://www.washoutug.com/" },
  },
  {
    id: "disc_spamania_wellness",
    n: "SpaMania Wellness Center",
    c: "Services",
    subType: "Spa",
    e: "💆",
    loc: "Ntinda & Kira, Kampala",
    hours: "Daily 9:00 AM – 9:00 PM",
    t: "Wellness spa in Ntinda and Kira offering deep-tissue massages, hot stone therapy, jacuzzis, facials, and body treatments.",
    logo: "https://spamaniawellness.com/img/icon%202/spaaaaa_welllnes-removebg-preview.png",
    logoBg: "#ffffff",
    img: "https://spamaniawellness.com/img/Hot%20Stone.jpg",
    imgs: ["https://spamaniawellness.com/img/Hot%20Stone.jpg"],
    contact: { website: "https://spamaniawellness.com/" },
  },
  {
    id: "disc_sas_best_foods",
    n: "SAS Best Foods Catering",
    c: "Services",
    subType: "Catering",
    e: "🍱",
    loc: "Kampala, Uganda",
    hours: "Daily 7:00 AM – 9:00 PM",
    t: "Corporate and event catering business in Kampala delivering wedding banquets, office lunches, buffet setups, and hospitality staffing.",
    logo: "https://sasbestfoods.com/brand/logo-mark.webp",
    logoBg: "#ffffff",
    img: "https://sasbestfoods.com/media/og-image.jpg",
    imgs: ["https://sasbestfoods.com/media/og-image.jpg"],
    contact: { website: "https://sasbestfoods.com/" },
  },
];

const EXCLUDED_BOOKINGS_DISCOVER_IDS = new Set([
  "disc_res_cafe_reze",
  "disc_hotel_the_boma_hotel_entebbe",
  "disc_hotel_mweya_safari_lodge",
  "disc_hotel_ivys_hotel",
  "disc_acc_speke_apartments_wampewo",
  "disc_acc_entebbe_backpackers",
  "disc_srv_kamed_security_u_ltd",
  "disc_tr_semuliki_national_park",
  "disc_tr_bwindi_impenetrable_national_park",
  "disc_tr_rwenzori_mountains_national_park",
  "disc_tr_murchison_falls_national_park",
  "disc_tr_kibale_forest_national_park",
  "disc_tr_queen_elizabeth_national_park",
  "disc_tr_kidepo_valley_national_park",
  "disc_tr_mgahinga_gorilla_national_park",
  "disc_tr_mount_elgon_national_park",
  "disc_tr_uganda_martyrs_catholic_shrine_namugongo",
  "disc_veh_toyota_land_cruiser_prado_tx",
  "disc_veh_toyota_ipsum_mpv",
  "disc_veh_toyota_land_cruiser_tz",
  "disc_veh_self_drive_uganda_toyota_rav4_4x4",
]);

const VERIFIED_COVER_OVERRIDES = {
  disc_hotel_emin_pasha_hotel_spa: [
    "https://eminpasha.com/_next/static/media/nightview1.2qo_du0kbm-or.webp",
  ],
  disc_acc_kasalina_gardens: [
    "https://kasalinagardens.com/wp-content/uploads/2025/08/image-33.jpg",
  ],
  disc_srv_nakasero_hospital: [
    "https://nakaserohospital.com/wp-content/uploads/2026/05/image-2-1-768x480.jpg",
  ],
  disc_tr_jinja_source_of_the_nile_trip: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/Crossing_River_Nile.jpg/1280px-Crossing_River_Nile.jpg",
  ],
  disc_tr_adrift_uganda_nile_white_water_rafting: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5f/RAFTING_ON_THE_SOURCE_OF_THE_NILE_02.jpg/1280px-RAFTING_ON_THE_SOURCE_OF_THE_NILE_02.jpg",
  ],
  disc_tr_gorilla_trekking_uganda_primate_safaris: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6b/A_Mountain_gorilla_%28Gorilla_beringei_beringei%29_in_Bwindi_Impenetrable_02.jpg/1280px-A_Mountain_gorilla_%28Gorilla_beringei_beringei%29_in_Bwindi_Impenetrable_02.jpg",
  ],
  disc_tr_uganda_gorilla_wildlife_safari: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Bwindi_Impenetrable_National_Park-112393.jpg/1280px-Bwindi_Impenetrable_National_Park-112393.jpg",
  ],
  disc_tr_achieve_global_safaris_uganda_tours: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/81/1972-1-6_Uganda_-_Murchison_Falls_National_Park_-_Murchison_Falls_dia_2.jpg/1280px-1972-1-6_Uganda_-_Murchison_Falls_National_Park_-_Murchison_Falls_dia_2.jpg",
  ],
  disc_tr_uganda_wildlife_authority_national_parks: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bb/Murchison_Falls_-_by_Boschlech.jpg/1280px-Murchison_Falls_-_by_Boschlech.jpg",
  ],
};

// Hosts verified in live HTTP audit to return TLS failures, CAPTCHA/bot walls, 403/404, or HTML instead of image bytes.
const UNREACHABLE_DISCOVER_IDS = new Set([
  "disc_quality_cuts",
  "disc_kikuubo_suppliers",
  "disc_fresh_cuts",
  "disc_veh_avis_car_rental_suv_fleet",
  "disc_online_supermarket",
  "disc_baoli",
  "disc_hotel_emin_pasha_hotel_spa",
  "disc_karveli",
  "disc_cafe_pap",
  "disc_wildwaters",
  "disc_yimba_fashions",
  "disc_kitman_uganda",
  "disc_acc_gately_inn_entebbe",
  "disc_res_java_house",
  "disc_wamuco_motors",
  "disc_hotel_hotel_number_5_entebbe",
  "disc_eye_care_centre",
  "disc_banana_bar",
  "disc_latitude0",
  "disc_res_middle_east_restaurant_uganda",
  "disc_sline_motors",
  "disc_veh_entebbe_car_hire",
  "disc_nomad_kampala",
  "disc_res_java_house_kampala",
  "disc_hickory",
  "disc_veh_self_drive_uganda_toyota_hilux_4x4",
  "disc_res_the_roots_restaurant",
  "disc_imaraedge_ict",
  "disc_fairway",
  "disc_piato",
  "disc_car_rental_uganda",
  "disc_pan_dental",
  "disc_hotel_imperial_golf_view_hotel",
  "disc_acc_malakai_eco_lodge",
  "disc_acc_papyrus_guesthouse_entebbe",
  "disc_the_lawns",
  "disc_srv_victoria_school_of_motoring",
  "disc_tyre_express",
  "disc_hotel_nile_safari_lodge",
  "disc_hotel_golf_course_hotel",
  "disc_acc_crystal_apartments_entebbe",
  "disc_veh_car_rental_uganda_entebbe_fleet",
  "disc_srv_ultimate_security_ltd",
  "disc_veh_rooftop_tent_land_cruiser_v8_4x4_uganda",
  "disc_hotel_sienna_beach_hotel_entebbe",
]);

function isVerifiedOfficialCoverUrl(u) {
  if (typeof u !== "string") return false;
  const s = u.trim();
  if (!s) return false;
  if (/icon-maskable-512|unsplash\.com|pexels\.com|pixabay\.com/i.test(s)) return false;
  return true;
}

function isVerifiedOfficialLogoUrl(u) {
  if (typeof u !== "string") return false;
  const s = u.trim();
  if (!s) return false;
  if (/icon-maskable-512|unsplash\.com|pexels\.com|pixabay\.com/i.test(s)) return false;
  return /^https?:\/\//i.test(s) || s.startsWith("/assets/") || s.startsWith("images/");
}

function inferSubType(item) {
  if (item && item.subType) return String(item.subType);
  const c = String((item && item.c) || "Shops");
  const text = `${(item && item.n) || ""} ${(item && item.t) || ""}`.toLowerCase();
  if (c === "Services") {
    if (/hospital/.test(text)) return "Hospital";
    if (/dental|vet|clinic|optical|eye/.test(text)) return "Clinic";
    if (/university|college/.test(text)) return "University";
    if (/driving|motoring/.test(text)) return "DrivingSchool";
    if (/school|academy/.test(text)) return "School";
    if (/repair|service center|service centre|motors|tyre|fridge|phone|laptop/.test(text)) return "Repair";
    if (/dry clean|laundry/.test(text)) return "Laundry";
    if (/spa|salon|fitness|gym/.test(text)) return "Spa";
    if (/catering/.test(text)) return "Catering";
    return "Services";
  }
  if (c === "Restaurants") {
    if (/club|nightclub|lounge|bar|pub/.test(text)) return "ClubBar";
    if (/coffee|cafe|café/.test(text)) return "Cafe";
    return "Restaurant";
  }
  if (c === "Shops") {
    if (/pharmacy/.test(text)) return "Pharmacy";
    if (/wholesale|steel|building material/.test(text)) return "Wholesale";
    if (/hardware|tile/.test(text)) return "HardwareShop";
    if (/furniture|interior/.test(text)) return "FurnitureShop";
    if (/electronic|appliance|store/.test(text)) return "ElectronicsShop";
    if (/sport|kit|jersey/.test(text)) return "SportsShop";
    return "Shops";
  }
  if (c === "Supermarkets") {
    if (/wholesale|kikuubo/.test(text)) return "Wholesale";
    return "Supermarket";
  }
  return c;
}

export function getBookingsDiscoverBusinesses() {
  const list = [];
  const seen = new Set();

  function add(item) {
    if (!item || !item.id || EXCLUDED_BOOKINGS_DISCOVER_IDS.has(item.id)) return;
    const overrideImgs = VERIFIED_COVER_OVERRIDES[item.id];
    if (overrideImgs && overrideImgs.length) {
      item = { ...item, img: overrideImgs[0], imgs: overrideImgs.slice() };
    }
    if (!isVerifiedOfficialCoverUrl(item.img)) return;
    const nk = normKey(item.n);
    if (!nk || seen.has(nk)) return;
    seen.add(nk);
    list.push(item);
  }

  // Verified Official Restaurants from bookingsProvider
  if (Array.isArray(VERIFIED_OFFICIAL_RESTAURANTS)) {
    for (const r of VERIFIED_OFFICIAL_RESTAURANTS) {
      if (!r || !r.name) continue;
      const validImgs = Array.isArray(r.images) ? r.images.filter((u) => typeof u === "string" && u.trim()) : [];
      if (!validImgs.length) continue;
      add({
        id: `disc_res_${normKey(r.name)}`,
        n: String(r.name).trim(),
        c: "Restaurants",
        e: r.icon || "🍽️",
        loc: String(r.destination || "Kampala, Uganda").trim(),
        hours: String(r.hours || "Daily 7:00 AM – 11:00 PM").trim(),
        t: String(r.desc || "Verified restaurant serving fresh dining and specialty cuisine.").trim(),
        logo: "",
        cardImg: "",
        img: validImgs[0],
        imgs: validImgs,
        contact: { website: r.bookingUrl || "" },
        real: true,
      });
    }
  }

  // Verified Uganda Hotels & Lodges from bookingsProvider
  if (Array.isArray(VERIFIED_UGANDA_HOTELS)) {
    for (const h of VERIFIED_UGANDA_HOTELS) {
      if (!h || !h.name) continue;
      const validImgs = Array.isArray(h.images) ? h.images.filter((u) => typeof u === "string" && u.trim()) : [];
      if (!validImgs.length) continue;
      add({
        id: `disc_hotel_${normKey(h.name)}`,
        n: String(h.name).trim(),
        c: "Resorts",
        e: "🏨",
        loc: String(h.destination || "Uganda").trim(),
        hours: "24/7 Guest Hospitality",
        t: String(h.desc || "Verified hotel and resort offering premium hospitality, dining, and accommodations.").trim(),
        logo: "",
        cardImg: "",
        img: validImgs[0],
        imgs: validImgs,
        contact: { website: h.bookingUrl || "" },
        real: true,
      });
    }
  }

  // Verified Accommodation & Serviced Residences from bookingsProvider
  if (Array.isArray(VERIFIED_UGANDA_ACCOMMODATION_RENTALS)) {
    for (const a of VERIFIED_UGANDA_ACCOMMODATION_RENTALS) {
      if (!a || !a.name) continue;
      const validImgs = Array.isArray(a.images) ? a.images.filter((u) => typeof u === "string" && u.trim()) : [];
      if (!validImgs.length) continue;
      add({
        id: `disc_acc_${normKey(a.name)}`,
        n: String(a.name).trim(),
        c: "Resorts",
        e: "🏡",
        loc: String(a.destination || a.location || "Kampala, Uganda").trim(),
        hours: "Guest Services & Daily Rentals",
        t: String(a.desc || "Serviced residences, cottages, and vacation apartments across Uganda.").trim(),
        logo: "",
        cardImg: "",
        img: validImgs[0],
        imgs: validImgs,
        contact: { website: a.bookingUrl || "" },
        real: true,
      });
    }
  }

  // Verified Vehicle Rentals & 4x4 Safaris from bookingsProvider
  if (Array.isArray(VERIFIED_UGANDA_VEHICLE_RENTALS)) {
    for (const v of VERIFIED_UGANDA_VEHICLE_RENTALS) {
      if (!v || !v.name) continue;
      const validImgs = Array.isArray(v.images) ? v.images.filter((u) => typeof u === "string" && u.trim()) : [];
      if (!validImgs.length) continue;
      add({
        id: `disc_veh_${normKey(v.name)}`,
        n: String(v.name).trim(),
        c: "Services",
        e: "🚙",
        loc: String(v.destination || v.location || "Kampala, Uganda").trim(),
        hours: "Daily Vehicle Rental & Chauffeur",
        t: String(v.desc || "Verified 4x4 car hire, airport transfers, and self-drive safari vehicles in Uganda.").trim(),
        logo: "",
        cardImg: "",
        img: validImgs[0],
        imgs: validImgs,
        contact: { website: v.bookingUrl || "" },
        real: true,
      });
    }
  }

  // Verified Healthcare, Wellness & Essential Services from bookingsProvider
  if (Array.isArray(VERIFIED_UGANDA_SERVICES)) {
    for (const s of VERIFIED_UGANDA_SERVICES) {
      if (!s || !s.name) continue;
      const validImgs = Array.isArray(s.images) ? s.images.filter((u) => typeof u === "string" && u.trim()) : [];
      if (!validImgs.length) continue;
      add({
        id: `disc_srv_${normKey(s.name)}`,
        n: String(s.name).trim(),
        c: "Services",
        e: s.icon || "🩺",
        loc: String(s.destination || "Kampala, Uganda").trim(),
        hours: "Daily Professional Services",
        t: String(s.desc || "Verified medical, wellness, auto, and community service providers.").trim(),
        logo: "",
        cardImg: "",
        img: validImgs[0],
        imgs: validImgs,
        contact: { website: s.bookingUrl || "" },
        real: true,
      });
    }
  }

  // Verified Safaris, Expeditions & Tourism from bookingsProvider
  if (Array.isArray(VERIFIED_UGANDA_TRIPS)) {
    for (const t of VERIFIED_UGANDA_TRIPS) {
      if (!t || !t.name) continue;
      const validImgs = Array.isArray(t.images) ? t.images.filter((u) => typeof u === "string" && u.trim()) : [];
      if (!validImgs.length) continue;
      add({
        id: `disc_tr_${normKey(t.name)}`,
        n: String(t.name).trim(),
        c: "Resorts",
        e: "🌍",
        loc: String(t.location || "Uganda").trim(),
        hours: "Guided Tours & Safaris",
        t: String(t.desc || "Verified safari expeditions, adventure tours, and nature destinations in Uganda.").trim(),
        logo: "",
        cardImg: "",
        img: validImgs[0],
        imgs: validImgs,
        contact: { website: t.bookingUrl || "" },
        real: true,
      });
    }
  }

  // Car Rental Uganda
  add({
    id: "disc_car_rental_uganda",
    n: "Car Rental Uganda",
    c: "Services",
    e: "🚗",
    loc: "Plot 18 Entebbe Road, Kampala, Uganda",
    hours: "Mon–Sat 8:00 AM – 7:00 PM",
    t: "Kampala 4x4 car rental company providing self-drive and chauffeur safari Land Cruisers, minivans, and airport transfers.",
    logo: "",
    cardImg: "",
    img: "https://www.carrentaluganda.com/wp-content/uploads/2024/05/toyota-land-cruiser-tx-1200x550.jpg",
    imgs: [
      "https://www.carrentaluganda.com/wp-content/uploads/2024/05/toyota-land-cruiser-tx-1200x550.jpg",
      "https://www.carrentaluganda.com/wp-content/uploads/2023/11/Toyota-Ipsum.jpg",
      "https://www.carrentaluganda.com/wp-content/uploads/2023/11/Land-cruiser-TZ.jpg",
    ],
    contact: { website: "https://www.carrentaluganda.com/" },
    real: true,
  });

  return list;
}

function parseDbImages(b) {
  const out = [];
  try {
    const parsed = JSON.parse(b.images || "[]");
    if (Array.isArray(parsed)) {
      for (const u of parsed) {
        if (typeof u === "string" && isVerifiedOfficialCoverUrl(u)) {
          out.push(u.trim());
        }
      }
    }
  } catch {}
  return out;
}

// business_posts.created_at is stored as epoch milliseconds; older rows may
// hold ISO strings. Both must be accepted: treating the number as a date string
// used to drop every registered business post from Discover.
function parseTimestamp(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v < 1e11 ? v * 1000 : v;
  const s = String(v == null ? "" : v).trim();
  if (!s) return 0;
  if (/^\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    return n < 1e11 ? n * 1000 : n;
  }
  const d = Date.parse(s);
  return Number.isFinite(d) ? d : 0;
}

function validLogo(u) {
  return (typeof u === "string" && u.trim() && !/icon-maskable-512/i.test(u)) ? u.trim() : "";
}

function imageIdentity(u) {
  return String(u || "").trim().replace(/[?#].*$/, "").toLowerCase();
}

// Every published photo post of every registered business (no age cut-off and
// no one-post-per-business cap: the ranking engine decides when a business may
// appear again). Posts hidden by moderation are left out.
async function fetchDbDiscoverPosts(env) {
  if (!env || !env.DB) return [];
  const cols = "bp.id, bp.business_id, bp.content, bp.image, bp.created_at, b.name, b.category, b.location, b.logo, b.phone, b.email";
  const tail = " ORDER BY bp.created_at DESC, bp.id DESC LIMIT 5000";
  let rows = [];
  try {
    const res = await env.DB.prepare(
      "SELECT " + cols + ", bp.moderation_status AS moderation_status FROM business_posts bp JOIN businesses b ON bp.business_id = b.id" + tail
    ).all();
    rows = (res && res.results) || [];
  } catch {
    try {
      const res = await env.DB.prepare(
        "SELECT " + cols + " FROM business_posts bp JOIN businesses b ON bp.business_id = b.id" + tail
      ).all();
      rows = (res && res.results) || [];
    } catch {
      return [];
    }
  }
  const out = [];
  for (const row of rows) {
    if (!row || !row.id || !row.business_id || !row.name) continue;
    const mod = String(row.moderation_status == null ? "active" : row.moderation_status).toLowerCase();
    if (mod && mod !== "active") continue;
    const image = typeof row.image === "string" ? row.image.trim() : "";
    if (!image || !isVerifiedOfficialCoverUrl(image)) continue;
    const logo = validLogo(row.logo);
    out.push({
      id: `disc_post_${row.id}`,
      postId: String(row.id),
      kind: "photo",
      registeredId: String(row.business_id),
      registered: true,
      n: String(row.name).trim(),
      c: mapCategory(row.category),
      e: "🏪",
      loc: String(row.location || "").trim(),
      hours: "",
      t: String(row.content || "").trim(),
      logo,
      cardImg: logo,
      img: image,
      imgs: [image],
      noCard: true,
      real: true,
      createdAt: parseTimestamp(row.created_at),
      contact: {
        phone: row.phone ? String(row.phone).trim() : "",
        email: row.email ? String(row.email).trim() : "",
      },
    });
  }
  return out;
}

// Video posts published by registered businesses.
async function fetchDbDiscoverBusinessVideos(env, origin) {
  if (!env || !env.DB) return [];
  try {
    const pool = await getActiveDiscoverVideoPool(env, { origin: origin || "" });
    return (pool || []).filter((v) => v && v.id && v.procinityBusinessId && v.videoUrl);
  } catch {
    return [];
  }
}

// Active non-registered Discover videos (creator_personal, peertube,
// wikimedia_commons, etc.) so the backend feed engine is the single
// authoritative source for video distribution and Admin Algorithm overrides.
// Checks table existence first so minimal/isolated test DBs are not mutated.
async function fetchDbDiscoverFeedVideos(env, origin) {
  if (!env || !env.DB) return [];
  try {
    const check = await env.DB.prepare(
      "SELECT 1 AS ok FROM discover_videos WHERE status='active' LIMIT 1"
    ).all();
    if (!check || !Array.isArray(check.results) || !check.results.length) return [];
    const pool = await getActiveDiscoverVideoPool(env, { origin: origin || "" });
    return (pool || []).filter(
      (v) =>
        v &&
        v.id &&
        v.videoUrl &&
        !v.procinityBusinessId &&
        String(v.sourceProvider || "").toLowerCase() !== "admin_upload"
    );
  } catch {
    return [];
  }
}

function isBannedDiscoverName(name, id) {
  const nk = normKey(name);
  const ik = normKey(id);
  return !nk || nk === "bold_in_africa" || nk === "jiji_uganda" || nk === "jiji" || ik === "disc_bold_in_africa" || ik === "disc_kiboko_store" || nk.includes("kiboko");
}

// Remove weak or questionable business listing cards without suppressing any
// independently published photo or video posts from the same businesses.
function isBannedDiscoverListingName(name) {
  const nk = normKey(name);
  return [
    "simba_online",
    "spot_clean_drycleaners",
    "abraynz_collections",
    "forest_cottages",
    "the_nile_porch_restaurant",
  ].includes(nk);
}

function categoryMatches(itemCat, categoryFilter) {
  if (!categoryFilter || categoryFilter === "All" || categoryFilter === "Browse") return true;
  if (categoryFilter === "Hotels" || categoryFilter === "Resorts") return itemCat === "Hotels" || itemCat === "Resorts";
  return itemCat === categoryFilter;
}

/**
 * Collects every real Discover candidate and groups it by canonical business.
 * Sources: registered businesses' photo posts, registered businesses' video
 * posts, registered business listings, the verified business directory, the
 * verified bookings inventory (restaurants, hotels, rentals, services, trips)
 * and businesses' public social posts (YouTube, Pinterest).
 */
async function buildDiscoverBusinessGroupsUncached(env, { origin = "" } = {}) {
  const groups = new Map();
  const aliasByName = new Map(); // name identity -> canonical business key
  const usedImages = new Set();
  const report = { photoPosts: 0, videoPosts: 0, registeredListings: 0, directoryListings: 0, bookingsListings: 0, businessPhotoPosts: 0, businessPhotoBusinesses: 0, socialPosts: 0, socialBusinesses: 0, droppedDuplicates: 0 };

  const dbBusinesses = await fetchDbDiscoverBusinessRows(env);
  // Oldest registration owns the name, so duplicate registrations of one
  // business collapse into a single business identity.
  const ordered = dbBusinesses.slice().sort((a, b) => (a.createdAt - b.createdAt) || String(a.id).localeCompare(String(b.id)));
  const keyByRegisteredId = new Map();
  for (const row of ordered) {
    const nk = discoverNameKey(row.name);
    let key = nk ? aliasByName.get(nk) : "";
    if (!key) {
      key = discoverBusinessKey({ registeredId: row.id });
      if (nk) aliasByName.set(nk, key);
      groups.set(key, {
        key,
        name: row.name,
        category: mapCategory(row.category),
        subType: "",
        tier: 1,
        registeredId: row.id,
        logo: row.logo,
        items: [],
        listing: null,
        row,
      });
    }
    keyByRegisteredId.set(String(row.id), key);
  }

  const addContent = (g, item) => {
    if (!g || !item || !item.id) return false;
    if (g.items.some((x) => x.id === item.id)) {
      report.droppedDuplicates++;
      return false;
    }
    const imgKey = imageIdentity(item.kind === "video" ? (item.video && item.video.videoUrl) : item.img);
    // Apply uniform media-identity deduplication to every source, including
    // admin uploads, so no source bypasses normal image/media variety rules.
    if (imgKey) {
      if (usedImages.has(imgKey)) {
        report.droppedDuplicates++;
        return false;
      }
      usedImages.add(imgKey);
    }
    g.items.push(item);
    return true;
  };

  // 1. Photo posts by registered businesses.
  for (const post of await fetchDbDiscoverPosts(env)) {
    if (isBannedDiscoverName(post.n, post.id)) continue;
    const g = groups.get(keyByRegisteredId.get(post.registeredId) || "");
    if (!g) continue;
    if (addContent(g, { ...post, registeredId: g.registeredId, logo: g.logo, cardImg: g.logo })) {
      report.photoPosts++;
      g.tier = 0;
    }
  }

  // 2. Video posts by registered businesses.
  for (const v of await fetchDbDiscoverBusinessVideos(env, origin)) {
    const g = groups.get(keyByRegisteredId.get(String(v.procinityBusinessId)) || "");
    if (!g || isBannedDiscoverName(g.name, v.id)) continue;
    const added = addContent(g, {
      id: `disc_post_vid_${v.id}`,
      videoId: String(v.id),
      kind: "video",
      video: v,
      registeredId: g.registeredId,
      registered: true,
      n: g.name,
      c: g.category,
      e: "🎬",
      loc: String(v.location || g.row.location || "").trim(),
      hours: "",
      t: String(v.caption || "").trim(),
      logo: g.logo,
      cardImg: g.logo,
      img: String(v.thumbnailUrl || "").trim(),
      imgs: v.thumbnailUrl ? [String(v.thumbnailUrl).trim()] : [],
      noCard: true,
      real: true,
      createdAt: 0,
      contact: {},
    });
    if (added) {
      report.videoPosts++;
      g.tier = 0;
    }
  }

  // 2b. Active Discover videos not linked to a registered business so the
  // backend manages the full 25–30% video share and Admin Algorithm overrides.
  for (const v of await fetchDbDiscoverFeedVideos(env, origin)) {
    const businessName = String(v.businessName || v.author || "Discover").trim();
    if (isBannedDiscoverName(businessName, v.id)) continue;
    const nk = discoverNameKey(businessName);
    let key = (nk && aliasByName.get(nk)) || "";
    if (!key) {
      key = discoverBusinessKey({ name: businessName });
      if (!key) continue;
      if (nk) aliasByName.set(nk, key);
      groups.set(key, {
        key,
        name: businessName,
        category: mapCategory(v.category || "Others"),
        subType: "",
        tier: 2,
        registeredId: "",
        logo: "",
        items: [],
      });
    }
    const g = groups.get(key);
    if (!g) continue;
    const src = String(v.sourceProvider || "procinity").toLowerCase();
    const added = addContent(g, {
      id: `disc_vid_${v.id}`,
      videoId: String(v.id),
      kind: "video",
      source: src,
      sourceUrl: String(v.sourceUrl || ""),
      video: v,
      registeredId: g.registeredId || "",
      registered: Boolean(g.registeredId),
      n: g.name,
      c: g.category,
      e: "🎬",
      loc: String(v.location || "").trim(),
      hours: "",
      t: String(v.caption || "").trim(),
      logo: g.logo || "",
      cardImg: g.logo || "",
      img: String(v.thumbnailUrl || "").trim(),
      imgs: v.thumbnailUrl ? [String(v.thumbnailUrl).trim()] : [],
      noCard: true,
      real: true,
      createdAt: parseTimestamp(v.createdAt || v.created_at) || 0,
      contact: v.sourceUrl ? { website: v.sourceUrl } : {},
    });
    if (added) report.videoPosts++;
  }

  // Admin-uploaded Discover photos and videos participate in the exact same
  // distribution and ranking pipeline as ordinary posts (no tier priority).
  try {
    let adminPhotos = { results: [] };
    try {
      adminPhotos = await env.DB.prepare(
        "SELECT id,caption,image_url,creator_name,creator_url,original_url,business_name,business_id,category,location,created_at " +
        "FROM admin_discover_posts WHERE status='active' ORDER BY created_at DESC LIMIT 3000"
      ).all();
    } catch {
      adminPhotos = await env.DB.prepare(
        "SELECT id,caption,image_url,creator_name,original_url,business_name,category,location,created_at " +
        "FROM admin_discover_posts WHERE status='active' ORDER BY created_at DESC LIMIT 3000"
      ).all();
    }
    for (const p of adminPhotos.results || []) {
      if (!p || !p.id || !p.image_url || isBannedDiscoverName(p.business_name || p.creator_name, p.id)) continue;
      const businessName = String(p.business_name || p.creator_name || "Procinity Discover").trim();
      const bizId = String(p.business_id || "").trim();
      const nk = discoverNameKey(businessName);
      let key = (bizId && keyByRegisteredId.get(bizId)) || (nk && aliasByName.get(nk)) || "";
      if (!key) {
        key = discoverBusinessKey({ registeredId: bizId, name: businessName });
        if (nk) aliasByName.set(nk, key);
        groups.set(key, { key, name: businessName, category: mapCategory(p.category || "Others"), subType: "", tier: 2, registeredId: bizId, logo: "", items: [] });
      }
      const g = groups.get(key);
      if (!g) continue;
      const added = addContent(g, {
        id: "disc_admin_photo_" + String(p.id),
        kind: "photo",
        source: "admin_upload",
        sourceUrl: String(p.original_url || ""),
        creatorUrl: String(p.creator_url || ""),
        registeredId: g.registeredId || "",
        registered: Boolean(g.registeredId),
        n: g.name,
        c: g.category,
        e: "📷",
        loc: String(p.location || ""),
        hours: "",
        t: String(p.caption || "").trim(),
        logo: g.logo || "",
        cardImg: g.logo || "",
        img: String(p.image_url || "").trim(),
        imgs: [String(p.image_url || "").trim()],
        noCard: true,
        real: true,
        createdAt: Number(p.created_at) || 0,
        contact: p.original_url ? { website: p.original_url } : {},
      });
      if (added) report.photoPosts++;
    }
  } catch (err) {
    console.error("[Discover admin photos]", err && err.message ? err.message : err);
  }

  try {
    let adminVideos = { results: [] };
    try {
      adminVideos = await env.DB.prepare(
        "SELECT id,caption,video_url,thumbnail_url,mime_type,author,creator_url,source_url,business_name,procinity_business_id,category,location,created_at " +
        "FROM discover_videos WHERE source_provider='admin_upload' AND status='active' ORDER BY created_at DESC LIMIT 3000"
      ).all();
    } catch {
      adminVideos = await env.DB.prepare(
        "SELECT id,caption,video_url,thumbnail_url,author,source_url,business_name,procinity_business_id,category,location,created_at " +
        "FROM discover_videos WHERE source_provider='admin_upload' AND status='active' ORDER BY created_at DESC LIMIT 3000"
      ).all();
    }
    for (const v of adminVideos.results || []) {
      if (!v || !v.id || !v.video_url) continue;
      const businessName = String(v.business_name || v.author || "Procinity Discover").trim();
      const bizId = String(v.procinity_business_id || "").trim();
      const nk = discoverNameKey(businessName);
      let key = (bizId && keyByRegisteredId.get(bizId)) || (nk && aliasByName.get(nk)) || "";
      if (!key) {
        key = discoverBusinessKey({ registeredId: bizId, name: businessName });
        if (nk) aliasByName.set(nk, key);
        groups.set(key, { key, name: businessName, category: mapCategory(v.category || "Others"), subType: "", tier: 2, registeredId: bizId, logo: "", items: [] });
      }
      const g = groups.get(key);
      if (!g) continue;
      const added = addContent(g, {
        id: "disc_admin_video_" + String(v.id),
        videoId: String(v.id),
        kind: "video",
        source: "admin_upload",
        sourceUrl: String(v.source_url || ""),
        video: {
          id: String(v.id),
          sourceProvider: "admin_upload",
          videoUrl: String(v.video_url),
          sourceUrl: String(v.source_url || ""),
          thumbnailUrl: String(v.thumbnail_url || ""),
          mimeType: String(v.mime_type || (String(v.video_url).toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4")),
          caption: String(v.caption || "").trim(),
          businessName,
          author: String(v.author || businessName),
          category: mapCategory(v.category || "Others"),
          location: String(v.location || ""),
        },
        registeredId: g.registeredId || "",
        registered: Boolean(g.registeredId),
        n: g.name,
        c: g.category,
        e: "🎬",
        loc: String(v.location || ""),
        hours: "",
        t: String(v.caption || "").trim(),
        logo: g.logo || "",
        cardImg: g.logo || "",
        img: String(v.thumbnail_url || "").trim(),
        imgs: v.thumbnail_url ? [String(v.thumbnail_url).trim()] : [],
        noCard: true,
        real: true,
        createdAt: Number(v.created_at) || 0,
        contact: v.source_url ? { website: v.source_url } : {},
      });
      if (added) report.videoPosts++;
    }
  } catch (err) {
    console.error("[Discover admin videos]", err && err.message ? err.message : err);
  }

  // Newest post first inside each business; photo and video posts alternate
  // when a business has both.
  for (const g of groups.values()) {
    const photos = g.items.filter((x) => x.kind === "photo").sort((a, b) => b.createdAt - a.createdAt);
    const videos = g.items.filter((x) => x.kind === "video");
    const merged = [];
    while (photos.length || videos.length) {
      if (photos.length) merged.push(photos.shift());
      if (videos.length) merged.push(videos.shift());
    }
    g.items = merged;
  }

  // 3. Registered business listings: only for businesses with no post yet.
  for (const g of groups.values()) {
    if (g.items.length) continue;
    const row = g.row;
    if (isBannedDiscoverName(row.name, row.id) || isBannedDiscoverListingName(row.name)) continue;
    const imgs = row.imgs.filter((u) => !usedImages.has(imageIdentity(u)));
    if (!imgs.length) continue;
    // Listing covers must not reserve images used by real feed posts.
    g.items.push({
      id: `disc_db_${row.id}`,
      kind: "listing",
      registeredId: g.registeredId,
      registered: true,
      n: row.name,
      c: g.category,
      e: "🏪",
      loc: row.location,
      hours: "",
      t: row.description || "Verified local business on Procinity.",
      logo: g.logo,
      cardImg: g.logo,
      img: imgs[0],
      imgs: imgs.slice(0, 5),
      real: true,
      createdAt: row.createdAt,
      contact: { phone: row.phone, email: row.email },
    });
    report.registeredListings++;
  }

  // 4. Verified business directory, then 5. verified bookings inventory
  // (real businesses not yet registered). Directory entries win name clashes.
  const catalogueBiz = await loadDiscoverCatalogue(env);
  const directoryBiz = catalogueBiz.length ? catalogueBiz : VERIFIED_DISCOVER_BIZ;
  const directoryCount = directoryBiz.length;
  const staticBiz = directoryBiz.concat(getBookingsDiscoverBusinesses());
  for (let si = 0; si < staticBiz.length; si++) {
    const item = staticBiz[si];
    if (!item || !item.id || !item.n) continue;
    // Category stock imagery is not a real business photo; keep it out of Discover.
    if (item.mediaScope === "category") continue;
    if (UNREACHABLE_DISCOVER_IDS.has(item.id) || isBannedDiscoverName(item.n, item.id) || isBannedDiscoverListingName(item.n)) continue;
    if (!isVerifiedOfficialCoverUrl(item.img)) continue;
    const nk = discoverNameKey(item.n);
    if (!nk || aliasByName.has(nk)) {
      report.droppedDuplicates++;
      continue; // already represented by a registered business or an earlier entry
    }
    const imgKey = imageIdentity(item.img);
    if (usedImages.has(imgKey)) {
      report.droppedDuplicates++;
      continue;
    }
    const key = discoverBusinessKey({ name: item.n });
    aliasByName.set(nk, key);
    groups.set(key, {
      key,
      name: item.n,
      category: mapCategory(item.c),
      subType: "",
      tier: 2,
      registeredId: "",
      logo: "",
      items: [{ ...item, kind: item._kind === "photo" ? "photo" : "listing", registered: false, registeredId: "", logo: "", cardImg: "", real: true }],
    });
    if (si < directoryCount) report.directoryListings++;
    else report.bookingsListings++;
  }

  // 6. Official business photo posts sourced from the businesses' own public
  // websites. These are independent posts, not extra copies of catalogue
  // gallery images. They attach to an existing canonical business if present.
  for (const biz of DISCOVER_BUSINESS_IMAGE_POSTS) {
    if (!biz || !biz.id || !biz.n || isBannedDiscoverName(biz.n, biz.id)) continue;
    const nk = discoverNameKey(biz.n);
    if (!nk) continue;
    let key = aliasByName.get(nk);
    let g = key ? groups.get(key) : null;
    if (!g) {
      key = discoverBusinessKey({ name: biz.n });
      aliasByName.set(nk, key);
      g = {
        key,
        name: biz.n,
        category: mapCategory(biz.c),
        subType: "",
        tier: 0,
        registeredId: "",
        logo: "",
        items: [],
      };
      groups.set(key, g);
    }
    let countedBusinessPhotoGroup = false;
    for (const post of Array.isArray(biz.posts) ? biz.posts : []) {
      if (!post || !post.id) continue;
      const rawImgs = Array.isArray(post.imgs) && post.imgs.length ? post.imgs : [post.img];
      const postImgs = rawImgs
        .map((u) => (typeof u === "string" ? u.trim() : ""))
        .filter(isVerifiedOfficialCoverUrl);
      if (!postImgs.length) continue;
      const added = addContent(g, {
        id: `disc_post_official_${post.id}`,
        kind: "photo",
        source: "procinity",
        sourceUrl: biz.website || "",
        registeredId: g.registeredId || "",
        registered: Boolean(g.registeredId),
        n: g.name,
        c: g.category,
        e: g.category === "Restaurants" ? "🍽️" : g.category === "Technology" ? "📱" : "🛍️",
        loc: biz.loc || "Uganda",
        hours: "",
        t: String(post.caption || "").trim(),
        logo: g.logo || "",
        cardImg: g.logo || "",
        img: postImgs[0],
        imgs: postImgs,
        noCard: true,
        real: true,
        createdAt: Number(post.createdAt) || 0,
        contact: biz.website ? { website: biz.website } : {},
      });
      if (added) {
        report.businessPhotoPosts++;
        if (!countedBusinessPhotoGroup) {
          report.businessPhotoBusinesses++;
          countedBusinessPhotoGroup = true;
        }
        g.tier = 0;
      }
    }
  }

  // 6. Cached and approved social posts published by businesses. They
  // attach to the matching business when it is already in Discover, otherwise
  // the business is introduced through its posts.
  const socialPerBiz = new Map();
  for (const sp of await getDiscoverSocialPosts(env)) {
    const spPlatform = String(sp && sp.platform || "").trim().toLowerCase();
    const spId = String(sp && sp.id || "").trim().toLowerCase();
    const spLink = String(sp && sp.link || "").trim().toLowerCase();
    if (
      spPlatform.startsWith("youtube") ||
      spId.startsWith("youtube_") ||
      /(?:^|\/\/|\.)(?:youtube(?:-nocookie)?\.com|youtu\.be)(?:\/|$)/i.test(spLink)
    ) continue;
    if (isBannedDiscoverName(sp.name, sp.id) || !isDiscoverSocialImageUrl(sp.image)) continue;
    const nk = discoverNameKey(sp.name);
    if (!nk) continue;
    let key = aliasByName.get(nk);
    if (!key) {
      key = discoverBusinessKey({ name: sp.name });
      aliasByName.set(nk, key);
      groups.set(key, {
        key,
        name: sp.name,
        category: mapCategory(sp.category),
        subType: "",
        tier: 2,
        registeredId: "",
        logo: "",
        items: [],
      });
      report.socialBusinesses++;
    }
    const g = groups.get(key);
    if (!g) continue;
    const count = socialPerBiz.get(key) || 0;
    if (count >= DISCOVER_SOCIAL_RULES.MAX_POSTS_PER_BUSINESS) continue;
    const added = addContent(g, {
      id: `disc_post_soc_${sp.id}`,
      kind: "photo",
      source: sp.platform,
      sourceUrl: sp.link,
      registeredId: g.registeredId || "",
      registered: Boolean(g.registeredId),
      n: g.name,
      c: g.category,
      e: ({ youtube: "▶️", pinterest: "📌", tiktok: "🎵", instagram: "📷" })[sp.platform] || "🏪",
      loc: sp.loc || "Uganda",
      hours: "",
      t: sp.caption,
      logo: g.logo || "",
      cardImg: g.logo || "",
      img: sp.image,
      imgs: [sp.image],
      noCard: true,
      real: true,
      createdAt: sp.createdAt,
      contact: sp.link ? { website: sp.link } : {},
    });
    if (added) {
      socialPerBiz.set(key, count + 1);
      report.socialPosts++;
    }
  }

  const out = [];
  for (const g of groups.values()) {
    if (!g.items.length) continue;
    g.subType = inferSubType({ ...g.items[0], n: g.name, c: g.category });
    for (const it of g.items) it.subType = g.subType;
    delete g.row;
    delete g.listing;
    out.push(g);
  }
  return { groups: out, report };
}

const DISCOVER_GROUPS_CACHE_TTL_MS = 30000;
let discoverGroupsCache = null;
let discoverGroupsCachePromise = null;
let discoverGroupsCachePromiseOrigin = "";

export function invalidateDiscoverGroupsCache() {
  discoverGroupsCache = null;
  discoverGroupsCachePromise = null;
  discoverGroupsCachePromiseOrigin = "";
  clearDiscoverCatalogueCache();
}

export async function buildDiscoverBusinessGroups(env, { origin = "" } = {}) {
  const cacheOrigin = String(origin || "");
  const now = Date.now();
  if (discoverGroupsCache &&
      discoverGroupsCache.origin === cacheOrigin &&
      now - discoverGroupsCache.at < DISCOVER_GROUPS_CACHE_TTL_MS) {
    return { groups: discoverGroupsCache.groups, report: { ...discoverGroupsCache.report } };
  }

  if (discoverGroupsCachePromise && discoverGroupsCachePromiseOrigin === cacheOrigin) {
    return discoverGroupsCachePromise;
  }

  const pending = buildDiscoverBusinessGroupsUncached(env, { origin: cacheOrigin });
  discoverGroupsCachePromiseOrigin = cacheOrigin;
  discoverGroupsCachePromise = pending.then((result) => {
    discoverGroupsCache = {
      origin: cacheOrigin,
      at: Date.now(),
      groups: result.groups,
      report: { ...result.report },
    };
    return { groups: result.groups, report: { ...result.report } };
  }).finally(() => {
    if (discoverGroupsCachePromiseOrigin === cacheOrigin) {
      discoverGroupsCachePromise = null;
      discoverGroupsCachePromiseOrigin = "";
    }
  });
  return discoverGroupsCachePromise;
}

async function fetchDbDiscoverBusinessRows(env) {
  if (!env || !env.DB) return [];
  try {
    const res = await env.DB.prepare(
      "SELECT id, name, category, location, description, phone, email, images, logo, created_at FROM businesses ORDER BY created_at DESC, id DESC LIMIT 5000"
    ).all();
    const rows = (res && res.results) || [];
    const out = [];
    for (const row of rows) {
      if (!row || !row.id || !row.name || !String(row.name).trim()) continue;
      out.push({
        id: String(row.id),
        name: String(row.name).trim(),
        category: row.category,
        location: String(row.location || "").trim(),
        description: String(row.description || "").trim(),
        phone: row.phone ? String(row.phone).trim() : "",
        email: row.email ? String(row.email).trim() : "",
        logo: validLogo(row.logo),
        imgs: parseDbImages(row),
        createdAt: parseTimestamp(row.created_at),
      });
    }
    return out;
  } catch {
    return [];
  }
}

function toList(v) {
  if (Array.isArray(v)) return v;
  return String(v || "").split(",").map((x) => x.trim()).filter(Boolean);
}

const _discoverAdminOverrideReady = new WeakSet();
async function ensureDiscoverAdminOverrides(env) {
  if (!env || !env.DB) return;
  if (_discoverAdminOverrideReady.has(env.DB)) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS discover_admin_overrides (item_id TEXT PRIMARY KEY, rank INTEGER NOT NULL DEFAULT 5, frozen INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)").run();
  _discoverAdminOverrideReady.add(env.DB);
}
async function loadDiscoverAdminOverrides(env) {
  if (!env || !env.DB) return new Map();
  await ensureDiscoverAdminOverrides(env);
  const rows = await env.DB.prepare("SELECT item_id,rank,frozen,deleted FROM discover_admin_overrides").all();
  return new Map((rows.results || []).map((row) => [String(row.item_id), {
    rank: Math.max(1, Math.min(10, Number(row.rank) || 5)),
    frozen: Number(row.frozen) === 1,
    deleted: Number(row.deleted) === 1,
  }]));
}
function applyDiscoverAdminOverrides(groups, overrides) {
  return groups.map((group) => ({
    ...group,
    items: group.items.filter((item) => !(overrides.get(String(item.id)) || {}).deleted).map((item) => {
      const override = overrides.get(String(item.id)) || {};
      return { ...item, adminRank: override.rank || 5, adminFrozen: !!override.frozen };
    }),
  })).filter((group) => group.items.length);
}
export async function getAdminDiscoverItems(env, { origin = "" } = {}) {
  const built = await buildDiscoverBusinessGroups(env, { origin });
  const overrides = await loadDiscoverAdminOverrides(env);
  return applyDiscoverAdminOverrides(built.groups, overrides).flatMap((group) =>
    group.items.map((item) => ({
      id: String(item.id),
      kind: String(item.kind || "photo"),
      caption: String(item.t || item.caption || item.n || ""),
      image_url: String(item.img || item.cardImg || item.logo || ""),
      video_url: String(item.video && item.video.videoUrl || ""),
      business_name: String(item.n || group.name || ""),
      category: String(item.c || group.category || "Others"),
      source: String(item.source || "procinity"),
      original_url: String(item.sourceUrl || item.originalUrl || item.video && item.video.sourceUrl || ""),
      created_at: Number(item.createdAt || item.created_at || 0),
      rank: Number(item.adminRank || 5),
      frozen: !!item.adminFrozen,
    }))
  );
}

const _discoverExposureReady = new WeakSet();
const DISCOVER_EXPOSURE_MAX_ROWS = 4000;
async function ensureDiscoverExposureTable(env) {
  if (!env || !env.DB) return false;
  if (_discoverExposureReady.has(env.DB)) return true;
  try {
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS discover_item_exposure (" +
      "viewer_key TEXT NOT NULL, " +
      "item_id TEXT NOT NULL, " +
      "impressions INTEGER NOT NULL DEFAULT 0, " +
      "last_seen_at INTEGER NOT NULL DEFAULT 0, " +
      "PRIMARY KEY (viewer_key, item_id))"
    ).run();
    try {
      await env.DB.prepare(
        "CREATE INDEX IF NOT EXISTS idx_discover_item_exposure_viewer ON discover_item_exposure(viewer_key, last_seen_at DESC)"
      ).run();
    } catch {}
    _discoverExposureReady.add(env.DB);
    return true;
  } catch {
    return false;
  }
}

function mergeCountObjects(dbMap, rawClient) {
  const merged = new Map();
  if (dbMap instanceof Map) {
    for (const [k, v] of dbMap.entries()) {
      const n = Number(v);
      if (k && Number.isFinite(n) && n > 0) merged.set(String(k), Math.floor(n));
    }
  }
  if (rawClient && typeof rawClient === "object") {
    const entries = rawClient instanceof Map ? rawClient.entries() : Object.entries(rawClient);
    for (const [k, v] of entries) {
      const key = String(k || "").trim().slice(0, 160);
      const n = Number(v);
      if (!key || !Number.isFinite(n) || n <= 0) continue;
      const prev = merged.get(key) || 0;
      if (n > prev) merged.set(key, Math.min(100000, Math.floor(n)));
      if (merged.size >= 15000) break;
    }
  }
  return merged.size ? merged : null;
}

async function loadDiscoverExposure(env, viewerKey) {
  const key = String(viewerKey || "").trim().slice(0, 96);
  if (!key || !env || !env.DB) return null;
  try {
    const ok = await ensureDiscoverExposureTable(env);
    if (!ok) return null;
    const res = await env.DB.prepare(
      "SELECT item_id, impressions, last_seen_at FROM discover_item_exposure WHERE viewer_key=? ORDER BY last_seen_at DESC LIMIT ?"
    ).bind(key, DISCOVER_EXPOSURE_MAX_ROWS).all();
    const counts = new Map();
    const recentItems = [];
    const rows = (res && res.results) || [];
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      const id = String(row && row.item_id || "").trim();
      const imp = Number(row && row.impressions || 0);
      if (id && imp > 0) {
        counts.set(id, imp);
        recentItems.push(id);
      }
    }
    return { counts, recentItems };
  } catch {
    return null;
  }
}

function generateFeedSeed() {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return (buf[0] >>> 0) || Date.now();
    }
  } catch {}
  return Math.floor(Date.now() + Math.random() * 1e9);
}

function mergeRecentLists(dbList, clientList, max = 2000) {
  const combined = [];
  if (Array.isArray(dbList)) for (const x of dbList) if (x) combined.push(String(x));
  if (Array.isArray(clientList)) for (const x of clientList) if (x) combined.push(String(x));
  const seen = new Set();
  const rev = [];
  for (let i = combined.length - 1; i >= 0; i--) {
    const k = combined[i];
    if (!seen.has(k)) {
      seen.add(k);
      rev.push(k);
      if (rev.length >= max) break;
    }
  }
  rev.reverse();
  return rev;
}

async function recordDiscoverExposure(env, viewerKey, items, pageOffset = 0) {
  const key = String(viewerKey || "").trim().slice(0, 96);
  if (!key || !env || !env.DB || !Array.isArray(items) || !items.length) return 0;
  try {
    const ok = await ensureDiscoverExposureTable(env);
    if (!ok) return 0;
    const now = Date.now();
    // Encode feed position into last_seen_at so earlier (higher) positions keep
    // strictly higher timestamps than lower positions on the same page/session.
    const offsetBase = Math.max(0, Math.floor(Number(pageOffset) || 0)) * 4;
    const seen = new Set();
    const ids = [];
    for (const it of items) {
      const id = String(it && it.id || "").trim().slice(0, 160);
      if (id && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
      if (ids.length >= 120) break;
    }
    if (!ids.length) return 0;
    const stmts = ids.map((id, idx) =>
      env.DB.prepare(
        "INSERT INTO discover_item_exposure (viewer_key, item_id, impressions, last_seen_at) " +
        "VALUES (?, ?, 1, ?) " +
        "ON CONFLICT(viewer_key, item_id) DO UPDATE SET " +
        "impressions = discover_item_exposure.impressions + 1, " +
        "last_seen_at = excluded.last_seen_at"
      ).bind(key, id, now - offsetBase - idx)
    );
    if (typeof env.DB.batch === "function") {
      await env.DB.batch(stmts);
    } else {
      for (const s of stmts) await s.run();
    }
    return ids.length;
  } catch {
    return 0;
  }
}

/**
 * Discover feed page. The session is carried by the client:
 *   seen / seenItems     - businesses and items already displayed this session
 *   recent / recentItems - businesses and items displayed in earlier sessions
 *   viewerKey            - optional viewer identifier for persistent D1 exposure counts
 *   itemCounts/bizCounts - optional cumulative exposure counts
 * Each call returns the next page for that session: businesses not yet shown
 * come first, and cumulative exposure rotates the full eligible pool fairly.
 */
export async function getDiscoverFeed(env, params = {}) {
  const R = DISCOVER_FEED_RULES;
  const parsedSeed = Number(params.seed);
  const seed = Number.isFinite(parsedSeed) && parsedSeed > 0 ? Math.floor(parsedSeed) : generateFeedSeed();
  const limit = Math.min(Math.max(parseInt(params.limit, 10) || R.PAGE_SIZE, 1), R.MAX_PAGE_SIZE);
  const category = String(params.category || "").trim();
  const singleCategory = Boolean(category && category !== "All" && category !== "Browse");
  const viewerKey = String(params.viewerKey || "").trim().slice(0, 96);

  maybeLazySyncDiscoverSocial(env, params.ctx);
  const [{ groups: builtGroups, report }, overrides, dbExposure] = await Promise.all([
    buildDiscoverBusinessGroups(env, { origin: params.origin || "" }),
    loadDiscoverAdminOverrides(env),
    viewerKey ? loadDiscoverExposure(env, viewerKey) : Promise.resolve(null),
  ]);
  const groups = applyDiscoverAdminOverrides(builtGroups, overrides);
  // Frozen items (business cards and posts) must NEVER appear in Discover,
  // regardless of ranking, source, pagination, or eligible pool size.
  const eligibleGroups = groups
    .map((group) => ({ ...group, items: group.items.filter((item) => !item.adminFrozen) }))
    .filter((group) => group.items.length);
  const pool = singleCategory ? eligibleGroups.filter((g) => categoryMatches(g.category, category)) : eligibleGroups;

  const dbItemCounts = dbExposure && dbExposure.counts ? dbExposure.counts : null;
  const dbRecentItems = dbExposure && Array.isArray(dbExposure.recentItems) ? dbExposure.recentItems : [];
  const itemToBizKey = new Map();
  for (const g of eligibleGroups) {
    for (const it of g.items) {
      itemToBizKey.set(String(it.id), g.key);
    }
  }
  const dbRecentBiz = [];
  for (const id of dbRecentItems) {
    const bk = itemToBizKey.get(String(id));
    if (bk) dbRecentBiz.push(bk);
  }

  // Derive business-level cumulative impressions from DB item counts so
  // multi-post businesses do not escape exposure balancing across refreshes.
  const dbBizCounts = new Map();
  if (dbItemCounts) {
    for (const [id, imp] of dbItemCounts.entries()) {
      const bk = itemToBizKey.get(id);
      if (bk) dbBizCounts.set(bk, (dbBizCounts.get(bk) || 0) + imp);
    }
  }

  const itemCounts = mergeCountObjects(dbItemCounts, params.itemCounts);
  const bizCounts = mergeCountObjects(dbBizCounts.size ? dbBizCounts : null, params.bizCounts);
  const mergedRecentItems = mergeRecentLists(dbRecentItems, toList(params.recentItems), R.MAX_SESSION_KEYS);
  const mergedRecentBiz = mergeRecentLists(dbRecentBiz, toList(params.recent), R.MAX_SESSION_KEYS);

  const seenParam = toList(params.seen);
  const seenItemsParam = toList(params.seenItems);
  const clientPrevTopItems = toList(params.prevTopItems);
  const clientPrevTopBiz = toList(params.prevTopBiz);

  // When the client supplies exact top-first order from the previous refresh,
  // honor it directly. Otherwise fall back to the latest DB exposure order
  // (top-first, since recordDiscoverExposure encodes pos 0 with the max ts).
  const prevTopItems = clientPrevTopItems.length
    ? clientPrevTopItems
    : dbRecentItems.slice(-100).reverse();
  const prevTopBiz = clientPrevTopBiz.length
    ? clientPrevTopBiz
    : prevTopItems.map((id) => itemToBizKey.get(String(id)) || "").filter(Boolean);

  const ranked = rankDiscoverFeed({
    groups: pool,
    seed,
    seen: seenParam,
    seenItems: seenItemsParam,
    recent: mergedRecentBiz,
    recentItems: mergedRecentItems,
    prevTopItems,
    prevTopBiz,
    itemCounts,
    bizCounts,
    limit,
    singleCategory,
  });

  if (viewerKey && params.record !== false && ranked.items.length) {
    await recordDiscoverExposure(env, viewerKey, ranked.items, seenItemsParam.length);
  }

  return {
    ok: true,
    provider: "Procinity Discover",
    items: ranked.items,
    hasMore: ranked.hasMore,
    seed,
    limit,
    stats: ranked.stats,
    pool: {
      businesses: ranked.totalBusinesses,
      unseenBusinessesLeft: ranked.unseenBusinessesLeft,
      repeatGap: ranked.repeatGap,
      ...report,
    },
    fetchedAt: Date.now(),
  };
}

// Offset-based entry point kept for app versions that still call
// /api/discover/real. It serves the same business-diverse order.
export async function getLiveDiscoverReal(env, params = {}) {
  const seed = Number(params.seed) || Date.now();
  const page = Math.max(1, parseInt(params.page, 10) || 1);
  const limit = Math.min(Math.max(parseInt(params.limit, 10) || 100, 10), 300);
  const offset = params.offset != null && params.offset !== ""
    ? Math.max(0, parseInt(params.offset, 10) || 0)
    : (page - 1) * limit;
  const category = String(params.category || "").trim();
  const singleCategory = Boolean(category && category !== "All" && category !== "Browse");
  const viewerKey = String(params.viewerKey || "").trim().slice(0, 96);

  const excludeIds = new Set(toList(params.exclude).map(normKey));
  const excludeNames = new Set(toList(params.excludeBusinesses).map((x) => discoverNameKey(x)));

  const [{ groups: builtGroups }, overrides, dbExposure] = await Promise.all([
    buildDiscoverBusinessGroups(env, { origin: params.origin || "" }),
    loadDiscoverAdminOverrides(env),
    viewerKey ? loadDiscoverExposure(env, viewerKey) : Promise.resolve(null),
  ]);
  const groups = applyDiscoverAdminOverrides(builtGroups, overrides)
    .map((group) => ({ ...group, items: group.items.filter((item) => !item.adminFrozen) }))
    .filter((group) => group.items.length);
  const pool = groups.filter((g) => {
    if (singleCategory && !categoryMatches(g.category, category)) return false;
    if (excludeNames.has(discoverNameKey(g.name))) return false;
    if (g.registeredId && excludeIds.has(normKey(g.registeredId))) return false;
    return g.items.some((it) => it.kind !== "listing" && !excludeIds.has(normKey(it.id)));
  }).map((g) => ({ ...g, items: g.items.filter((it) => !excludeIds.has(normKey(it.id))) }));
  const dbItemCounts = dbExposure && dbExposure.counts ? dbExposure.counts : null;
  const itemCounts = mergeCountObjects(dbItemCounts, params.itemCounts);

  const ranked = rankDiscoverFeed({ groups: pool, seed, itemCounts, limit: offset + limit + 1, singleCategory });
  const items = ranked.items.slice(offset, offset + limit).map((it) => ({ ...it, key: normKey(it.id) }));
  return {
    ok: true,
    provider: "Procinity Verified Business Directory",
    items,
    page,
    limit,
    offset,
    hasMore: ranked.items.length > offset + limit || ranked.hasMore,
    totalPool: ranked.totalBusinesses,
    fetchedAt: Date.now(),
  };
}
