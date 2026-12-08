// Verified real-business provider for Discover feed background refresh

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
]);

function mapCategory(raw) {
  const c = String(raw || "").trim();
  if (VALID_CATS.has(c)) return c;
  const low = c.toLowerCase();
  if (/resort|hotel|lodge|inn|villa|cottages/.test(low)) return "Resorts";
  if (/bakery|patisserie|bread|pastry/.test(low)) return "Bakeries";
  if (/supermarket|grocery|market/.test(low)) return "Supermarkets";
  if (/butcher|meat/.test(low)) return "Butchers";
  if (/boutique|fashion|apparel|clothing/.test(low)) return "Boutiques";
  if (/restaurant|cafe|bistro|coffee|grill|dining|bar/.test(low)) return "Restaurants";
  if (/service|hospital|clinic|dental|vet|repair|spa|salon|auto|dry|cleaning|fitness/.test(low)) return "Services";
  return "Shops";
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
    img: "https://hotloaf.ug/wp-content/uploads/2025/05/pexels-hiven-20031861.jpg",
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
    id: "disc_bold_in_africa",
    n: "Bold in Africa",
    c: "Boutiques",
    e: "👗",
    loc: "Acacia Mall, 1st Floor, Kisementi, Kampala",
    hours: "",
    t: "Contemporary African fashion boutique in Acacia Mall showcasing curated apparel, accessories, and designs by African fashion labels.",
    img: "https://static.wixstatic.com/media/a629f3_cd2d288ea4204a659585e454c3063cfc~mv2.jpg/v1/fill/w_1800,h_1017,al_c,q_95/a629f3_cd2d288ea4204a659585e454c3063cfc~mv2.jpg",
    imgs: [
      "https://static.wixstatic.com/media/a629f3_cd2d288ea4204a659585e454c3063cfc~mv2.jpg/v1/fill/w_1800,h_1017,al_c,q_95/a629f3_cd2d288ea4204a659585e454c3063cfc~mv2.jpg",
      "https://static.wixstatic.com/media/a629f3_59f9aea97b794c6c87c675c1f76a8dd0~mv2.jpg/v1/fit/w_1600,h_1600,al_c,q_95/a629f3_59f9aea97b794c6c87c675c1f76a8dd0~mv2.jpg",
      "https://static.wixstatic.com/media/a629f3_e9848bf4fa2b40f0b58050b8feb46a7a~mv2.jpg/v1/fit/w_1600,h_1600,al_c,q_95/a629f3_e9848bf4fa2b40f0b58050b8feb46a7a~mv2.jpg",
    ],
    contact: { phone: "+256 393 109 699", whatsapp: "https://wa.me/256778955748", email: "contact@boldinafrica.com", website: "https://www.boldinafrica.com/" },
  },
  {
    id: "disc_abryanz",
    n: "Abryanz Collection",
    c: "Boutiques",
    e: "🧥",
    loc: "Kings Gate 2 Mall, Kabalagala, Gaba Road, Kampala",
    hours: "",
    t: "Kampala fashion boutique and streetwear house offering curated menswear, womenswear, footwear, jerseys, and accessories.",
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
    id: "disc_fashion_clinik",
    n: "Fashion Clinik UG",
    c: "Boutiques",
    e: "👔",
    loc: "Shop A16 Annex SA Building, Bombo Road, Wandegeya, Kampala",
    hours: "",
    t: "Kampala menswear boutique stocking casual and formal shirts, blazers, denim, trousers, jackets, and accessories.",
    img: "https://fashionclinik.com/wp-content/uploads/2024/09/Fashion-home-banner-1024x384-1.jpg",
    imgs: [],
    contact: { phone: "+256 700 819 089", whatsapp: "https://wa.me/256784720219", email: "info@fashionclinik.com", website: "https://fashionclinik.com/" },
  },
  {
    id: "disc_karaspace",
    n: "KaraSpace Boutique",
    c: "Boutiques",
    e: "👗",
    loc: "Plot 9, Bazarabusa Drive, Bugolobi, Kampala",
    hours: "",
    t: "Bugolobi fashion and lifestyle boutique showcasing African ready-to-wear apparel, accessories, and artisan designs.",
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
    img: "https://static.wixstatic.com/media/6b2f39_7f4b25ecf63e43d2978fa3ac1707ba05~mv2.png/v1/fill/w_1920,h_832,al_c,q_95/6b2f39_7f4b25ecf63e43d2978fa3ac1707ba05~mv2.png",
    imgs: [],
    contact: { phone: "+256 777 254 901", email: "multisportskla@gmail.com", website: "https://www.mscug.net/" },
  },
  {
    id: "disc_honey_uganda",
    n: "Honey Uganda",
    c: "Shops",
    e: "⚽",
    loc: "Kampala, Uganda",
    hours: "",
    t: "Kampala sports apparel shop offering club and retro football jerseys, football boots, and athletic gear.",
    img: "https://honey.ug/wp-content/uploads/2026/04/13f9d368-a1ca-4af7-8a54-03ab0af7cc62.png",
    imgs: [],
    contact: { whatsapp: "https://wa.me/256745947276", email: "sales@honey.ug", website: "https://honey.ug/" },
  },
  {
    id: "disc_fridge_guy",
    n: "The Fridge Guy",
    c: "Services",
    e: "🔧",
    loc: "Kireka, Kamuli Road, Kampala",
    hours: "Mon–Fri 8:00 AM – 6:00 PM · Sat 9:00 AM – 5:00 PM",
    t: "Kampala appliance repair service fixing fridges, freezers, washing machines, cookers, ovens, microwaves, and air conditioners.",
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
    loc: "Plot 1272/142 Ggaba Road, Nsambya, Kampala",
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
    loc: "Kalagala Island, River Nile, Jinja",
    hours: "",
    t: "Private island lodge on the River Nile connected by boardwalks, offering thatched suites overlooking the Nile rapids.",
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
    img: "https://chobelodgeuganda.com/wp-content/uploads/2023/08/KKP-205-copy-3-1024x576.jpg",
    imgs: ["https://chobelodgeuganda.com/wp-content/uploads/2023/08/KKP-205-copy-3-1024x576.jpg"],
    contact: { website: "https://chobelodgeuganda.com/" },
  },
  {
    id: "disc_boma",
    n: "The Boma Hotel Entebbe",
    c: "Resorts",
    e: "🌴",
    loc: "Entebbe, Uganda",
    hours: "",
    t: "Boutique hotel set in tropical gardens minutes from Entebbe International Airport with swimming pool and garden dining.",
    img: "https://www.boma.co.ug/wp-content/uploads/2023/11/boma-6.jpg",
    imgs: ["https://www.boma.co.ug/wp-content/uploads/2023/11/boma-6.jpg"],
    contact: { website: "https://www.boma.co.ug/" },
  },
  {
    id: "disc_forest_cottages",
    n: "Forest Cottages",
    c: "Resorts",
    e: "🌳",
    loc: "Naguru Hill, Bukoto, Kampala",
    hours: "",
    t: "Eco-friendly boutique cottages tucked inside a quiet woodland setting on Naguru Hill in Kampala.",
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
    img: "https://calabashspa.com/wp-content/uploads/2023/03/Calabash-Spa-salon-The-Lady-Within.jpg",
    imgs: ["https://calabashspa.com/wp-content/uploads/2023/03/Calabash-Spa-salon-The-Lady-Within.jpg"],
    contact: { website: "https://calabashspa.com/" },
  },
];

function seededShuffle(arr, seedNum) {
  const out = arr.slice();
  let s = (Number(seedNum) || Date.now()) % 2147483647;
  if (s <= 0) s += 2147483646;
  const nextRand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function parseDbImages(b) {
  const out = [];
  try {
    const parsed = JSON.parse(b.images || "[]");
    if (Array.isArray(parsed)) {
      for (const u of parsed) {
        if (typeof u === "string" && u.trim() && !/icon-maskable-512/i.test(u)) {
          out.push(u.trim());
        }
      }
    }
  } catch {}
  if (!out.length && typeof b.logo === "string" && b.logo.trim() && !/icon-maskable-512/i.test(b.logo)) {
    out.push(b.logo.trim());
  }
  return out;
}

async function fetchDbDiscoverBusinesses(env) {
  if (!env || !env.DB) return [];
  try {
    const res = await env.DB.prepare(
      "SELECT id, name, category, location, description, phone, email, images, logo FROM businesses ORDER BY created_at DESC LIMIT 20"
    ).all();
    const rows = (res && res.results) || [];
    const out = [];
    for (const row of rows) {
      const imgs = parseDbImages(row);
      if (!imgs.length || !row.name) continue;
      out.push({
        id: `disc_db_${row.id}`,
        n: String(row.name).trim(),
        c: mapCategory(row.category),
        e: "🏪",
        loc: String(row.location || "Kampala").trim(),
        hours: "",
        t: String(row.description || "Verified local business on Procinity.").trim(),
        img: imgs[0],
        imgs: imgs.slice(0, 5),
        real: true,
        contact: {
          phone: row.phone ? String(row.phone).trim() : "",
          email: row.email ? String(row.email).trim() : "",
        },
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function getLiveDiscoverReal(env, params = {}) {
  const excludeRaw = String(params.exclude || "").trim();
  const excludeSet = new Set(
    excludeRaw
      .split(",")
      .map((x) => normKey(x))
      .filter(Boolean)
  );
  const seed = Number(params.seed) || Date.now();
  const limit = Math.min(Math.max(Number(params.limit) || 24, 12), 36);

  const dbItems = await fetchDbDiscoverBusinesses(env);
  const combined = [...dbItems, ...VERIFIED_DISCOVER_BIZ];

  // Dedupe by normalized name
  const seen = new Set();
  const deduped = [];
  for (const item of combined) {
    const nk = normKey(item.n);
    const ik = normKey(item.id);
    if (!nk || seen.has(nk) || !item.img) continue;
    seen.add(nk);
    deduped.push({
      ...item,
      id: item.id || `disc_${nk}`,
      key: ik || nk,
      real: true,
    });
  }

  // Prioritize businesses NOT in the client's currently shown/exclude set so refreshes bring fresh businesses
  const unseenPool = [];
  const seenPool = [];
  for (const item of deduped) {
    const ik = normKey(item.id);
    const nk = normKey(item.n);
    if (excludeSet.has(ik) || excludeSet.has(nk)) {
      seenPool.push(item);
    } else {
      unseenPool.push(item);
    }
  }

  const rotatedUnseen = seededShuffle(unseenPool, seed);
  const rotatedSeen = seededShuffle(seenPool, seed + 7919);
  const ordered = rotatedUnseen.concat(rotatedSeen);

  // Pick a balanced diverse batch across categories while preserving fresh unseen priority
  const picked = [];
  const catCount = {};
  for (const item of ordered) {
    if (picked.length >= limit) break;
    const cc = catCount[item.c] || 0;
    if (cc < 6 || ordered.length - picked.length <= limit - picked.length) {
      picked.push(item);
      catCount[item.c] = cc + 1;
    }
  }
  for (const item of ordered) {
    if (picked.length >= limit) break;
    if (!picked.includes(item)) picked.push(item);
  }

  return {
    ok: true,
    provider: "Procinity Verified Business Directory",
    items: picked,
    totalPool: deduped.length,
    fetchedAt: Date.now(),
  };
}
