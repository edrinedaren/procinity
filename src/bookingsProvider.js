import { listRestaurantMenusMeta } from "./restaurantMenus.js";

const CACHE_TTL_MS = 5 * 60 * 1000;
const GEO_TTL_MS = 24 * 60 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 7000;
const UA = "ProcinityBookings/1.0 (+https://procinity.app)";

const memCache = new Map();
const geoCache = new Map();
const inFlight = new Map();
let cacheTableReady = false;
let amadeusTokenCache = { token: "", expiresAt: 0, baseUrl: "" };
const sitePhotoCache = new Map();
const SITE_PHOTO_TTL_MS = 30 * 60 * 1000;

const DEFAULT_AREAS = {
  uganda: { label: "Kampala, Uganda", lat: 0.3136, lng: 32.5811, viewbox: [32.45, 0.43, 32.72, 0.18], countryCode: "ug" },
  kenya: { label: "Nairobi, Kenya", lat: -1.2864, lng: 36.8172, viewbox: [36.66, -1.16, 37.05, -1.44], countryCode: "ke" },
  rwanda: { label: "Kigali, Rwanda", lat: -1.9441, lng: 30.0619, viewbox: [29.95, -1.85, 30.20, -2.06], countryCode: "rw" },
  tanzania: { label: "Dar es Salaam, Tanzania", lat: -6.7924, lng: 39.2083, viewbox: [39.12, -6.65, 39.35, -6.95], countryCode: "tz" },
  "united kingdom": { label: "London, United Kingdom", lat: 51.5074, lng: -0.1278, viewbox: [-0.35, 51.65, 0.15, 51.35], countryCode: "gb" },
  "united states": { label: "New York, United States", lat: 40.7128, lng: -74.006, viewbox: [-74.12, 40.85, -73.85, 40.60], countryCode: "us" },
  france: { label: "Paris, France", lat: 48.8566, lng: 2.3522, viewbox: [2.20, 48.92, 2.48, 48.79], countryCode: "fr" },
  "south africa": { label: "Cape Town, South Africa", lat: -33.9249, lng: 18.4241, viewbox: [18.30, -33.80, 18.60, -34.08], countryCode: "za" },
};

const GENERIC_PLACE_NAMES = new Set([
  "hotel", "motel", "hostel", "guest house", "guesthouse", "apartment", "apartments",
  "restaurant", "cafe", "café", "bar", "food", "shop", "salon", "saloon", "beauty",
  "pharmacy", "clinic", "hospital", "parking", "fuel", "bank", "atm", "unknown",
  "car rental", "attraction", "park", "office", "supermarket",
]);

export const VERIFIED_OFFICIAL_RESTAURANTS = [
  {
    id: "res_1",
    name: "Café Javas (CJ's)",
    cuisine: "Cafe, Continental & Grill",
    category: "Cafes & Casual",
    destination: "Plot 9A/9B Kira Road, Kamwokya, Kampala, Uganda",
    hours: "Mon–Thu & Sun 6:30 AM – 11:00 PM · Fri–Sat until 12:00 AM",
    price: 18,
    priceTier: "$$",
    rating: 4.5,
    reviews: 2840,
    icon: "☕",
    desc: "One of Kampala's most popular all-day dining restaurants, famous for generous portions, breakfast platters, grilled chicken and steaks, Mexican fajitas, shakes, and cakes.",
    dishes: ["Big Breakfast Platter", "Lemon & Herb Chicken", "Sizzling Fajitas", "Loaded Burgers", "Specialty Coffees & Cakes"],
    images: ["https://cafejavas.co.ug/root-assets/images/banner-3.jpg"],
    imageAttribution: "Official Restaurant Photograph (cafejavas.co.ug)",
    bookingUrl: "https://cafejavas.co.ug/",
    verified: true,
    source: "Official Restaurant Website (cafejavas.co.ug)"
  },
  {
    id: "res_2",
    name: "The Lawns Restaurant",
    cuisine: "Steakhouse, Game Meat & Continental",
    category: "Continental & Grill",
    destination: "Plot 3A, Lower Kololo Terrace, Kampala, Uganda",
    hours: "Daily 11:30 AM – 11:00 PM",
    price: 25,
    priceTier: "$$$",
    rating: 4.4,
    reviews: 640,
    icon: "🥩",
    desc: "Serene Kololo garden restaurant celebrated for outdoor dining, continental and African fusion plates, chargrilled pork ribs, steaks, and signature wild game barbecue.",
    dishes: ["Chargrilled Pork Ribs", "Game Meat Platter", "Beef Fillet Steak", "Garden Salads", "Baileys Brownie Parfait"],
    images: ["https://thelawns.co.ug/wp-content/uploads/2024/09/DSC_2814.1.jpg"],
    imageAttribution: "Official Restaurant Photograph (thelawns.co.ug)",
    bookingUrl: "https://thelawns.co.ug/",
    verified: true,
    source: "Official Restaurant Website (thelawns.co.ug)"
  },
  {
    id: "res_3",
    name: "Yujo Izakaya",
    cuisine: "Japanese, Sushi & Teppanyaki",
    category: "Asian & Sushi",
    destination: "36 Kyadondo Road, Nakasero, Kampala, Uganda",
    hours: "Daily 12:00 PM – 3:00 PM · 6:00 PM – 10:30 PM",
    price: 24,
    priceTier: "$$$",
    rating: 4.6,
    reviews: 510,
    icon: "🍣",
    desc: "Kampala's premier Japanese restaurant and izakaya pub serving fresh sushi and sashimi, rich tonkotsu pork ramen, table-side Teppanyaki courses, and sake cocktails.",
    dishes: ["Sushi & Sashimi Platters", "Tonkotsu Pork Ramen", "Table-Side Teppanyaki", "Wagyu Gunkan", "Sake & Craft Cocktails"],
    images: ["https://www.yujo.ug/photos/teppan-flame-og.jpg"],
    imageAttribution: "Official Restaurant Photograph (yujo.ug)",
    bookingUrl: "https://www.yujo.ug/",
    verified: true,
    source: "Official Restaurant Website (yujo.ug)"
  },
  {
    id: "res_4",
    name: "Piato Restaurant",
    cuisine: "Continental, Grill & Pizzeria",
    category: "Continental & Grill",
    destination: "Plot 20 Lumumba Avenue, Nakasero, Kampala, Uganda",
    hours: "Mon–Sat 7:00 AM – 11:00 PM",
    price: 20,
    priceTier: "$$",
    rating: 4.3,
    reviews: 790,
    icon: "🍽️",
    desc: "Leafy Nakasero dining landmark next to the French Embassy offering hearty breakfasts, wood-fired pizzas, pastas, seafood, and Kampala Mixed Grill platters.",
    dishes: ["Kampala Mixed Grill", "Caribbean Jerk Chicken", "Full English Breakfast", "Wood-Fired Pizzas", "Gourmet Burgers"],
    images: ["https://piatokampala.com/wp-content/uploads/2024/02/slider4-min.jpg"],
    imageAttribution: "Official Restaurant Photograph (piatokampala.com)",
    bookingUrl: "https://piatokampala.com/",
    verified: true,
    source: "Official Restaurant Website (piatokampala.com)"
  },
  {
    id: "res_5",
    name: "Le Château Brasserie Belge",
    cuisine: "Belgian & European Fine Dining",
    category: "Fine Dining",
    destination: "Plot 1272/142 Ggaba Road, Nsambya, Kampala, Uganda",
    hours: "Mon–Sat 7:00 AM – 11:00 PM · Sun 7:00 AM – 10:00 PM",
    price: 32,
    priceTier: "$$$",
    rating: 4.4,
    reviews: 425,
    icon: "🍷",
    desc: "Upscale Belgian and European brasserie inside Le Petit Village Hotel & Spa, renowned for dry-aged Angus and Wagyu steaks, seafood platters, tapas, and Sunday brunch.",
    dishes: ["Wagyu & Angus Steaks", "Belgian Moules & Frites", "Seafood Platters", "Tapas Starters", "Weekend Brunch"],
    images: ["https://static.wixstatic.com/media/8575db_649a7ef77fd7435d85de42500963cac5~mv2.jpg"],
    imageAttribution: "Official Restaurant Photograph (lechateaukla.com)",
    bookingUrl: "https://lechateaukla.com/",
    verified: true,
    source: "Official Restaurant Website (lechateaukla.com)"
  },
  {
    id: "res_6",
    name: "The Roots Restaurant",
    cuisine: "Authentic Ugandan & East African",
    category: "African & Local",
    destination: "Plot 4 Kafu Road, Nakasero, Kampala, Uganda",
    hours: "Mon–Sat 7:00 AM – 10:00 PM · Sun 9:00 AM – 10:00 PM",
    price: 14,
    priceTier: "$$",
    rating: 4.2,
    reviews: 310,
    icon: "🍲",
    desc: "Calm Nakasero garden dining room dedicated to authentic, additive-free Ugandan heritage cuisine including traditional luwombo stews, matoke, and charcoal grills.",
    dishes: ["Traditional Chicken Luwombo", "Matoke & Groundnut Sauce", "Boiled Goat Meat", "Whole Tilapia Grill", "Fresh Tropical Juices"],
    images: ["https://therootsrestaurant.ug/assets/images/generated/hero-ugandan-cuisine-1600.webp"],
    imageAttribution: "Official Restaurant Photograph (therootsrestaurant.ug)",
    bookingUrl: "https://therootsrestaurant.ug/",
    verified: true,
    source: "Official Restaurant Website (therootsrestaurant.ug)"
  },
  {
    id: "res_7",
    name: "Endiro Coffee",
    cuisine: "Specialty Coffee, Brunch & Cafe",
    category: "Cafes & Casual",
    destination: "Plot 23B Cooper Road, Kisementi, Kampala, Uganda",
    hours: "Daily 7:00 AM – 10:00 PM",
    price: 12,
    priceTier: "$",
    rating: 4.5,
    reviews: 620,
    icon: "🥐",
    desc: "Tree-to-cup Ugandan specialty coffee house and cozy garden cafe serving single-origin pour-overs, artisan breakfast plates, rolex wraps, waffles, and plant-based dishes.",
    dishes: ["Ugandan Single-Origin Coffee", "Endiro Rolex Wrap", "Savory Waffles", "Avocado Toast", "Fresh Fruit Smoothies"],
    images: ["https://images.squarespace-cdn.com/content/v1/5c1af8961aef1dce259843fc/1626726058943-YUMBSXGU78RE99HXTCSL/BannerHD.jpg"],
    imageAttribution: "Official Cafe Photograph (endirocoffee.com)",
    bookingUrl: "https://endirocoffee.com/",
    verified: true,
    source: "Official Restaurant Website (endirocoffee.com)"
  },
  {
    id: "res_8",
    name: "Banana Bar & Bistro",
    cuisine: "Bistro, Nyama Choma & Cocktails",
    category: "Continental & Grill",
    destination: "26 Luthuli Rise, Bugolobi, Kampala, Uganda",
    hours: "Daily 9:00 AM – 2:00 AM",
    price: 18,
    priceTier: "$$",
    rating: 4.8,
    reviews: 345,
    icon: "🍹",
    desc: "Vibrant Bugolobi garden bistro and lounge loved for weekend brunches, hanging meat skewers, stone-baked pizzas, nyama choma platters, and handcrafted cocktails.",
    dishes: ["Hanging Grill Skewers", "Nyama Choma Platters", "Weekend Brunch", "Artisan Pizzas", "Signature Cocktails"],
    images: ["https://www.bananabarug.com/assets/images/promotions/brunch.jpg"],
    imageAttribution: "Official Restaurant Photograph (bananabarug.com)",
    bookingUrl: "https://www.bananabarug.com/",
    verified: true,
    source: "Official Restaurant Website (bananabarug.com)"
  },
  {
    id: "res_9",
    name: "Carnivore Restaurant",
    cuisine: "Nyama Choma & Charcoal Grill",
    category: "African & Local",
    destination: "Langata Road, Nairobi, Kenya",
    hours: "Daily 12:00 PM – 10:30 PM",
    price: 35,
    priceTier: "$$$",
    rating: 4.5,
    reviews: 4120,
    icon: "🔥",
    desc: "Nairobi's legendary open-air 'Beast of a Feast' restaurant where meats are roasted over charcoal on Maasai swords and carved tableside alongside signature Dawa cocktails.",
    dishes: ["Maasai Sword Charcoal Meats", "Roasted Lamb & Pork", "Ostrich & Crocodile Skewers", "Signature Dawa Cocktail", "Vegetarian Feast Menu"],
    images: ["https://s3.tamarind.michaelgift.cloud/live/locations/carnivore/food/01.jpeg"],
    imageAttribution: "Official Restaurant Photograph (tamarind.co.ke)",
    bookingUrl: "https://tamarind.co.ke/carnivore/",
    verified: true,
    source: "Official Restaurant Website (tamarind.co.ke/carnivore)"
  },
  {
    id: "res_10",
    name: "Heaven Restaurant",
    cuisine: "Modern African & Farm-to-Table",
    category: "African & Local",
    destination: "7 KN 29 Street, Kiyovu, Kigali, Rwanda",
    hours: "Daily 7:00 AM – 10:30 PM",
    price: 26,
    priceTier: "$$$",
    rating: 4.7,
    reviews: 1280,
    icon: "🌿",
    desc: "Iconic open-air terrace dining in Kigali serving modern Rwandan and international farm-to-table dishes with panoramic hillside views and local hospitality training.",
    dishes: ["Lake Kivu Sambaza", "Coconut Nile Perch Cakes", "Swahili Kuku Paka", "Modern Rwandan Agatogo", "Crispy Avocado Salad"],
    images: ["https://heavenrwanda.com/app/uploads/2020/12/IMG_0174-scaled-1-1024x768.jpeg"],
    imageAttribution: "Official Restaurant Photograph (heavenrwanda.com)",
    bookingUrl: "https://heavenrwanda.com/",
    verified: true,
    source: "Official Restaurant Website (heavenrwanda.com)"
  },
  {
    id: "res_11",
    name: "Java House",
    cuisine: "East African Coffee House & All-Day Dining",
    category: "Cafes & Casual",
    destination: "Westlands Square, Ring Road, Nairobi, Kenya",
    hours: "Daily 7:00 AM – 9:30 PM",
    price: 16,
    priceTier: "$$",
    rating: 4.5,
    reviews: 1950,
    icon: "🍔",
    desc: "East Africa's flagship coffee and all-day dining house known for freshly roasted Kenyan AA coffee, full breakfasts, gourmet burgers, and Swahili coconut fish curries.",
    dishes: ["Full Java Breakfast", "Kenyan AA Espresso", "Swahili Coconut Fish Curry", "Classic Java Burger", "Hand-Spun Milkshakes"],
    images: ["https://javahouseafrica.com/wp-content/uploads/2025/07/Java-House-Monrovia.png"],
    imageAttribution: "Official Restaurant Photograph (javahouseafrica.com)",
    bookingUrl: "https://javahouseafrica.com/",
    verified: true,
    source: "Official Restaurant Website (javahouseafrica.com)"
  },
  {
    id: "res_12",
    name: "La Colombe",
    cuisine: "Contemporary French-Asian Fine Dining",
    category: "Fine Dining",
    destination: "Silvermist Wine Estate, Constantia, Cape Town, South Africa",
    hours: "Daily Lunch 12:00 PM – 5:30 PM · Dinner 6:00 PM – 8:00 PM",
    price: 110,
    priceTier: "$$$$",
    rating: 4.9,
    reviews: 2150,
    icon: "✨",
    desc: "World-acclaimed Constantia wine estate tasting-menu restaurant blending contemporary French technique with Asian flavors and theatrical tableside presentations.",
    dishes: ["Tuna 'La Colombe'", "Gourmand Tasting Menu", "Springbok & Truffle", "Cape Malay Seafood Course", "Curated Wine Pairing"],
    images: ["https://static.wixstatic.com/media/fc642b_b0e1162107624ee19b4f2d7ef370ee23~mv2.jpg"],
    imageAttribution: "Official Restaurant Photograph (lacolombe.restaurant)",
    bookingUrl: "https://www.lacolombe.restaurant/",
    verified: true,
    source: "Official Restaurant Website (lacolombe.restaurant)"
  },
  {
    id: "res_13",
    name: "Dishoom Covent Garden",
    cuisine: "Bombay Irani Café & Indian",
    category: "Asian & Sushi",
    destination: "12 Upper St Martin's Lane, London, United Kingdom",
    hours: "Mon–Thu 8:00 AM – 11:00 PM · Fri–Sat 8:00 AM – 12:00 AM · Sun 9:00 AM – 11:00 PM",
    price: 42,
    priceTier: "$$$",
    rating: 4.7,
    reviews: 6420,
    icon: "🍛",
    desc: "Acclaimed London Bombay-style Irani café celebrating classic comfort food, famous for 24-hour House Black Daal, Chicken Ruby, Bacon Naan Rolls, and house chai.",
    dishes: ["House Black Daal", "Chicken Ruby", "Bacon Naan Roll", "Okra Fries", "House Chai"],
    images: ["https://cdn.sanity.io/images/daku84np/production/53b1eaaf1ecdb2b5f2c68047ed6bf51e7d28cd60-1200x800.jpg?w=1200&fit=crop&auto=format"],
    imageAttribution: "Official Restaurant Photograph (dishoom.com)",
    bookingUrl: "https://www.dishoom.com/",
    verified: true,
    source: "Official Restaurant Website (dishoom.com)"
  },
  {
    id: "res_14",
    name: "Balthazar",
    cuisine: "Classic French Brasserie",
    category: "Fine Dining",
    destination: "80 Spring Street, SoHo, New York, USA",
    hours: "Daily 7:30 AM – 12:00 AM",
    price: 68,
    priceTier: "$$$$",
    rating: 4.6,
    reviews: 8950,
    icon: "🥖",
    desc: "Iconic SoHo French brasserie famed for its bustling red-banquette dining room, raw seafood tower, steak frites, French onion soup, and artisan Balthazar Bakery breads.",
    dishes: ["Steak Frites", "French Onion Soup", "Le Grand Seafood Plateau", "Duck Confit", "Balthazar Bakery Pastries"],
    images: ["https://balthazarny.com/wp-content/uploads/2013/09/01_BALTHAZAR-EATER-SCENES-Daniel-Krieger-1010_CROP1.jpg"],
    imageAttribution: "Official Restaurant Photograph (balthazarny.com)",
    bookingUrl: "https://balthazarny.com/",
    verified: true,
    source: "Official Restaurant Website (balthazarny.com)"
  },
  {
    id: "res_15",
    name: "Cafesserie",
    cuisine: "European Cafe, Bakery & Bistro",
    category: "Cafes & Casual",
    destination: "Acacia Mall, Kololo, Kampala, Uganda",
    hours: "Daily 7:30 AM – 10:30 PM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "☕",
    desc: "Popular Kampala French-inspired bakery cafe and bistro known for freshly baked croissants, brunch plates, wood-fired pizzas, gourmet sandwiches, and espresso.",
    dishes: ["Artisan Croissants", "Shakshuka Breakfast", "Wood-Fired Pizzas", "Gourmet Sandwiches", "Espresso & Iced Lattes"],
    images: ["https://www.cafesserie.com/assets/media/DSC_1293-scaled-v1.webp"],
    imageAttribution: "Official Restaurant Photograph (cafesserie.com)",
    bookingUrl: "https://www.cafesserie.com/",
    verified: true,
    source: "Official Restaurant Website (cafesserie.com)"
  },
  {
    id: "res_16",
    name: "Café Reze",
    cuisine: "Cafe, Grilled Specials & Fast Casual",
    category: "Cafes & Casual",
    destination: "Kampala, Uganda",
    hours: "Daily 7:30 AM – 10:30 PM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "🍔",
    desc: "Modern Kampala cafe and casual dining spot serving breakfast combos, grilled chicken platters, freshly pressed juices, burgers, and specialty coffees.",
    dishes: ["Breakfast Platters", "Grilled Chicken Combo", "Beef Burgers", "Fresh Juices", "Specialty Coffee"],
    images: ["https://cafereze.com/static/menu/images/og-image.198644d2a851.jpg"],
    imageAttribution: "Official Restaurant Photograph (cafereze.com)",
    bookingUrl: "https://cafereze.com/",
    verified: true,
    source: "Official Restaurant Website (cafereze.com)"
  },
  {
    id: "res_17",
    name: "Antonio's Restaurant & Takeaway",
    cuisine: "Ugandan, Indian, Pizza & Grill",
    category: "Continental & Grill",
    destination: "Kampala Road, Central Division, Kampala, Uganda",
    hours: "Open 24 Hours Daily",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "🍕",
    desc: "24/7 central Kampala landmark restaurant serving Ugandan classics, chargrilled meats, stone-baked pizzas, Indian curries, and all-day breakfast.",
    dishes: ["Chargrilled Chicken", "Wood-Fired Pizzas", "Ugandan Tilapia", "Indian Curries", "24/7 Breakfast"],
    images: ["https://antonios247.com/assets/images/hero.jpg"],
    imageAttribution: "Official Restaurant Photograph (antonios247.com)",
    bookingUrl: "https://antonios247.com/",
    verified: true,
    source: "Official Restaurant Website (antonios247.com)"
  },
  {
    id: "res_18",
    name: "Golden Hill Restaurant & Lounge",
    cuisine: "Rooftop Grill, Seafood & Continental",
    category: "Fine Dining",
    destination: "Tank Hill Road, Muyenga, Kampala, Uganda",
    hours: "Daily 10:00 AM – 11:30 PM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "🥂",
    desc: "Hilltop restaurant and rooftop lounge on Tank Hill in Muyenga offering panoramic 360-degree views of Kampala alongside seafood, steaks, and platters.",
    dishes: ["Mixed Grill Platter", "Grilled Whole Fish", "Prime Beef Steak", "Rooftop Tapas", "Signature Cocktails"],
    images: ["https://goldenhillrestaurant.com/wp-content/uploads/2024/05/aswed.jpg"],
    imageAttribution: "Official Restaurant Photograph (goldenhillrestaurant.com)",
    bookingUrl: "https://goldenhillrestaurant.com/",
    verified: true,
    source: "Official Restaurant Website (goldenhillrestaurant.com)"
  },
  {
    id: "res_19",
    name: "The Hickory Kampala",
    cuisine: "Smokehouse Grill, Steaks & Craft Cocktails",
    category: "Continental & Grill",
    destination: "Kololo, Kampala, Uganda",
    hours: "Daily 12:00 PM – 11:00 PM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "🥩",
    desc: "Contemporary Kololo dining room and bar featuring slow-smoked meats, chargrilled steaks, craft cocktails, and open garden seating.",
    dishes: ["Smoked Brisket", "Dry-Aged Ribeye", "Pork Belly Skewers", "Artisan Burgers", "Craft Cocktails"],
    images: ["https://thehickorykampala.com/wp-content/uploads/2021/04/hickory-slider-1-1.jpg"],
    imageAttribution: "Official Restaurant Photograph (thehickorykampala.com)",
    bookingUrl: "https://thehickorykampala.com/",
    verified: true,
    source: "Official Restaurant Website (thehickorykampala.com)"
  },
  {
    id: "res_20",
    name: "Anderita Beach Restaurant",
    cuisine: "Lakeside Seafood, Ugandan & Grill",
    category: "African & Local",
    destination: "Nambi Road, Entebbe, Uganda",
    hours: "Daily 7:00 AM – 10:30 PM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "🐟",
    desc: "Lake Victoria beachfront restaurant in Entebbe celebrated for fresh grilled Nile perch and whole tilapia served in breezy lakefront gardens.",
    dishes: ["Whole Grilled Tilapia", "Lake Victoria Nile Perch", "Ugandan Luwombo", "Brochettes", "Fresh Tropical Juices"],
    images: ["https://anderitabeachhotel.com/wp-content/uploads/2015/05/featured_image-750x450.jpg"],
    imageAttribution: "Official Restaurant Photograph (anderitabeachhotel.com)",
    bookingUrl: "https://anderitabeachhotel.com/",
    verified: true,
    source: "Official Restaurant Website (anderitabeachhotel.com)"
  },
  {
    id: "res_21",
    name: "The Nile Porch Restaurant",
    cuisine: "Riverside Continental & East African",
    category: "Continental & Grill",
    destination: "Bujagali Falls, Jinja, Uganda",
    hours: "Daily 7:00 AM – 10:00 PM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "🌊",
    desc: "Open-air timber deck restaurant suspended above the River Nile rapids at Bujagali, serving wood-fired pizzas, fresh salads, and Nile-side dinners.",
    dishes: ["Riverfront Wood-Fired Pizza", "Grilled Nile Perch", "Breakfast Deck Platters", "Curries & Pasta", "Sundowner Cocktails"],
    images: ["https://nileporch.com/wp-content/uploads/2022/11/the-nile-porch-river-lodge-og-2.jpg"],
    imageAttribution: "Official Restaurant Photograph (nileporch.com)",
    bookingUrl: "https://nileporch.com/",
    verified: true,
    source: "Official Restaurant Website (nileporch.com)"
  },
  {
    id: "res_22",
    name: "Java House Kampala",
    cuisine: "Coffee House & All-Day Dining",
    category: "Cafes & Casual",
    destination: "Acacia Mall & Village Mall, Kampala, Uganda",
    hours: "Daily 7:00 AM – 9:30 PM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "☕",
    desc: "East African coffee house and all-day restaurant in Kampala serving freshly roasted espresso drinks, hearty breakfasts, gourmet burgers, and pastries.",
    dishes: ["Java Breakfast Platter", "Cappuccino & Espresso", "Classic Beef Burger", "Coconut Fish Curry", "Freshly Baked Pastries"],
    images: ["https://javahouseafrica.com/wp-content/uploads/2024/09/461178600_949342070570178_5643751236783192209_n.jpg"],
    imageAttribution: "Official Restaurant Photograph (javahouseafrica.com)",
    bookingUrl: "https://javahouseafrica.com/",
    verified: true,
    source: "Official Restaurant Website (javahouseafrica.com)"
  },
  {
    id: "res_23",
    name: "All Friends Restaurant & Bar",
    cuisine: "Continental, Pizza & Ugandan Dining",
    category: "Continental & Grill",
    destination: "Plot 2 Jackson Crescent, Jinja, Uganda",
    hours: "Daily 7:00 AM – 10:30 PM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "🍽️",
    desc: "Garden terrace restaurant in Jinja known for stone-baked pizzas, tropical garden breakfasts, fresh Lake Victoria fish, and evening cocktails.",
    dishes: ["Stone-Baked Pizza", "Fresh Nile Perch", "Garden Breakfast", "Thai Red Curry", "Homemade Cakes"],
    images: ["https://www.2friendsjinja.com/wp-content/uploads/elementor/thumbs/DJI_0057-scaled-pv4yght62drcw4rdgay8k10z4qy20oyic8s73d3gn4.jpg"],
    imageAttribution: "Official Restaurant Photograph (2friendsjinja.com)",
    bookingUrl: "https://www.2friendsjinja.com/",
    verified: true,
    source: "Official Restaurant Website (2friendsjinja.com)"
  },
  {
    id: "res_24",
    name: "Baoli Restaurant & Lounge",
    cuisine: "Contemporary Fusion, Asian & Grill",
    category: "Fine Dining",
    destination: "Kololo, Kampala, Uganda",
    hours: "Daily 12:00 PM – 12:00 AM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "🍸",
    desc: "Upscale Kololo dining destination and cocktail lounge combining Mediterranean, Asian-fusion small plates, sushi, and charcoal-grilled mains.",
    dishes: ["Sushi Rolls", "Truffle Beef Tenderloin", "Seafood Platter", "Crispy Duck Bao", "Artisan Cocktails"],
    images: ["https://baolikampala.ug/assets/img/about_bg.jpg"],
    imageAttribution: "Official Restaurant Photograph (baolikampala.ug)",
    bookingUrl: "https://baolikampala.ug/",
    verified: true,
    source: "Official Restaurant Website (baolikampala.ug)"
  },
  {
    id: "res_25",
    name: "Mapenzi Grill Restaurant",
    cuisine: "Ugandan Grill, Nyama Choma & Pizza",
    category: "African & Local",
    destination: "Kamwokya, Kampala, Uganda",
    hours: "Daily 8:00 AM – 11:00 PM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "🔥",
    desc: "Lively Kamwokya grill and restaurant popular for local Ugandan dishes, charcoal-grilled goat and pork platters, wood-fired pizzas, and burgers.",
    dishes: ["Chargrilled Goat Choma", "Pork Ribs Platter", "Grilled Whole Tilapia", "Margherita Pizza", "Loaded Burgers"],
    images: ["https://mapenzigrill.ug/assets/img/banner/2024-10-22/A1.png"],
    imageAttribution: "Official Restaurant Photograph (mapenzigrill.ug)",
    bookingUrl: "https://mapenzigrill.ug/",
    verified: true,
    source: "Official Restaurant Website (mapenzigrill.ug)"
  },
  {
    id: "res_26",
    name: "Middle East Restaurant Uganda",
    cuisine: "Lebanese, Shawarma & Charcoal Grill",
    category: "Continental & Grill",
    destination: "Kampala, Uganda",
    hours: "Daily 10:00 AM – 11:00 PM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "🥙",
    desc: "Authentic Middle Eastern and Lebanese dining spot in Kampala serving wood-charred shish tawook, beef shawarma, mezze dips, and fresh pita.",
    dishes: ["Chicken & Beef Shawarma", "Hummus & Baba Ganoush", "Mixed Grill Skewers", "Falafel Platter", "Baklava & Mint Tea"],
    images: ["https://www.middleeastrestaurantug.com/hero-shawarma.png"],
    imageAttribution: "Official Restaurant Photograph (middleeastrestaurantug.com)",
    bookingUrl: "https://www.middleeastrestaurantug.com/",
    verified: true,
    source: "Official Restaurant Website (middleeastrestaurantug.com)"
  },
  {
    id: "res_27",
    name: "Le Gourmet Delicatessen",
    cuisine: "French Patisserie, Bakery & Deli Cafe",
    category: "Cafes & Casual",
    destination: "Kololo, Kampala, Uganda",
    hours: "Daily 7:30 AM – 8:00 PM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "🥐",
    desc: "Artisan French patisserie, gourmet deli, and cafe in Kololo serving handmade pastries, celebration cakes, cured meats, cheeses, and specialty coffee.",
    dishes: ["French Pastries & Croissants", "Artisan Cheese Boards", "Gourmet Deli Sandwiches", "Fresh Sourdough", "Specialty Espresso"],
    images: ["https://cdn.shopify.com/s/files/1/0512/8870/3144/files/37296D71-A2F1-41C0-9400-E8E759BCF397_d2cc6249-2077-4e7a-92e9-e9f00e5a783c.jpg?v=1738807027"],
    imageAttribution: "Official Restaurant Photograph (legourmetkampala.com)",
    bookingUrl: "https://legourmetkampala.com/",
    verified: true,
    source: "Official Restaurant Website (legourmetkampala.com)"
  },
  {
    id: "res_28",
    name: "Karveli Restaurant & Bakery",
    cuisine: "European Bistro & Artisan Bakery",
    category: "Cafes & Casual",
    destination: "Kampala, Uganda",
    hours: "Daily 7:30 AM – 10:00 PM",
    price: null,
    priceTier: "",
    rating: null,
    reviews: null,
    icon: "🍞",
    desc: "Artisan Kampala bakery and dining room crafting handcrafted breads, pastries, custom cakes, and European-local fusion lunch and breakfast dishes.",
    dishes: ["Artisan Sourdough & Brioche", "All-Day Brunch", "Bakery Pastries", "Grilled Chicken Pasta", "Specialty Coffees"],
    images: ["https://karvelifood.com/wp-content/uploads/2026/05/Slider3.jpg"],
    imageAttribution: "Official Restaurant Photograph (karvelifood.com)",
    bookingUrl: "https://karvelifood.com/",
    verified: true,
    source: "Official Restaurant Website (karvelifood.com)"
  }
];

export function findVerifiedRestaurant(id) {
  return VERIFIED_OFFICIAL_RESTAURANTS.find((r) => r.id === id) || null;
}

export const VERIFIED_UGANDA_HOTELS = [
  {
    id: "stay_1",
    name: "Kampala Serena Hotel",
    type: "Hotel",
    destination: "Kintu Road, Nakasero, Kampala, Uganda",
    desc: "Set in lush tropical gardens in central Kampala, offering luxury rooms, lagoon pool, spa, and multiple dining venues.",
    amenities: ["5-Star Hotel", "Swimming Pool", "Spa & Wellness", "Airport Shuttle", "Multiple Restaurants"],
    images: ["https://image-tc.galaxy.tf/wijpeg-emu7mgfn0p3zbfq2rell7p6gm/swimming-pool-aerial-kshu.jpg?width=2560"],
    imageAttribution: "Official Website (serenahotels.com)",
    bookingUrl: "https://www.serenahotels.com/kampala",
    isDirect: true,
    verified: true,
    source: "Official Property Website (serenahotels.com)"
  },
  {
    id: "stay_2",
    name: "Speke Resort Munyonyo",
    type: "Resort",
    destination: "Wavamunno Road, Munyonyo, Kampala, Uganda",
    desc: "Lakefront resort on the shores of Lake Victoria featuring luxury rooms, Olympic-size pool, equestrian center, and marina.",
    amenities: ["Lake Victoria", "Swimming Pool", "Equestrian Center", "Multiple Restaurants", "Conference Suites"],
    images: ["https://www.spekeresort.com/wp-content/uploads/2025/12/speke-resort-munyonyo-delux-room.jpg"],
    imageAttribution: "Official Website (spekeresort.com)",
    bookingUrl: "https://www.spekeresort.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (spekeresort.com)"
  },
  {
    id: "stay_3",
    name: "Latitude 0 Degrees",
    type: "Hotel",
    destination: "Mobutu Road, Makindye, Kampala, Uganda",
    desc: "Design hotel atop Makindye hill featuring contemporary African art, rooftop pool, co-working spaces, and Lake Victoria views.",
    amenities: ["Rooftop Pool", "Co-working Space", "Gym & Spa", "Free WiFi", "Cocktail Bar"],
    images: ["https://0.thelatitudehotels.com/images/slides/slide1.jpg"],
    imageAttribution: "Official Website (0.thelatitudehotels.com)",
    bookingUrl: "https://0.thelatitudehotels.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (0.thelatitudehotels.com)"
  },
  {
    id: "stay_5",
    name: "Lemala Wildwaters Lodge",
    type: "Lodge",
    destination: "Kalagala Island, River Nile, Jinja, Uganda",
    desc: "Private island lodge on the River Nile connected by boardwalks, offering thatched suites overlooking the Nile rapids.",
    amenities: ["Private Island", "River Nile Views", "Swimming Pool", "All-Inclusive Dining", "Spa"],
    images: ["https://www.lemalacamps.com/app/uploads/2023/03/Lemala-WWL-pool-0827-scaled.jpg"],
    imageAttribution: "Official Website (lemalacamps.com)",
    bookingUrl: "https://www.lemalacamps.com/stay/wildwaters-lodge/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (lemalacamps.com)"
  },
  {
    id: "stay_13",
    name: "Chobe Safari Lodge",
    type: "Lodge",
    destination: "Murchison Falls National Park, Uganda",
    desc: "Safari lodge overlooking the Victoria Nile in Murchison Falls National Park with river-view rooms and tiered pool.",
    amenities: ["Nile River Views", "Tiered Swimming Pool", "Safari Drives", "Spa & Gym"],
    images: ["https://chobelodgeuganda.com/wp-content/uploads/2023/08/KKP-205-copy-3-1024x576.jpg"],
    imageAttribution: "Official Website (chobelodgeuganda.com)",
    bookingUrl: "https://chobelodgeuganda.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (chobelodgeuganda.com)"
  },
  {
    id: "stay_25",
    name: "The Boma Hotel Entebbe",
    type: "Hotel",
    destination: "Entebbe, Uganda",
    desc: "Boutique hotel set in tropical gardens minutes from Entebbe International Airport with swimming pool and garden dining.",
    amenities: ["Boutique Hotel", "Swimming Pool", "Tropical Gardens", "Airport Transfer"],
    images: ["https://www.boma.co.ug/wp-content/uploads/2023/11/boma-6.jpg"],
    imageAttribution: "Official Website (boma.co.ug)",
    bookingUrl: "https://www.boma.co.ug/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (boma.co.ug)"
  },
  {
    id: "stay_26",
    name: "Forest Cottages",
    type: "Lodge",
    destination: "Naguru Hill, Bukoto, Kampala, Uganda",
    desc: "Eco-friendly boutique cottages tucked inside a quiet woodland setting on Naguru Hill in Kampala.",
    amenities: ["Eco Cottages", "Woodland Setting", "Restaurant & Bar", "Free WiFi"],
    images: ["https://forest-cottages.com/wp-content/uploads/2022/03/Forest-Cottages-Bird-Watching-3_.jpg"],
    imageAttribution: "Official Website (forest-cottages.com)",
    bookingUrl: "https://forest-cottages.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (forest-cottages.com)"
  },
  {
    id: "stay_27",
    name: "Mihingo Lodge",
    type: "Lodge",
    destination: "Lake Mburo National Park, Uganda",
    desc: "Luxury safari lodge adjacent to Lake Mburo National Park featuring thatched rooms on wooden platforms and infinity pool.",
    amenities: ["Safari Lodge", "Infinity Pool", "Horseback Safaris", "Park Views"],
    images: ["https://mihingolodge.com/wp-content/uploads/2015/02/slider22.jpg"],
    imageAttribution: "Official Website (mihingolodge.com)",
    bookingUrl: "https://mihingolodge.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (mihingolodge.com)"
  },
  {
    id: "stay_28",
    name: "Fairway Boutique Hotel",
    type: "Hotel",
    destination: "Kafu Road, Nakasero, Kampala, Uganda",
    desc: "Established Kampala boutique hotel opposite the Uganda Golf Course featuring an outdoor pool and garden courtyard.",
    amenities: ["Outdoor Pool", "Courtyard Dining", "Fitness Center", "Free WiFi"],
    images: ["https://fairwayhotel.co.ug/wp-content/uploads/2026/07/executive-001.png"],
    imageAttribution: "Official Website (fairwayhotel.co.ug)",
    bookingUrl: "https://fairwayhotel.co.ug/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (fairwayhotel.co.ug)"
  },
  {
    id: "stay_29",
    name: "Golf Course Hotel",
    type: "Hotel",
    destination: "Yusuf Lule Road, Kampala, Uganda",
    desc: "Full-service Kampala hotel overlooking Uganda Golf Club with spacious rooms, outdoor pool, and fitness club.",
    amenities: ["Golf Course Views", "Swimming Pool", "Fitness Club", "Restaurant & Lounge"],
    images: ["https://golfcoursehotel.com/img/about/about-1.jpg"],
    imageAttribution: "Official Website (golfcoursehotel.com)",
    bookingUrl: "https://golfcoursehotel.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (golfcoursehotel.com)"
  },
  {
    id: "htl_emin",
    name: "Emin Pasha Hotel & Spa",
    type: "Hotel",
    destination: "Plot 27 Akii-Bua Road, Nakasero, Kampala, Uganda",
    desc: "Historic boutique hotel and garden sanctuary in leafy Nakasero featuring spacious suites, outdoor pool, and spa.",
    amenities: ["Boutique Hotel", "Spa Sanctuary", "Outdoor Pool", "Garden Dining"],
    images: ["https://eminpasha.com/opengraph-image?a8cfec4a95753cee"],
    imageAttribution: "Official Website (eminpasha.com)",
    bookingUrl: "https://eminpasha.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (eminpasha.com)"
  },
  {
    id: "htl_onomo",
    name: "Onomo Hotel Kampala",
    type: "Hotel",
    destination: "18A Akii-Bua Road, Nakasero, Kampala, Uganda",
    desc: "Contemporary Nakasero business and leisure hotel offering modern rooms, pool terrace, gym, and rooftop lounge.",
    amenities: ["Swimming Pool", "Fitness Center", "Business Lounge", "Free WiFi"],
    images: ["https://www.onomohotels.com/app/uploads/2023/04/Onomo-Featured-Hotels-Kampala-sm.webp"],
    imageAttribution: "Official Website (onomohotels.com)",
    bookingUrl: "https://www.onomohotels.com/kampala",
    isDirect: true,
    verified: true,
    source: "Official Property Website (onomohotels.com)"
  },
  {
    id: "htl_nilesafari",
    name: "Nile Safari Lodge",
    type: "Lodge",
    destination: "Murchison Falls National Park, Buliisa, Uganda",
    desc: "Eco-luxury lodge along the southern bank of the River Nile offering thatched bandas, infinity pool, and safari excursions.",
    amenities: ["River Nile Frontage", "Infinity Pool", "Luxury Bandas", "Safari Excursions"],
    images: ["https://nilesafarilodge.com/uploads/2026/10/nile-safari-lodge-luxury.jpg"],
    imageAttribution: "Official Website (nilesafarilodge.com)",
    bookingUrl: "https://nilesafarilodge.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (nilesafarilodge.com)"
  },
  {
    id: "htl_mweya",
    name: "Mweya Safari Lodge",
    type: "Lodge",
    destination: "Queen Elizabeth National Park, Kasese, Uganda",
    desc: "Iconic safari lodge on a peninsula in Queen Elizabeth National Park overlooking the Kazinga Channel and Rwenzori peaks.",
    amenities: ["Kazinga Channel Views", "Swimming Pool", "Safari Drives", "Spa & Dining"],
    images: ["https://mweyalodge.wpenginepowered.com/wp-content/uploads/2025/08/M-MWEYA-ASSETS-21-copy-scaled.png"],
    imageAttribution: "Official Website (mweyalodge.com)",
    bookingUrl: "https://mweyalodge.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (mweyalodge.com)"
  },
  {
    id: "htl_paraa",
    name: "Paraa Safari Lodge",
    type: "Lodge",
    destination: "Murchison Falls National Park, Uganda",
    desc: "Classic safari lodge overlooking the River Nile with panoramic verandas, swimming pool, and direct boat cruise access.",
    amenities: ["Nile Overlook", "Swimming Pool", "Boat Launch", "Full-Board Restaurant"],
    images: ["https://paraalodge.wpenginepowered.com/wp-content/uploads/2017/10/falls_lounge-17-65-1-406x241.jpg"],
    imageAttribution: "Official Website (paraalodge.com)",
    bookingUrl: "https://paraalodge.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (paraalodge.com)"
  },
  {
    id: "htl_kyaninga",
    name: "Kyaninga Lodge",
    type: "Lodge",
    destination: "Fort Portal, Kibale Region, Uganda",
    desc: "Handcrafted timber cottages perched on the rim of Lake Kyaninga facing the Rwenzori Mountains near Kibale Forest.",
    amenities: ["Crater Lake Views", "Private Cottages", "Swimming Pool", "Chimpanzee Trekking Base"],
    images: ["https://www.kyaningalodge.com/wp-content/uploads/2023/08/8thdown.jpg"],
    imageAttribution: "Official Website (kyaningalodge.com)",
    bookingUrl: "https://www.kyaningalodge.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (kyaningalodge.com)"
  },
  {
    id: "htl_cassia",
    name: "Cassia Lodge",
    type: "Lodge",
    destination: "Buziga Hill, Kampala, Uganda",
    desc: "Hilltop boutique lodge in Buziga offering sweeping views of Lake Victoria, thatched safari-style rooms, and swimming pool.",
    amenities: ["Lake Victoria Views", "Swimming Pool", "Terrace Restaurant", "Airport Transfers"],
    images: ["https://cassialodge.com/images/hero-driveway.jpg"],
    imageAttribution: "Official Website (cassialodge.com)",
    bookingUrl: "https://cassialodge.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (cassialodge.com)"
  },
  {
    id: "htl_speke_hotel",
    name: "Speke Hotel",
    type: "Hotel",
    destination: "7/9 Nile Avenue, Kampala, Uganda",
    desc: "Historic 1920s central Kampala hotel on Nile Avenue offering heritage suites, Rock Gardens cafe, and business facilities.",
    amenities: ["Heritage Hotel", "Central Nile Avenue", "Rock Gardens Dining", "Free WiFi"],
    images: ["https://www.spekehotel.com/wp-content/uploads/2025/03/Speke-Hotel-Conference-Halls-Dining-Food-Room-Accommodation-1.png"],
    imageAttribution: "Official Website (spekehotel.com)",
    bookingUrl: "https://www.spekehotel.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (spekehotel.com)"
  },
  {
    id: "htl_lepetit",
    name: "Le Petit Village Hotel",
    type: "Hotel",
    destination: "Plot 1272 Ggaba Road, Nsambya, Kampala, Uganda",
    desc: "Intimate luxury boutique hotel in Nsambya housing spa suites, swimming pool, and Le Château Brasserie Belge.",
    amenities: ["Boutique Suites", "Swimming Pool", "Wellness Spa", "Fine Dining"],
    images: ["https://static.wixstatic.com/media/8575db_01bb54e5c6614e8882f3babaa5dde7ef~mv2.jpg/v1/crop/x_74,y_0,w_2236,h_1845/fill/w_474,h_391,al_c,q_80,usm_0.66_1.00_0.01,enc_avif,quality_auto/LPV-09694_edited.jpg"],
    imageAttribution: "Official Website (lepetitvillage.net)",
    bookingUrl: "https://www.lepetitvillage.net/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (lepetitvillage.net)"
  },
  {
    id: "htl_ivys",
    name: "Ivys Hotel",
    type: "Hotel",
    destination: "Sir Albert Cook Road, Wakaliga, Kampala, Uganda",
    desc: "Welcoming Kampala hotel offering comfortable guest rooms, conference halls, health club, and outdoor dining.",
    amenities: ["Guest Rooms", "Conference Hall", "Health Club", "Restaurant & Bar"],
    images: ["https://www.ivyshotel.co.ug/hotelivy/wp-content/uploads/2022/07/bar.jpg"],
    imageAttribution: "Official Website (ivyshotel.co.ug)",
    bookingUrl: "https://www.ivyshotel.co.ug/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (ivyshotel.co.ug)"
  },
  {
    id: "htl_imperial_golf",
    name: "Imperial Golf View Hotel",
    type: "Hotel",
    destination: "Entebbe, Uganda",
    desc: "Lakeside hotel overlooking the Entebbe Golf Course and Lake Victoria, ideal for conferences and Entebbe stopovers.",
    amenities: ["Golf Course Views", "Swimming Pool", "Conference Center", "Near Entebbe Airport"],
    images: ["https://www.imperialhotels.co.ug/assets/img/slider/6.jpg"],
    imageAttribution: "Official Website (imperialhotels.co.ug)",
    bookingUrl: "https://www.imperialhotels.co.ug/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (imperialhotels.co.ug)"
  },
  {
    id: "htl_2friends_ebb",
    name: "2 Friends Beach Hotel Entebbe",
    type: "Hotel",
    destination: "Nambi Road, Entebbe, Uganda",
    desc: "Beachfront boutique hotel on Lake Victoria in Entebbe featuring beachfront terrace dining, swimming pool, and airport pickup.",
    amenities: ["Beachfront", "Swimming Pool", "Airport Transfers", "Lake View Dining"],
    images: ["https://www.2friendshotel.com/wp-content/uploads/2018/03/2friends_entebbe_location_photo.jpg"],
    imageAttribution: "Official Website (2friendshotel.com)",
    bookingUrl: "https://www.2friendshotel.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (2friendshotel.com)"
  },
  {
    id: "htl_khotel",
    name: "K Hotels Entebbe",
    type: "Hotel",
    destination: "Hill Lane, Entebbe, Uganda",
    desc: "Modern 4-star boutique hotel in Entebbe featuring panoramic Lake Victoria views, rooftop dining, pool, and spa.",
    amenities: ["4-Star Hotel", "Lake Victoria Views", "Swimming Pool", "Spa & Rooftop Bar"],
    images: ["https://khotels.ug/images/og/home.jpg"],
    imageAttribution: "Official Website (khotels.ug)",
    bookingUrl: "https://khotels.ug/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (khotels.ug)"
  },
  {
    id: "htl_protea_ebb",
    name: "Protea Hotel Entebbe",
    type: "Hotel",
    destination: "36-40 Sebugwawo Drive, Entebbe, Uganda",
    desc: "Upscale Marriott lakeside hotel on the shores of Lake Victoria minutes from Entebbe Airport with private beach terrace.",
    amenities: ["Marriott International", "Lakefront", "Swimming Pool", "Airport Shuttle"],
    images: ["https://cache.marriott.com/content/dam/marriott-digital/pr/global-brand-exclusive/en_us/photo/unlimited/assets/PR--pr-durka-ariel-hotel-view-24779-37094.jpg"],
    imageAttribution: "Official Website (marriott.com)",
    bookingUrl: "https://www.marriott.com/en-us/hotels/ebbpr-protea-hotel-entebbe/overview/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (marriott.com)"
  },
  {
    id: "htl_sienna",
    name: "Sienna Beach Hotel Entebbe",
    type: "Hotel",
    destination: "Lutembe Beach Road, Entebbe, Uganda",
    desc: "Tranquil Lake Victoria waterfront hotel with landscaped gardens, beachfront rooms, swimming pool, and outdoor dining.",
    amenities: ["Beachfront", "Swimming Pool", "Garden Rooms", "Restaurant & Bar"],
    images: ["https://siennabeachhotel.com/assets/images/front-beach-lake-view-exterior-1290x857.jpg"],
    imageAttribution: "Official Website (siennabeachhotel.com)",
    bookingUrl: "https://siennabeachhotel.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (siennabeachhotel.com)"
  },
  {
    id: "htl_number5",
    name: "Hotel Number 5 Entebbe",
    type: "Hotel",
    destination: "5 Edna Road, Entebbe, Uganda",
    desc: "Intimate luxury boutique hotel in leafy Entebbe offering stylish garden rooms around a private courtyard pool and spa.",
    amenities: ["Boutique Luxury", "Swimming Pool", "Fine Dining", "Spa & Gym"],
    images: ["https://www.hotelnumber5.com/wp-content/uploads/2022/07/numberfive305-720x470.jpg"],
    imageAttribution: "Official Website (hotelnumber5.com)",
    bookingUrl: "https://www.hotelnumber5.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (hotelnumber5.com)"
  },
  {
    id: "htl_gorillaheights",
    name: "Gorilla Heights Lodge",
    type: "Lodge",
    destination: "Nkuringo Sector, Bwindi, Kisoro, Uganda",
    desc: "Luxury eco-lodge atop Nkuringo hill overlooking Bwindi Impenetrable Forest and the Virunga Volcanoes.",
    amenities: ["Bwindi Forest Views", "Heated Pool", "Spa & Restaurant", "Gorilla Trekking Base"],
    images: ["https://newmark-prod.s3.amazonaws.com/attachments/cm1glrertd3rj5x8ibkj1idj0-ghl-aerial-edited-10-resized.1200x675.png"],
    imageAttribution: "Official Website (gorillaheightslodge.com)",
    bookingUrl: "https://www.gorillaheightslodge.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (gorillaheightslodge.com)"
  },
  {
    id: "htl_jinjasailing",
    name: "Jinja Sailing Club",
    type: "Hotel",
    destination: "Nile Crescent, Jinja, Uganda",
    desc: "Historic Lake Victoria waterfront club and hotel in Jinja offering garden chalets, lakeside dining, and boat cruises.",
    amenities: ["Lake Victoria Waterfront", "Restaurant & Bar", "Garden Chalets", "Boat Excursions"],
    images: ["https://www.jinjasailingclub.com/wp-content/uploads/2019/01/jinja-sailing-club-lake-victoria.jpg"],
    imageAttribution: "Official Website (jinjasailingclub.com)",
    bookingUrl: "https://www.jinjasailingclub.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (jinjasailingclub.com)"
  },
  {
    id: "htl_pearl",
    name: "Pearl of Africa Hotel Kampala",
    type: "Hotel",
    destination: "Nakasero Hill, Kampala, Uganda",
    desc: "Iconic luxury tower hotel atop Nakasero Hill offering skyline suites, wellness center, indoor-outdoor pools, and dining.",
    amenities: ["Skyline Suites", "Wellness & Spa", "Swimming Pools", "Fine Dining"],
    images: ["https://www.pearlofafricahotel.com/images/main.jpeg"],
    imageAttribution: "Official Website (pearlofafricahotel.com)",
    bookingUrl: "https://www.pearlofafricahotel.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (pearlofafricahotel.com)"
  }
];

export const VERIFIED_UGANDA_ACCOMMODATION_RENTALS = [
  {
    id: "stay_4",
    name: "Méstil Hotel & Residences",
    type: "Apartment",
    destination: "20 Barracks Drive, Nsambya, Kampala, Uganda",
    desc: "Luxury serviced apartments and hotel residences combining urban comfort, equipped kitchens, wellness spa, and outdoor pool.",
    amenities: ["Serviced Apartments", "Outdoor Pool", "Kitchenette", "Wellness Spa", "Secure Parking"],
    images: ["https://www.mestilhotels.com/uploaded_files/banner/Mestil_Hotels_1_swimmingpool.jpg"],
    imageAttribution: "Official Website (mestilhotels.com)",
    bookingUrl: "https://www.mestilhotels.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (mestilhotels.com)"
  },
  {
    id: "stay_18",
    name: "Speke Apartments Wampewo",
    type: "Apartment",
    destination: "Wampewo Avenue, Kololo, Kampala, Uganda",
    desc: "Luxury serviced apartments in Kololo offering one- to three-bedroom residences, swimming pool, fitness center, and spa.",
    amenities: ["Serviced Apartments", "Swimming Pool", "Fitness Center", "On-site Dining"],
    images: ["https://www.spekeapartments.com/images/img/Speke-Apartments-Wampewo.jpg"],
    imageAttribution: "Official Website (spekeapartments.com)",
    bookingUrl: "https://www.spekeapartments.com/wampewo/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (spekeapartments.com)"
  },
  {
    id: "stay_19",
    name: "Speke Apartments Kitante",
    type: "Apartment",
    destination: "Kitante Close, Kampala, Uganda",
    desc: "Serviced one- and two-bedroom apartments in central Kampala featuring fully equipped kitchens and on-site dining.",
    amenities: ["Full Kitchen", "Living Suites", "On-site Restaurant", "Central Kampala"],
    images: ["https://www.spekeapartments.com/images/img/Speke-Apartments-Kitante.jpg"],
    imageAttribution: "Official Website (spekeapartments.com)",
    bookingUrl: "https://www.spekeapartments.com/kitante/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (spekeapartments.com)"
  },
  {
    id: "stay_20",
    name: "Papyrus Guesthouse Entebbe",
    type: "Guest House",
    destination: "Upper Kiwafu, Entebbe, Uganda",
    desc: "Quiet garden Bed & Breakfast guesthouse 15 minutes from Entebbe Airport offering comfortable rooms and airport transfers.",
    amenities: ["Bed & Breakfast", "Garden Setting", "On-site Dining", "Airport Transfers"],
    images: ["https://nkuringoecocollection.com/wp-content/uploads/2026/02/papyrus_guesthouse_entebbe_room.webp"],
    imageAttribution: "Official Website (nkuringoecocollection.com)",
    bookingUrl: "https://nkuringoecocollection.com/papyrus-guesthouse/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (nkuringoecocollection.com)"
  },
  {
    id: "stay_30",
    name: "Bukoto Heights Apartments",
    type: "Apartment",
    destination: "Bukoto, Kampala, Uganda",
    desc: "Contemporary serviced one- to three-bedroom apartments in Bukoto offering full kitchens, housekeeping, and secure parking.",
    amenities: ["Serviced Apartments", "Full Kitchen", "Housekeeping", "Secure Parking"],
    images: ["https://bukotoheights.com/wp-content/uploads/2023/10/Bukoto-Heights-Apartments-1-1.jpg"],
    imageAttribution: "Official Website (bukotoheights.com)",
    bookingUrl: "https://www.bukotoheights.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (bukotoheights.com)"
  },
  {
    id: "stay_31",
    name: "Gately Inn Entebbe",
    type: "Guest House",
    destination: "Portal Road, Entebbe, Uganda",
    desc: "Boutique garden Bed & Breakfast lodge 15 minutes from Entebbe Airport with open-air dining and tranquil rooms.",
    amenities: ["Bed & Breakfast", "Tropical Gardens", "Restaurant & Bar", "Airport Shuttle"],
    images: ["https://gatelyinn.com/wp-content/uploads/2018/03/gately-hotel-in-entebbe.jpg"],
    imageAttribution: "Official Website (gatelyinn.com)",
    bookingUrl: "https://www.gatelyinn.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (gatelyinn.com)"
  },
  {
    id: "acc_karibu",
    name: "Karibu Guesthouse Entebbe",
    type: "Guest House",
    destination: "84 Nakiwogo Close, Entebbe, Uganda",
    desc: "Intimate boutique guesthouse in leafy Entebbe gardens featuring swimming pool, home-cooked dining, and airport transfers.",
    amenities: ["Boutique Guest House", "Swimming Pool", "Garden Rooms", "Airport Shuttle"],
    images: ["https://www.karibuguesthouse.com/wp-content/uploads/2026/06/Pool-Night-2-scaled.jpg"],
    imageAttribution: "Official Website (karibuguesthouse.com)",
    bookingUrl: "https://www.karibuguesthouse.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (karibuguesthouse.com)"
  },
  {
    id: "acc_crystal",
    name: "Crystal Apartments Entebbe",
    type: "Apartment",
    destination: "Entebbe, Uganda",
    desc: "Fully serviced studio, 1-bedroom, and 2-bedroom lake-view apartments near the UN base and Entebbe Airport.",
    amenities: ["Serviced Apartments", "Lake Views", "Full Kitchen", "In-House Dining"],
    images: ["https://www.crystalapartments.co.ug/wp-content/uploads/2024/11/DSCF1264-scaled.jpg"],
    imageAttribution: "Official Website (crystalapartments.co.ug)",
    bookingUrl: "https://www.crystalapartments.co.ug/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (crystalapartments.co.ug)"
  },
  {
    id: "acc_jetvillas",
    name: "Jet Villas Eco Lodge Entebbe",
    type: "Villa",
    destination: "Katabi, Entebbe, Uganda",
    desc: "Tranquil African-themed eco villas and cottages in Katabi offering private garden rooms and airport transfers.",
    amenities: ["Private Villas", "Eco Lodge", "Garden Setting", "Airport Pickup"],
    images: ["https://jetvillasentebbe.com/wp-content/uploads/2025/06/single-1024x683.jpg"],
    imageAttribution: "Official Website (jetvillasentebbe.com)",
    bookingUrl: "https://jetvillasentebbe.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (jetvillasentebbe.com)"
  },
  {
    id: "acc_edenvillas",
    name: "Eden Villas Bwerenga",
    type: "Villa",
    destination: "Bwerenga, Entebbe-Kampala Corridor, Uganda",
    desc: "Private family-friendly villas and guesthouse suites overlooking Lake Victoria hills with pool and 24/7 security.",
    amenities: ["Private Villas", "Swimming Pool", "24/7 Security", "Self-Catering"],
    images: ["https://edenvillasbwerenga.com/wp-content/uploads/2025/05/1000054375-scaled.jpg"],
    imageAttribution: "Official Website (edenvillasbwerenga.com)",
    bookingUrl: "https://edenvillasbwerenga.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (edenvillasbwerenga.com)"
  },
  {
    id: "acc_vee",
    name: "Vee Serviced Apartments & Hotel",
    type: "Apartment",
    destination: "Bwebajja, Entebbe Road, Uganda",
    desc: "Spacious two-bedroom furnished serviced apartments between Kampala and Entebbe featuring swimming pool and private gardens.",
    amenities: ["2-Bedroom Suites", "Swimming Pool", "Full Kitchen", "Private Gardens"],
    images: ["https://www.veehotelapartments.com/images/section2.jpg"],
    imageAttribution: "Official Website (veehotelapartments.com)",
    bookingUrl: "https://www.veehotelapartments.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (veehotelapartments.com)"
  },
  {
    id: "acc_kasalina",
    name: "Kasalina Gardens",
    type: "Guest House",
    destination: "Kampala-Entebbe Road, Uganda",
    desc: "Peaceful garden guest house and residence offering furnished rooms, courtyard dining, and event lawns.",
    amenities: ["Guest House", "Lush Gardens", "Private Parking", "Free WiFi"],
    images: ["https://kasalinagardens.com/wp-content/uploads/2025/08/image-32.png"],
    imageAttribution: "Official Website (kasalinagardens.com)",
    bookingUrl: "https://kasalinagardens.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (kasalinagardens.com)"
  },
  {
    id: "acc_kololocourts",
    name: "Kololo Courts",
    type: "Guest House",
    destination: "Kololo, Kampala, Uganda",
    desc: "Boutique Kololo accommodation, furnished suites, and garden rooms situated in a calm residential enclave of Kampala.",
    amenities: ["Furnished Suites", "Garden Courtyard", "On-site Dining", "Central Kololo"],
    images: ["https://kololocourts.com/sites/default/files/styles/large/public/2019-01/about-us1_0.jpg?itok=V_7hUvUU"],
    imageAttribution: "Official Website (kololocourts.com)",
    bookingUrl: "https://kololocourts.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (kololocourts.com)"
  },
  {
    id: "acc_malakai",
    name: "Malakai Eco Lodge",
    type: "Lodge",
    destination: "Kitende, Entebbe Road, Uganda",
    desc: "Eco-friendly boutique lodge and cottages surrounded by botanical gardens, koi ponds, and swimming pool near Kampala.",
    amenities: ["Eco Cottages", "Botanical Gardens", "Swimming Pool", "Restaurant"],
    images: ["https://malakaiecolodge.com/images/s1.jpg"],
    imageAttribution: "Official Website (malakaiecolodge.com)",
    bookingUrl: "https://malakaiecolodge.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (malakaiecolodge.com)"
  },
  {
    id: "acc_viavia",
    name: "ViaVia Entebbe",
    type: "Guest House",
    destination: "Katabi, Entebbe, Uganda",
    desc: "Tropical garden guesthouse, glamping tents, and travelers lodge set beside forest wetlands minutes from Entebbe Airport.",
    amenities: ["Garden Rooms & Tents", "Traveler Cafe", "Airport Transfers", "Eco Setting"],
    images: ["https://viavia.world/wp-content/uploads/2022/11/Glamping-banner-smaller-scaled.jpg"],
    imageAttribution: "Official Website (viavia.world)",
    bookingUrl: "https://viavia.world/en/africa/entebbe/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (viavia.world)"
  },
  {
    id: "acc_bushpig",
    name: "Bushpig Backpackers Kampala",
    type: "Hostel",
    destination: "31 Acacia Avenue, Kololo, Kampala, Uganda",
    desc: "Popular Kololo guesthouse and backpackers lodge offering private ensuite rooms, dorms, terrace restaurant, and travel desk.",
    amenities: ["Private & Shared Rooms", "Kololo Location", "Terrace Bar", "Travel Desk"],
    images: ["https://i0.wp.com/bushpigkampala.com/wp-content/uploads/2022/10/bush-pig-backpackers-moh-latif-photography-3-13-Large-1024x683.jpeg?resize=750%2C500&ssl=1"],
    imageAttribution: "Official Website (bushpigkampala.com)",
    bookingUrl: "https://bushpigkampala.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (bushpigkampala.com)"
  },
  {
    id: "acc_entebbebackpackers",
    name: "Entebbe Backpackers",
    type: "Hostel",
    destination: "Entebbe, Uganda",
    desc: "Welcoming traveler guesthouse and budget cottages in Entebbe featuring garden tents, private rooms, and airport pickup.",
    amenities: ["Private Cottages", "Garden Camping", "Airport Shuttle", "Traveler Lounge"],
    images: ["https://entebbebackpackers.com/assets/banner.webp"],
    imageAttribution: "Official Website (entebbebackpackers.com)",
    bookingUrl: "https://entebbebackpackers.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (entebbebackpackers.com)"
  },
  {
    id: "acc_nilevillage",
    name: "Nile Village Hotel & Spa",
    type: "Resort",
    destination: "50-54 Kiira Road, Jinja, Uganda",
    desc: "Spacious Jinja suites, cottages, and apartments featuring tropical gardens, swimming pool, and River Nile proximity.",
    amenities: ["Cottages & Suites", "Swimming Pool", "Spa", "Near Source of the Nile"],
    images: ["https://www.nilevillagehotel.com/blog/jinja-activities.jpg"],
    imageAttribution: "Official Website (nilevillagehotel.com)",
    bookingUrl: "https://www.nilevillagehotel.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (nilevillagehotel.com)"
  },
  {
    id: "acc_naturelodges",
    name: "Nature Lodges Uganda (Bush Lodge)",
    type: "Lodge",
    destination: "Kazinga Channel, Queen Elizabeth NP, Uganda",
    desc: "Eco-friendly bandas and tented stays bordering Queen Elizabeth National Park along the Kazinga Channel.",
    amenities: ["Eco Bandas", "Safari Park Access", "Restaurant", "Bush Views"],
    images: ["https://naturelodgesuganda.com/wp-content/uploads/2026/09/Bush-Lodge-Queen-Elizabeth-1.jpg"],
    imageAttribution: "Official Website (naturelodgesuganda.com)",
    bookingUrl: "https://naturelodgesuganda.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (naturelodgesuganda.com)"
  },
  {
    id: "acc_innophine",
    name: "Innophine Hotel 790",
    type: "Guest House",
    destination: "Entebbe, Uganda",
    desc: "Comfortable Entebbe guesthouse and workshop accommodation offering private en-suite rooms and quiet courtyard dining.",
    amenities: ["Private Rooms", "En-suite Baths", "Courtyard Dining", "Free WiFi"],
    images: ["https://innophinehotel790.com/wp-content/uploads/2018/01/innophine-rooms-750x450.jpg"],
    imageAttribution: "Official Website (innophinehotel790.com)",
    bookingUrl: "https://innophinehotel790.com/",
    isDirect: true,
    verified: true,
    source: "Official Property Website (innophinehotel790.com)"
  }
];

export const VERIFIED_UGANDA_VEHICLE_RENTALS = [
  {
    id: "veh_2",
    name: "Toyota Land Cruiser Prado TX",
    category: "4x4 SUV",
    location: "Kampala, Uganda",
    price: null,
    rentalTerms: "Flexible multi-day, weekly & monthly hire",
    desc: "Full-size 4WD Toyota Land Cruiser Prado TX offered for business travel, city hire, and upcountry rentals across Uganda.",
    specs: ["Full-Time 4WD", "5–7 Seats", "Automatic Transmission", "Air Conditioning"],
    images: ["https://www.carrentaluganda.com/wp-content/uploads/2024/05/toyota-land-cruiser-tx-1200x550.jpg"],
    imageAttribution: "Official Fleet Photo (carrentaluganda.com)",
    bookingUrl: "https://www.carrentaluganda.com/car/toyota-land-cruiser-tx/",
    isDirect: true,
    verified: true,
    source: "Car Rental Uganda (carrentaluganda.com)"
  },
  {
    id: "veh_6",
    name: "Toyota Ipsum MPV",
    category: "Family Minivan",
    location: "Kampala, Uganda",
    price: null,
    rentalTerms: "Daily & weekly family or airport shuttle rental",
    desc: "Comfortable 7-passenger Toyota Ipsum family minivan suited for Kampala driving, airport transfers, and family trips.",
    specs: ["7 Passengers", "Automatic", "Air Conditioning", "City & Highway"],
    images: ["https://www.carrentaluganda.com/wp-content/uploads/2023/11/Toyota-Ipsum.jpg"],
    imageAttribution: "Official Fleet Photo (carrentaluganda.com)",
    bookingUrl: "https://www.carrentaluganda.com/rental-cars/minivan-rental-cars/",
    isDirect: true,
    verified: true,
    source: "Car Rental Uganda (carrentaluganda.com)"
  },
  {
    id: "veh_10",
    name: "Toyota Land Cruiser TZ",
    category: "4x4 SUV",
    location: "Kampala, Uganda",
    price: null,
    rentalTerms: "Short-term & extended 4x4 vehicle hire",
    desc: "Reliable 5-door Toyota Land Cruiser TZ for Kampala business trips and cross-country self-drive or chauffeur hire.",
    specs: ["4WD Land Cruiser", "Automatic", "5–7 Seats", "Comprehensive Insurance"],
    images: ["https://www.carrentaluganda.com/wp-content/uploads/2023/11/Land-cruiser-TZ.jpg"],
    imageAttribution: "Official Fleet Photo (carrentaluganda.com)",
    bookingUrl: "https://www.carrentaluganda.com/car/toyota-land-cruiser-tx/",
    isDirect: true,
    verified: true,
    source: "Car Rental Uganda (carrentaluganda.com)"
  },
  {
    id: "veh_ug_4x4tent",
    name: "Rooftop Tent Land Cruiser V8 (4x4 Uganda)",
    category: "Camping 4x4",
    location: "Kampala & Entebbe, Uganda",
    price: null,
    rentalTerms: "Self-drive camping & national park 4x4 hire",
    desc: "4x4 Toyota Land Cruiser V8 equipped with rooftop camping tent, overland gear, and unlimited mileage across Uganda parks.",
    specs: ["Rooftop Tent", "Full-Time 4WD", "Camping Gear", "Unlimited Mileage"],
    images: ["https://www.4x4uganda.com/wp-content/uploads/2024/03/rooftop-tent-land-cruiser-v8.jpg"],
    imageAttribution: "Official Fleet Photo (4x4uganda.com)",
    bookingUrl: "https://www.4x4uganda.com/",
    isDirect: true,
    verified: true,
    source: "4x4 Uganda (4x4uganda.com)"
  },
  {
    id: "veh_ug_crue",
    name: "Car Rental Uganda Entebbe Fleet",
    category: "4x4 Safari Hire",
    location: "Entebbe, Uganda",
    price: null,
    rentalTerms: "Entebbe airport pickup & nationwide self-drive",
    desc: "Safari-ready 4x4 SUVs, pop-up roof Land Cruisers, and airport transfer cars stationed in Entebbe.",
    specs: ["Entebbe Airport", "4x4 Safari Fleet", "Self-Drive or Chauffeur", "Insurance Included"],
    images: ["https://www.carrentalinuganda.com/wp-content/uploads/2026/06/Car-Rental-Uganda-Entebbe-Slider-.jpg"],
    imageAttribution: "Official Fleet Photo (carrentalinuganda.com)",
    bookingUrl: "https://www.carrentalinuganda.com/",
    isDirect: true,
    verified: true,
    source: "Car Rental Uganda Entebbe (carrentalinuganda.com)"
  },
  {
    id: "veh_ug_4x4kla",
    name: "4x4 Car Hire Kampala",
    category: "4x4 SUV & Road Trip",
    location: "Kampala, Uganda",
    price: null,
    rentalTerms: "Self-drive & driver-guided Kampala hire",
    desc: "Kampala 4x4 car hire agency offering compact SUVs, Land Cruisers, and family tour vehicles across Uganda.",
    specs: ["Kampala Dispatch", "4x4 Fleet", "Family & Safari", "Unlimited Mileage"],
    images: ["https://www.4x4carhirekampala.com/wp-content/uploads/2022/01/family-car-road-trip.jpg"],
    imageAttribution: "Official Fleet Photo (4x4carhirekampala.com)",
    bookingUrl: "https://www.4x4carhirekampala.com/",
    isDirect: true,
    verified: true,
    source: "4x4 Car Hire Kampala (4x4carhirekampala.com)"
  },
  {
    id: "veh_ug_rentacarent",
    name: "Rent a Car Entebbe (Land Cruiser V8)",
    category: "Executive 4x4 SUV",
    location: "Entebbe, Uganda",
    price: null,
    rentalTerms: "Airport delivery & long-term executive SUV hire",
    desc: "Land Cruiser V8 and luxury 4x4 rentals delivered directly to Entebbe International Airport and hotels.",
    specs: ["Land Cruiser V8", "Airport Delivery", "Executive Comfort", "Self-Drive or Driver"],
    images: ["https://rentacarentebbe.com/wp-content/uploads/2022/01/landcruiser-v8-scaled.jpg"],
    imageAttribution: "Official Fleet Photo (rentacarentebbe.com)",
    bookingUrl: "https://www.rentacarentebbe.com/",
    isDirect: true,
    verified: true,
    source: "Rent a Car Entebbe (rentacarentebbe.com)"
  },
  {
    id: "veh_ug_rentacarug",
    name: "Rent a Car Uganda 4x4 Fleet",
    category: "4x4 SUV",
    location: "Kampala, Uganda",
    price: null,
    rentalTerms: "Daily, weekly & monthly 4x4 hire",
    desc: "Nationwide Uganda 4x4 rental provider offering Land Cruisers, RAV4s, safari vans, and rooftop-tent vehicles.",
    specs: ["4x4 Vehicles", "Airport Transfers", "Roadside Assistance", "Flexible Rates"],
    images: ["https://www.rentacaruganda.com/wp-content/uploads/2024/05/4x4-rent-a-car-uganda.jpeg"],
    imageAttribution: "Official Fleet Photo (rentacaruganda.com)",
    bookingUrl: "https://www.rentacaruganda.com/",
    isDirect: true,
    verified: true,
    source: "Rent a Car Uganda (rentacaruganda.com)"
  },
  {
    id: "veh_ug_entebbehire",
    name: "Entebbe Car Hire",
    category: "Car Rental Agency",
    location: "Entebbe International Airport, Uganda",
    price: null,
    rentalTerms: "24/7 Entebbe Airport pickup & drop-off",
    desc: "Direct Entebbe car rental provider supplying station wagons, saloons, and safari 4x4s with fast airport handover.",
    specs: ["Airport Handover", "Saloon & 4x4", "Chauffeur Optional", "Weekly Discounts"],
    images: ["https://entebbecarhire.com/wp-content/uploads/2026/10/contact-us-featured.webp"],
    imageAttribution: "Official Fleet Photo (entebbecarhire.com)",
    bookingUrl: "https://www.entebbecarhire.com/",
    isDirect: true,
    verified: true,
    source: "Entebbe Car Hire (entebbecarhire.com)"
  },
  {
    id: "veh_ug_carrentalent",
    name: "Car Rental Entebbe 4x4",
    category: "4x4 Self Drive",
    location: "Entebbe, Uganda",
    price: null,
    rentalTerms: "Self-drive & guided car hire in Entebbe",
    desc: "Well-maintained 4x4 SUVs, minivans, and safari coasters tailored for Uganda airport pickups and park itineraries.",
    specs: ["Self-Drive 4x4", "Driver Optional", "Minibus & SUV", "Insurance Included"],
    images: ["https://www.carrentalentebbe.com/wp-content/uploads/2023/04/Untitled-design-6.png"],
    imageAttribution: "Official Fleet Photo (carrentalentebbe.com)",
    bookingUrl: "https://www.carrentalentebbe.com/",
    isDirect: true,
    verified: true,
    source: "Car Rental Entebbe (carrentalentebbe.com)"
  },
  {
    id: "veh_ug_ucrs",
    name: "Uganda Car Rental Services (Toyota RAV4)",
    category: "Compact 4x4 SUV",
    location: "Kampala, Uganda",
    price: null,
    rentalTerms: "Self-drive & chauffeur-guided RAV4 hire",
    desc: "Fuel-efficient 4WD Toyota RAV4 fleet in Kampala for city trips, NGO work, and national park self-drive tours.",
    specs: ["4WD Toyota RAV4", "5 Seats", "Unlimited Mileage", "Roadside Support"],
    images: ["https://www.ugandacarrentalservices.com/wp-content/uploads/2020/05/rav4-hire-uganda.jpg"],
    imageAttribution: "Official Fleet Photo (ugandacarrentalservices.com)",
    bookingUrl: "https://www.ugandacarrentalservices.com/",
    isDirect: true,
    verified: true,
    source: "Uganda Car Rental Services (ugandacarrentalservices.com)"
  },
  {
    id: "veh_ug_rentadriver",
    name: "Rent A Driver Uganda",
    category: "Chauffeur & 4x4 Hire",
    location: "Kampala & Entebbe, Uganda",
    price: null,
    rentalTerms: "Car hire with experienced local driver-guide",
    desc: "Dedicated 4x4 vehicles paired with English-speaking Ugandan driver-guides for corporate trips and upcountry travel.",
    specs: ["Driver Included", "4x4 Fleet", "Airport Meet & Greet", "Upcountry Coverage"],
    images: ["https://www.rentadriveruganda.com/wp-content/uploads/2025/01/uganda-car-rental-with-a-driver.webp"],
    imageAttribution: "Official Fleet Photo (rentadriveruganda.com)",
    bookingUrl: "https://www.rentadriveruganda.com/",
    isDirect: true,
    verified: true,
    source: "Rent A Driver Uganda (rentadriveruganda.com)"
  },
  {
    id: "veh_ug_entebbeair",
    name: "Entebbe Airport Car Rental",
    category: "Airport 4x4 Hire",
    location: "Entebbe International Airport, Uganda",
    price: null,
    rentalTerms: "Instant airport arrival handover",
    desc: "Dedicated 4x4 Toyota RAV4 and Land Cruiser rentals positioned at Entebbe Airport for immediate departure.",
    specs: ["Terminal Pickup", "4x4 Toyota Fleet", "Comprehensive Insurance", "24/7 Support"],
    images: ["https://www.entebbeairportcarrental.com/wp-content/uploads/2024/06/4x4-Toyota-Rav-4.jpg"],
    imageAttribution: "Official Fleet Photo (entebbeairportcarrental.com)",
    bookingUrl: "https://www.entebbeairportcarrental.com/",
    isDirect: true,
    verified: true,
    source: "Entebbe Airport Car Rental (entebbeairportcarrental.com)"
  },
  {
    id: "veh_ug_selfdrive_hilux",
    name: "Self Drive Uganda (Toyota Hilux 4x4)",
    category: "4x4 Pickup & Overland",
    location: "Kampala, Uganda",
    price: null,
    rentalTerms: "Overland 4x4 & rooftop tent rentals",
    desc: "Rugged 4WD Toyota Hilux double-cab pickups and expedition trucks outfitted for remote Uganda routes.",
    specs: ["4WD Double Cab", "Overland Ready", "Camping Kit Option", "Unlimited Mileage"],
    images: ["https://www.selfdriveuganda.com/wp-content/uploads/2024/11/toyota-hulix-rental.jpg"],
    imageAttribution: "Official Fleet Photo (selfdriveuganda.com)",
    bookingUrl: "https://www.selfdriveuganda.com/",
    isDirect: true,
    verified: true,
    source: "Self Drive Uganda (selfdriveuganda.com)"
  },
  {
    id: "veh_ug_selfdrive_rav4",
    name: "Self Drive Uganda (Toyota RAV4 4x4)",
    category: "Compact 4x4 SUV",
    location: "Kampala & Entebbe, Uganda",
    price: null,
    rentalTerms: "Budget self-drive & city rental",
    desc: "Automatic 4WD Toyota RAV4 ideal for couples and solo travelers exploring Kampala, Jinja, and Uganda parks.",
    specs: ["Automatic 4WD", "5 Doors", "Fuel Efficient", "Cross-Country Ready"],
    images: ["https://www.selfdriveuganda.com/wp-content/uploads/2020/02/rAV-4-SHORT-600x317.jpg"],
    imageAttribution: "Official Fleet Photo (selfdriveuganda.com)",
    bookingUrl: "https://www.selfdriveuganda.com/car-rental-fleet/toyota-rav4/",
    isDirect: true,
    verified: true,
    source: "Self Drive Uganda (selfdriveuganda.com)"
  },
  {
    id: "veh_ug_carhire",
    name: "Car Hire Uganda (RAV4 4x4 Fleet)",
    category: "4x4 Self Drive",
    location: "Kampala, Uganda",
    price: null,
    rentalTerms: "Self-drive & corporate car hire across Uganda",
    desc: "Kampala self-drive car rental fleet featuring 4x4 Toyota RAV4s, Prados, and safari vans with full support.",
    specs: ["Self-Drive 4x4", "Airport Transfers", "24/7 Breakdown Cover", "Flexible Terms"],
    images: ["https://i0.wp.com/www.carhireuganda.com/wp-content/uploads/2023/04/Toyota-Rav4-Car-Hire-Uganda.jpg?fit=900%2C650&ssl=1"],
    imageAttribution: "Official Fleet Photo (carhireuganda.com)",
    bookingUrl: "https://www.carhireuganda.com/",
    isDirect: true,
    verified: true,
    source: "Car Hire Uganda (carhireuganda.com)"
  },
  {
    id: "veh_ug_avis",
    name: "Avis Car Rental (SUV Fleet)",
    category: "International Car Rental",
    location: "Kampala & Entebbe, Uganda",
    price: null,
    rentalTerms: "Corporate, airport & daily SUV rentals",
    desc: "Regional East Africa Avis car rental fleet offering insured SUVs and sedans for business and executive travel.",
    specs: ["SUV & Sedan", "Airport Service", "Corporate Accounts", "24/7 Support"],
    images: ["https://www.avis.co.ke/images/suv.jpg"],
    imageAttribution: "Official Fleet Photo (avis.co.ke)",
    bookingUrl: "https://www.avis.co.ke/",
    isDirect: true,
    verified: true,
    source: "Avis East Africa (avis.co.ke)"
  }
];

export const VERIFIED_UGANDA_TRIPS = [
  {
    id: "tr_1",
    name: "Uganda Gorilla & Wildlife Safari",
    location: "Bwindi & Queen Elizabeth, Uganda",
    country: "Uganda",
    duration: "12 Days",
    price: null,
    desc: "Private guided expedition across Uganda's premier national parks featuring mountain gorilla trekking, chimpanzee tracking, and Kazinga Channel boat safaris.",
    highlights: ["12 Days", "Bwindi Forest", "Gorilla Trekking", "Guided Safari"],
    images: ["https://www.nkuringosafaris.com/wp-content/uploads/2026/08/africa-safari-adventure-nkuringo-uganda.webp"],
    imageAttribution: "Official Operator Photo (nkuringosafaris.com)",
    bookingUrl: "https://www.nkuringosafaris.com/",
    verified: true,
    source: "Nkuringo Safaris (nkuringosafaris.com)"
  },
  {
    id: "tr_5",
    name: "Jinja & Source of the Nile Trip",
    location: "Jinja, Uganda",
    country: "Uganda",
    duration: "3 Days",
    price: null,
    desc: "Getaway to Jinja for Source of the Nile boat excursions, Bujagali rapids, Mabira Forest stopovers, and lakeside relaxation.",
    highlights: ["3 Days", "Source of the Nile", "Jinja Town", "Weekend Trip"],
    images: ["https://www.4x4uganda.com/wp-content/uploads/2019/04/jinja-nile-bridge.jpg"],
    imageAttribution: "Official Photo (4x4uganda.com)",
    bookingUrl: "https://www.4x4uganda.com/rental-locations/jinja.html",
    verified: true,
    source: "4x4 Uganda (4x4uganda.com)"
  },
  {
    id: "tr_explore_gorilla",
    name: "Explore Uganda — Gorilla Trekking Experience",
    location: "Bwindi & Mgahinga, Southwestern Uganda",
    country: "Uganda",
    duration: "Official Tourism Board Guide",
    price: null,
    desc: "Official Uganda Tourism Board guide to mountain gorilla trekking circuits, park permits, and community trails in southwestern Uganda.",
    highlights: ["Uganda Tourism Board", "Mountain Gorillas", "Permits & Trails", "Conservation"],
    images: ["https://exploreuganda.com/wp-content/uploads/2025/09/Gorilla-Trekking.jpg"],
    imageAttribution: "Official Photo (exploreuganda.com)",
    bookingUrl: "https://exploreuganda.com/",
    verified: true,
    source: "Uganda Tourism Board (exploreuganda.com)"
  },
  {
    id: "tr_uwa_parks",
    name: "Uganda Wildlife Authority — National Parks",
    location: "Nationwide Parks & Reserves, Uganda",
    country: "Uganda",
    duration: "Parks & Permits",
    price: null,
    desc: "Statutory portal for Uganda's 10 national parks and 12 wildlife reserves, gorilla and chimpanzee permits, and ranger-guided activities.",
    highlights: ["10 National Parks", "Official Park Permits", "Ranger Guided", "Wildlife Authority"],
    images: ["https://ugandawildlife.org/wp-content/uploads/2022/12/UWA-Rangers.jpeg"],
    imageAttribution: "Official Photo (ugandawildlife.org)",
    bookingUrl: "https://ugandawildlife.org/",
    verified: true,
    source: "Uganda Wildlife Authority (ugandawildlife.org)"
  },
  {
    id: "tr_ngamba",
    name: "Ngamba Island Chimpanzee Sanctuary",
    location: "Ngamba Island, Lake Victoria, Entebbe, Uganda",
    country: "Uganda",
    duration: "Half-Day & Full-Day Boat Trips",
    price: null,
    desc: "Chimpanzee Trust island sanctuary on Lake Victoria reachable by speedboat from Entebbe, offering feeding viewings and conservation tours.",
    highlights: ["Rescued Chimpanzees", "Lake Victoria Boat", "Entebbe Departure", "Sanctuary"],
    images: ["https://media.chimpanzeetrust.org/t/chimp/v1773955336/ngamba-large_ysprp3.jpg"],
    imageAttribution: "Official Photo (ngambaisland.org)",
    bookingUrl: "https://ngambaisland.org/",
    verified: true,
    source: "Ngamba Island Sanctuary (ngambaisland.org)"
  },
  {
    id: "tr_ndere",
    name: "Ndere Cultural Centre",
    location: "Plot 4505 Kira Road, Ntinda, Kampala, Uganda",
    country: "Uganda",
    duration: "Evening Performances & Cultural Tours",
    price: null,
    desc: "Home of the Ndere Troupe showcasing traditional Ugandan music, dance, storytelling, and heritage dinners in an amphitheater.",
    highlights: ["Cultural Showcase", "Traditional Dance", "Amphitheater", "Kampala"],
    images: ["https://ndere.com/wp-content/uploads/2026/02/042A7933-scaled.png"],
    imageAttribution: "Official Photo (ndere.com)",
    bookingUrl: "https://ndere.com/",
    verified: true,
    source: "Ndere Cultural Centre (ndere.com)"
  },
  {
    id: "tr_adrift",
    name: "Adrift Uganda — Nile White Water Rafting",
    location: "Kalagala & River Nile, Jinja, Uganda",
    country: "Uganda",
    duration: "Full-Day & Half-Day Adventures",
    price: null,
    desc: "Grade 5 white-water rafting, kayaking, river boarding, and adventure expeditions along the Nile rapids near Jinja.",
    highlights: ["Grade 5 Rafting", "River Nile", "Adventure Sports", "Jinja"],
    images: ["https://www.adrift.ug/app/uploads/2022/09/team-building-rafting-4-min-683x1024.jpg"],
    imageAttribution: "Official Photo (adrift.ug)",
    bookingUrl: "https://www.adrift.ug/",
    verified: true,
    source: "Adrift Uganda (adrift.ug)"
  },
  {
    id: "tr_nile_explorers",
    name: "Nile River Explorers — Rafting & Kayaking",
    location: "Bujagali, Jinja, Uganda",
    country: "Uganda",
    duration: "Full-Day Nile Excursions",
    price: null,
    desc: "Veteran Nile river operator running full-day and half-day white-water rafting trips, tubing, and riverside camp stays.",
    highlights: ["White-Water Rafting", "Nile Rapids", "Kayaking", "Bujagali"],
    images: ["https://b-cdn.springnest.com/media/img/hx/hair_of_the_dog_540f4dc0.jpg?aspect_ratio=1200%3A630&width=1200"],
    imageAttribution: "Official Photo (raftafrica.com)",
    bookingUrl: "https://raftafrica.com/",
    verified: true,
    source: "Nile River Explorers (raftafrica.com)"
  },
  {
    id: "tr_bwindi",
    name: "Bwindi Impenetrable National Park",
    location: "Kanungu, Kabale & Kisoro, Uganda",
    country: "Uganda",
    duration: "3–5 Day Gorilla Treks",
    price: null,
    desc: "UNESCO World Heritage rainforest sheltering nearly half of the world's remaining mountain gorillas alongside forest trails and birding.",
    highlights: ["UNESCO Heritage", "Gorilla Habituation", "Forest Nature Walks", "Batwa Experience"],
    images: ["https://www.bwindiforestnationalpark.com/wp-content/uploads/2008/09/bwindi-forest-2.jpg"],
    imageAttribution: "Official Photo (bwindiforestnationalpark.com)",
    bookingUrl: "https://www.bwindiforestnationalpark.com/",
    verified: true,
    source: "Bwindi Park Guide (bwindiforestnationalpark.com)"
  },
  {
    id: "tr_rwenzori",
    name: "Rwenzori Mountains National Park",
    location: "Kasese, Western Uganda",
    country: "Uganda",
    duration: "1–8 Day Mountain Treks",
    price: null,
    desc: "UNESCO-listed 'Mountains of the Moon' featuring equatorial glaciers, Margherita Peak expeditions, and alpine valley hikes.",
    highlights: ["Mountains of the Moon", "Alpine Trekking", "Margherita Peak", "UNESCO Site"],
    images: ["https://www.rwenzorimountainsnationalpark.com/wp-content/uploads/2022/03/mountain-climbing.jpg"],
    imageAttribution: "Official Photo (rwenzorimountainsnationalpark.com)",
    bookingUrl: "https://www.rwenzorimountainsnationalpark.com/",
    verified: true,
    source: "Rwenzori Park Guide (rwenzorimountainsnationalpark.com)"
  },
  {
    id: "tr_murchison",
    name: "Murchison Falls National Park",
    location: "Masindi & Nwoya, Northwestern Uganda",
    country: "Uganda",
    duration: "2–4 Day Wildlife Safaris",
    price: null,
    desc: "Uganda's largest national park bisected by the Victoria Nile plunging through a 7-meter gorge, featuring boat safaris and Big Five game drives.",
    highlights: ["Murchison Falls", "Nile Boat Cruise", "Savannah Game Drives", "Ziwa Rhino Route"],
    images: ["https://www.murchisonfallsnationalpark.com/wp-content/uploads/2024/04/murchisonmurchison-700x467.jpg"],
    imageAttribution: "Official Photo (murchisonfallsnationalpark.com)",
    bookingUrl: "https://www.murchisonfallsnationalpark.com/",
    verified: true,
    source: "Murchison Falls Park Guide (murchisonfallsnationalpark.com)"
  },
  {
    id: "tr_kibale",
    name: "Kibale Forest National Park",
    location: "Fort Portal, Kabarole, Uganda",
    country: "Uganda",
    duration: "2–3 Day Primate Trips",
    price: null,
    desc: "East Africa's primate capital housing 13 primate species including chimpanzee tracking in Kanyanchu and Bigodi Wetland walks.",
    highlights: ["Chimpanzee Tracking", "Bigodi Wetlands", "13 Primate Species", "Fort Portal"],
    images: ["https://www.kibaleforestnationalpark.com/wp-content/uploads/chimpanzee-kibale.jpg"],
    imageAttribution: "Official Photo (kibaleforestnationalpark.com)",
    bookingUrl: "https://www.kibaleforestnationalpark.com/",
    verified: true,
    source: "Kibale Forest Park Guide (kibaleforestnationalpark.com)"
  },
  {
    id: "tr_queenelizabeth",
    name: "Queen Elizabeth National Park",
    location: "Kasese & Rubirizi, Western Uganda",
    country: "Uganda",
    duration: "3–4 Day Classic Safaris",
    price: null,
    desc: "Diverse savannah and crater-lake park famous for Kazinga Channel hippo cruises, Ishasha tree-climbing lions, and Kyambura Gorge chimps.",
    highlights: ["Kazinga Channel Boat", "Tree-Climbing Lions", "Crater Lakes", "Game Drives"],
    images: ["https://www.queenelizabethnationalpark.com/wp-content/uploads/2020/07/queen-eliz.jpg"],
    imageAttribution: "Official Photo (queenelizabethnationalpark.com)",
    bookingUrl: "https://www.queenelizabethnationalpark.com/",
    verified: true,
    source: "Queen Elizabeth Park Guide (queenelizabethnationalpark.com)"
  },
  {
    id: "tr_kidepo",
    name: "Kidepo Valley National Park",
    location: "Kaabong, Northeastern Uganda",
    country: "Uganda",
    duration: "4–5 Day Wilderness Safaris",
    price: null,
    desc: "Remote rugged savannah valley bordering South Sudan and Kenya featuring Narus Valley wildlife, ostriches, cheetahs, and Karamojong culture.",
    highlights: ["Narus Valley", "Wilderness Savannah", "Cheetah & Ostrich", "Cultural Visits"],
    images: ["https://www.kideponationalpark.com/wp-content/uploads/2016/11/kidepooo-1350x500.jpg"],
    imageAttribution: "Official Photo (kideponationalpark.com)",
    bookingUrl: "https://www.kideponationalpark.com/",
    verified: true,
    source: "Kidepo Park Guide (kideponationalpark.com)"
  },
  {
    id: "tr_mgahinga",
    name: "Mgahinga Gorilla National Park",
    location: "Kisoro, Southwestern Uganda",
    country: "Uganda",
    duration: "2–3 Day Gorilla & Volcano Trips",
    price: null,
    desc: "Virunga volcano sanctuary offering mountain gorilla tracking, rare golden monkey treks, and hikes up Mount Sabinyo, Gahinga, and Muhavura.",
    highlights: ["Golden Monkeys", "Virunga Volcanoes", "Gorilla Trekking", "Batwa Trail"],
    images: ["https://www.mgahingagorillanationalpark.com/wp-content/uploads/2020/01/mgahinga-silverback-gorilla-768x288.jpg"],
    imageAttribution: "Official Photo (mgahingagorillanationalpark.com)",
    bookingUrl: "https://www.mgahingagorillanationalpark.com/",
    verified: true,
    source: "Mgahinga Park Guide (mgahingagorillanationalpark.com)"
  },
  {
    id: "tr_mtelgon",
    name: "Mount Elgon National Park",
    location: "Mbale & Kapchorwa, Eastern Uganda",
    country: "Uganda",
    duration: "1–5 Day Waterfall & Caldera Hikes",
    price: null,
    desc: "Extinct shield volcano boasting the world's largest volcanic caldera, Sipi waterfalls nearby, caves, and Wagagai peak trails.",
    highlights: ["Caldera Trails", "Wagagai Peak", "Waterfalls", "Eastern Uganda"],
    images: ["https://www.mountelgonnationalpark.com/wp-content/uploads/2019/03/Mount-Elgon.jpg"],
    imageAttribution: "Official Photo (mountelgonnationalpark.com)",
    bookingUrl: "https://www.mountelgonnationalpark.com/",
    verified: true,
    source: "Mount Elgon Park Guide (mountelgonnationalpark.com)"
  },
  {
    id: "tr_semuliki",
    name: "Semuliki National Park",
    location: "Bundibugyo, Western Uganda",
    country: "Uganda",
    duration: "1–2 Day Hot Springs & Forest Tours",
    price: null,
    desc: "Lowland tropical rainforest park famed for Sempaya boiling hot springs, Central African bird species, and scenic Albertine Rift drives.",
    highlights: ["Sempaya Hot Springs", "Tropical Rainforest", "400+ Bird Species", "Rift Valley"],
    images: ["https://www.semulikinationalpark.com/wp-content/uploads/2022/06/semuliki-national-park.png"],
    imageAttribution: "Official Photo (semulikinationalpark.com)",
    bookingUrl: "https://www.semulikinationalpark.com/",
    verified: true,
    source: "Semuliki Park Guide (semulikinationalpark.com)"
  },
  {
    id: "tr_safarisug",
    name: "Achieve Global Safaris — Uganda Tours",
    location: "Kampala, Uganda",
    country: "Uganda",
    duration: "3–14 Day Guided Safaris",
    price: null,
    desc: "Kampala tour operator arranging bespoke primate tracking, wildlife safaris, cultural circuits, and East Africa itineraries.",
    highlights: ["Primate Tracking", "Wildlife Safaris", "Custom Itineraries", "Local Guides"],
    images: ["https://www.safaris-uganda.com/wp-content/uploads/2019/10/ggg-1500x650.jpg"],
    imageAttribution: "Official Operator Photo (safaris-uganda.com)",
    bookingUrl: "https://www.safaris-uganda.com/",
    verified: true,
    source: "Achieve Global Safaris (safaris-uganda.com)"
  },
  {
    id: "tr_martyrs",
    name: "Uganda Martyrs Catholic Shrine Namugongo",
    location: "Namugongo, Wakiso, Uganda",
    country: "Uganda",
    duration: "Half-Day Heritage & Pilgrimage Visit",
    price: null,
    desc: "Iconic basilica and pilgrimage sanctuary in Namugongo featuring distinctive 22-pillar architecture, lakeside amphitheater, and museum grounds.",
    highlights: ["Heritage Landmark", "Minor Basilica", "Namugongo", "Guided Grounds"],
    images: ["https://ugandamartyrsshrine.org.ug/images/slider/cache/74ba5fd0d8266d38a6909139cc616508/Amecea.jpg"],
    imageAttribution: "Official Shrine Photo (ugandamartyrsshrine.org.ug)",
    bookingUrl: "https://ugandamartyrsshrine.org.ug/",
    verified: true,
    source: "Uganda Martyrs Shrine (ugandamartyrsshrine.org.ug)"
  },
  {
    id: "tr_gorillatrek_ug",
    name: "Gorilla Trekking Uganda — Primate Safaris",
    location: "Kampala & Bwindi, Uganda",
    country: "Uganda",
    duration: "3–10 Day Gorilla & Chimp Tours",
    price: null,
    desc: "Guided Uganda gorilla trekking and savannah expeditions linking Entebbe, Bwindi, Kibale, and Queen Elizabeth National Park.",
    highlights: ["Gorilla Permits", "Chimpanzee Walks", "Private 4x4", "Guided Tours"],
    images: ["https://www.gorillatrekkinguganda.com/wp-content/uploads/2026/10/trek-rwanda-gorillas-3-768x768.png"],
    imageAttribution: "Official Operator Photo (gorillatrekkinguganda.com)",
    bookingUrl: "https://www.gorillatrekkinguganda.com/",
    verified: true,
    source: "Gorilla Trekking Uganda (gorillatrekkinguganda.com)"
  }
];

export const VERIFIED_UGANDA_SERVICES = [
  {
    id: "srv_ug_kampalahosp",
    name: "Kampala Hospital",
    provider: "Kampala Hospital Specialists",
    type: "Multi-Specialty Hospital & Clinics",
    category: "Physio & Home Nurse",
    destination: "6C Makindu Close, Kololo, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🏥",
    desc: "Private multi-specialty hospital in Kololo offering outpatient clinics, physiotherapy, diagnostics, imaging, and 24-hour emergency care.",
    amenities: ["24/7 Emergency", "Physiotherapy", "Lab & Imaging", "Specialist Clinics"],
    images: ["https://kampalahospital.com/wp-content/uploads/2023/02/OPD-1.jpg"],
    imageAttribution: "Official Website (kampalahospital.com)",
    bookingUrl: "https://kampalahospital.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (kampalahospital.com)"
  },
  {
    id: "srv_ug_nakaserohosp",
    name: "Nakasero Hospital",
    provider: "Nakasero Hospital Clinical Team",
    type: "Medical Care, Lab & Physiotherapy",
    category: "Physio & Home Nurse",
    destination: "14A Akii-Bua Road, Nakasero, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🩺",
    desc: "Accredited Kampala hospital providing general practice, specialist consultations, diagnostics laboratory, and physiotherapy.",
    amenities: ["Diagnostics Lab", "Outpatient Care", "Physiotherapy", "24/7 Care"],
    images: ["https://nakaserohospital.com/wp-content/uploads/2026/08/web-dimesion.png"],
    imageAttribution: "Official Website (nakaserohospital.com)",
    bookingUrl: "https://nakaserohospital.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (nakaserohospital.com)"
  },
  {
    id: "srv_ug_pandental",
    name: "Pan Dental Surgery",
    provider: "Pan Dental Surgery Specialists",
    type: "Dental Clinic, Implants & Orthodontics",
    category: "Dental & Home Lab",
    destination: "Buganda Road, Nakasero, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🦷",
    desc: "Full-service dental clinic in Kampala providing preventive dentistry, orthodontics, root canals, oral surgery, and whitening.",
    amenities: ["General & Cosmetic", "Orthodontics", "Digital X-Ray", "Appointment Booking"],
    images: ["https://pandentalsurgery.com/wp-content/uploads/2024/03/073A7675-1-scaled.jpg"],
    imageAttribution: "Official Website (pandentalsurgery.com)",
    bookingUrl: "https://pandentalsurgery.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (pandentalsurgery.com)"
  },
  {
    id: "srv_ug_primecare",
    name: "Primecare Dental Clinics",
    provider: "Primecare Dental Practitioners",
    type: "Family & Cosmetic Dental Care",
    category: "Dental & Home Lab",
    destination: "Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "😁",
    desc: "Modern dental practice in Kampala offering scaling, fillings, crowns, pediatric dentistry, and emergency dental treatments.",
    amenities: ["Family Dentistry", "Emergency Dental", "Crowns & Implants", "Online Booking"],
    images: ["https://primecaredentalclinics.com/images/slider/slide-1.jpg"],
    imageAttribution: "Official Website (primecaredentalclinics.com)",
    bookingUrl: "https://primecaredentalclinics.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (primecaredentalclinics.com)"
  },
  {
    id: "srv_ug_kaysdental",
    name: "Kay's Dental Clinic",
    provider: "Kay's Dental Team",
    type: "Family, Cosmetic & Implant Dentistry",
    category: "Dental & Home Lab",
    destination: "Kamwokya & Parliament Ave, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🪥",
    desc: "Kampala dental clinic with Kamwokya and central branches specializing in dental implants, braces, whitening, and family checkups.",
    amenities: ["Two Kampala Branches", "Braces & Implants", "Teeth Whitening", "Walk-In & Appointments"],
    images: ["https://kaysdentalclinic.com/wp-content/uploads/slider/cache/1ae155c1e4044b6f5096ed4f050337ee/welcome-to-Kays-Dental.jpg"],
    imageAttribution: "Official Website (kaysdentalclinic.com)",
    bookingUrl: "https://kaysdentalclinic.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (kaysdentalclinic.com)"
  },
  {
    id: "srv_ug_kampalavets",
    name: "Kampala Veterinary Surgery",
    provider: "Licensed Veterinary Surgeons",
    type: "Veterinary Clinic, Pet Vaccinations & Relocation",
    category: "Pet Care & Vet",
    destination: "Kololo, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🐾",
    desc: "Small-animal veterinary practice in Kampala offering pet consultations, vaccinations, surgery, grooming, and international pet travel.",
    amenities: ["Vaccinations", "Veterinary Surgery", "Pet Diagnostics", "Pet Travel Docs"],
    images: ["https://kampalavets.com/images/Untitled-1.png"],
    imageAttribution: "Official Website (kampalavets.com)",
    bookingUrl: "https://kampalavets.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (kampalavets.com)"
  },
  {
    id: "srv_ug_wamuco",
    name: "Wamuco Motors (U) Ltd",
    provider: "Wamuco Auto Mechanics",
    type: "Auto Repair, Tyres & Vehicle Diagnostics",
    category: "Auto Repair & Towing",
    destination: "6th Street, Industrial Area, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🔧",
    desc: "Established Kampala automotive workshop offering routine vehicle servicing, panel beating, computerized diagnostics, and tyre alignment.",
    amenities: ["Computerized Diagnostics", "Body & Paint", "Tyre Alignment", "Engine Servicing"],
    images: ["https://www.wamuco.co.ug/images/demo/slider/bg4.jpg"],
    imageAttribution: "Official Website (wamuco.co.ug)",
    bookingUrl: "https://www.wamuco.co.ug/",
    isDirect: true,
    verified: true,
    source: "Official Website (wamuco.co.ug)"
  },
  {
    id: "srv_ug_motorcare",
    name: "Motorcare Uganda Service Centre",
    provider: "Motorcare Certified Technicians",
    type: "Authorized Auto Maintenance & Repair",
    category: "Auto Repair & Towing",
    destination: "Plot 95 Jinja Road, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🚗",
    desc: "Authorized Kampala vehicle service center providing scheduled maintenance, genuine parts replacement, and fleet servicing.",
    amenities: ["Genuine Parts", "Fleet Maintenance", "Jinja Road Workshop", "Certified Techs"],
    images: ["https://motorcareuganda.com/uploads/home/hyundai.jpg"],
    imageAttribution: "Official Website (motorcareuganda.com)",
    bookingUrl: "https://motorcareuganda.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (motorcareuganda.com)"
  },
  {
    id: "srv_ug_spamania",
    name: "SpaMania Wellness Center",
    provider: "SpaMania Massage Therapists",
    type: "Massage, Moroccan Bath & Spa Treatments",
    category: "Massage & Spa",
    destination: "Ntinda, Kira & Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "💆",
    desc: "Kampala day spa offering deep-tissue and Swedish massages, Moroccan hammam baths, facials, and couples wellness packages.",
    amenities: ["Massage Therapy", "Moroccan Bath", "Facials & Body Scrub", "Multiple Branches"],
    images: ["https://spamaniawellness.com/img/carousel-3.jpg"],
    imageAttribution: "Official Website (spamaniawellness.com)",
    bookingUrl: "https://spamaniawellness.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (spamaniawellness.com)"
  },
  {
    id: "srv_ug_posemotions",
    name: "Positive Emotions Fitness & Spa",
    provider: "Certified Trainers & Spa Therapists",
    type: "Gym, Personal Training & Spa",
    category: "Personal Training",
    destination: "Garden City Mall, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🏋️",
    desc: "Central Kampala fitness club and spa inside Garden City offering personal training, group classes, sauna, and recovery massages.",
    amenities: ["Personal Training", "Gym & Cardio", "Sauna & Steam", "Garden City Mall"],
    images: ["https://positive-emotions-fitnessandspa.com/images/og-image.jpg"],
    imageAttribution: "Official Website (positive-emotions-fitnessandspa.com)",
    bookingUrl: "https://positive-emotions-fitnessandspa.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (positive-emotions-fitnessandspa.com)"
  },
  {
    id: "srv_ug_calabash",
    name: "Calabash Spa & Salon",
    provider: "Calabash Beauty & Spa Team",
    type: "Luxury Spa, Hair Salon & Grooming",
    category: "Beauty, Hair & Barber",
    destination: "Munyonyo, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "💇",
    desc: "Full-service spa and hair salon in Munyonyo providing hair styling, manicures, pedicures, facials, and aromatherapy massages.",
    amenities: ["Hair Styling", "Manicure & Pedicure", "Body Treatments", "Steam & Sauna"],
    images: ["https://calabashspa.com/wp-content/uploads/2023/03/Calabash-Spa-salon-The-Lady-Within.jpg"],
    imageAttribution: "Official Website (calabashspa.com)",
    bookingUrl: "https://calabashspa.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (calabashspa.com)"
  },
  {
    id: "srv_ug_washout",
    name: "Washout Dry Cleaners",
    provider: "Washout Laundry Specialists",
    type: "Dry Cleaning, Laundry & Carpet Care",
    category: "Cleaning & Laundry",
    destination: "Naguru, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🧺",
    desc: "Professional Naguru dry cleaner and laundry service handling suits, delicate garments, linens, duvets, and pickup delivery.",
    amenities: ["Suit Dry Cleaning", "Pickup & Delivery", "Duvet & Linen Care", "Stain Removal"],
    images: ["https://www.washoutug.com/assets/img/gallery/carousel-2.jpg"],
    imageAttribution: "Official Website (washoutug.com)",
    bookingUrl: "https://www.washoutug.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (washoutug.com)"
  },
  {
    id: "srv_ug_woolly",
    name: "Woolly Laundry Kampala",
    provider: "Woolly Laundry Crew",
    type: "Pickup & Delivery Laundry & Ironing",
    category: "Cleaning & Laundry",
    destination: "Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🫧",
    desc: "Doorstep laundry pickup, washing, pressing, and dry-cleaning service operating across Kampala neighborhoods.",
    amenities: ["Doorstep Pickup", "Wash, Fold & Iron", "Express Service", "Household Linens"],
    images: ["https://www.woollylaundry.com/og-image.jpg"],
    imageAttribution: "Official Website (woollylaundry.com)",
    bookingUrl: "https://www.woollylaundry.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (woollylaundry.com)"
  },
  {
    id: "srv_ug_corporatesec",
    name: "Corporate Security Services (U) Ltd",
    provider: "Licensed Guard & K9 Unit",
    type: "Manned Guarding, Escorts & Surveillance",
    category: "Bodyguards & Security",
    destination: "Luzira, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🛡️",
    desc: "Licensed Ugandan private security firm providing commercial guarding, residential patrols, K9 units, and CCTV monitoring.",
    amenities: ["Manned Guarding", "K9 Units", "CCTV & Alarms", "24/7 Dispatch"],
    images: ["https://www.corporatesecug.com/uploads/images/images/CORPORATE_TEAM.jpg"],
    imageAttribution: "Official Website (corporatesecug.com)",
    bookingUrl: "https://www.corporatesecug.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (corporatesecug.com)"
  },
  {
    id: "srv_ug_securex",
    name: "Securex Uganda",
    provider: "Securex Security Specialists",
    type: "Alarms, Guarding & VIP Protection",
    category: "Bodyguards & Security",
    destination: "Bugolobi, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🚨",
    desc: "Integrated security provider in Bugolobi offering rapid alarm response, executive close protection, and electronic access systems.",
    amenities: ["Alarm Response", "VIP Protection", "Access Control", "24/7 Control Room"],
    images: ["https://uganda.securexafrica.com/wp-content/uploads/2017/05/Securex-App-Main-Header-370x450.jpg"],
    imageAttribution: "Official Website (uganda.securexafrica.com)",
    bookingUrl: "https://uganda.securexafrica.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (uganda.securexafrica.com)"
  },
  {
    id: "srv_ug_saracen",
    name: "Saracen Uganda Ltd",
    provider: "Saracen Guard Force",
    type: "Armed & Unarmed Security & Escorts",
    category: "Bodyguards & Security",
    destination: "Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🛡️",
    desc: "Major Ugandan private security company providing residential and corporate guards, diplomatic escorts, and alarm response.",
    amenities: ["Residential & Corporate", "Escort Services", "Quick Response", "Nationwide Coverage"],
    images: ["https://saracen.co.ug/images/saracen-officers_hu_640206cc4c11dd5a.webp"],
    imageAttribution: "Official Website (saracen.co.ug)",
    bookingUrl: "https://saracen.co.ug/",
    isDirect: true,
    verified: true,
    source: "Official Website (saracen.co.ug)"
  },
  {
    id: "srv_ug_kamed",
    name: "Kamed Security (U) Ltd",
    provider: "Kamed Guard & Escort Team",
    type: "Private Guards, Escorts & Event Security",
    category: "Bodyguards & Security",
    destination: "Bunga, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "👮",
    desc: "Police-licensed security company in Bunga, Kampala offering vetted guards, VIP escorts, event stewards, and site protection.",
    amenities: ["Police Licensed", "Event Security", "VIP Escorts", "24/7 Deployment"],
    images: ["https://kamedsecurity.com/images/og-kamed.png"],
    imageAttribution: "Official Website (kamedsecurity.com)",
    bookingUrl: "https://kamedsecurity.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (kamedsecurity.com)"
  },
  {
    id: "srv_ug_ultimatesec",
    name: "Ultimate Security Ltd",
    provider: "Ultimate Security Operations",
    type: "Commercial Guarding & Alarm Systems",
    category: "Bodyguards & Security",
    destination: "Bugolobi, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🔒",
    desc: "Bugolobi-based security provider delivering manned guarding, intrusion alarms, and electric fence installations.",
    amenities: ["Manned Guarding", "Alarm Systems", "Electric Fencing", "Bugolobi HQ"],
    images: ["https://sp-ao.shortpixel.ai/client/to_webp,q_glossy,ret_img/https://ultimatesecurity.co.ug/wp-content/uploads/elementor/thumbs/Capture.JPGlko-qqd0g72s40mktsf08yso5t2fcn40lwgr2o5l6tzuio.jpg"],
    imageAttribution: "Official Website (ultimatesecurity.co.ug)",
    bookingUrl: "https://ultimatesecurity.co.ug/",
    isDirect: true,
    verified: true,
    source: "Official Website (ultimatesecurity.co.ug)"
  },
  {
    id: "srv_ug_sasbest",
    name: "SAS Best Foods Catering",
    provider: "SAS Culinary & Event Team",
    type: "Event Catering & Custom Cakes",
    category: "Private Chefs & Catering",
    destination: "Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🍽️",
    desc: "Kampala event caterer and bakery preparing corporate buffets, wedding receptions, traditional menus, and custom celebration cakes.",
    amenities: ["Corporate Events", "Wedding Catering", "Custom Cakes", "Full Service Staff"],
    images: ["https://sasbestfoods.com/media/og-image.jpg"],
    imageAttribution: "Official Website (sasbestfoods.com)",
    bookingUrl: "https://sasbestfoods.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (sasbestfoods.com)"
  },
  {
    id: "srv_ug_limtai",
    name: "Limtai Driving School",
    provider: "Licensed Kampala Driving Instructors",
    type: "Driving Lessons & Permit Training",
    category: "Driving Schools",
    destination: "Kamwokya & Kireka, Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🚦",
    desc: "Practical manual and automatic driving lessons, highway confidence coaching, and permit test preparation in Kampala.",
    amenities: ["Manual & Automatic", "Kamwokya & Kireka", "Defensive Driving", "Test Preparation"],
    images: ["https://limtaidrivingschool.com/assets/og-image.jpg"],
    imageAttribution: "Official Website (limtaidrivingschool.com)",
    bookingUrl: "https://limtaidrivingschool.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (limtaidrivingschool.com)"
  },
  {
    id: "srv_ug_victoriasom",
    name: "Victoria School of Motoring",
    provider: "Licensed Motoring Instructors",
    type: "Structured Driver Education & Classes",
    category: "Driving Schools",
    destination: "Kampala, Uganda",
    price: null,
    rating: null,
    reviews: null,
    icon: "🚘",
    desc: "Government-licensed motoring academy in Kampala delivering beginner, refresher, and commercial driver training.",
    amenities: ["Government Licensed", "Dual-Control Cars", "Beginner & Refresher", "Theory & Road"],
    images: ["https://victoriaschoolofmotoring.com/wp-content/uploads/2024/01/slider1.jpg"],
    imageAttribution: "Official Website (victoriaschoolofmotoring.com)",
    bookingUrl: "https://victoriaschoolofmotoring.com/",
    isDirect: true,
    verified: true,
    source: "Official Website (victoriaschoolofmotoring.com)"
  }
];

function normStr(v) {
  return String(v || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanHttpUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(s)) return "https://" + s;
  return "";
}

function osmLink(item) {
  if (item && item.osm_type && item.osm_id) {
    const t = item.osm_type === "R" ? "relation" : item.osm_type === "W" ? "way" : item.osm_type === "N" ? "node" : item.osm_type;
    return `https://www.openstreetmap.org/${encodeURIComponent(t)}/${encodeURIComponent(String(item.osm_id))}`;
  }
  return "https://www.openstreetmap.org/";
}

function formatOsmAddress(item) {
  const a = (item && item.address) || {};
  const parts = [];
  const road = [a.house_number, a.road || a.pedestrian || a.street].filter(Boolean).join(" ").trim();
  if (road) parts.push(road);
  const area = a.suburb || a.neighbourhood || a.quarter || a.village || a.town;
  if (area && !parts.includes(area)) parts.push(area);
  const city = a.city || a.municipality || a.county || a.state_district;
  if (city && !parts.includes(city)) parts.push(city);
  const country = a.country;
  if (country && !parts.includes(country)) parts.push(country);
  if (parts.length) return parts.join(", ");
  const dn = String((item && item.display_name) || "").split(",").map((x) => x.trim()).filter(Boolean);
  return dn.slice(1, 5).join(", ") || dn.slice(0, 3).join(", ");
}

function isNamedRealPoi(item) {
  const rawName = String((item && (item.name || (item.namedetails && item.namedetails.name))) || "").trim();
  if (!rawName || rawName.length < 2) return false;
  if (GENERIC_PLACE_NAMES.has(rawName.toLowerCase())) return false;
  return true;
}

function titleCase(s) {
  return String(s || "")
    .split(/[;,_/]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(", ");
}

async function ensureCacheTable(env) {
  if (cacheTableReady || !env || !env.DB) return;
  try {
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS bookings_cache (" +
        "cache_key TEXT PRIMARY KEY, " +
        "payload TEXT NOT NULL, " +
        "fetched_at INTEGER NOT NULL" +
      ")"
    ).run();
    cacheTableReady = true;
  } catch (err) {
    console.warn("[bookingsProvider] cache table init warning:", err && err.message ? err.message : err);
  }
}

async function readCache(env, key) {
  const now = Date.now();
  const mem = memCache.get(key);
  if (mem && now - mem.fetchedAt < CACHE_TTL_MS) {
    return { ...mem.payload, cached: true };
  }
  await ensureCacheTable(env);
  if (env && env.DB) {
    try {
      const row = await env.DB.prepare("SELECT payload, fetched_at FROM bookings_cache WHERE cache_key=?").bind(key).first();
      if (row && row.payload && now - Number(row.fetched_at || 0) < CACHE_TTL_MS) {
        const parsed = JSON.parse(row.payload);
        memCache.set(key, { payload: parsed, fetchedAt: Number(row.fetched_at) });
        return { ...parsed, cached: true };
      }
    } catch {
      // ignore cache read error
    }
  }
  return null;
}

async function writeCache(env, key, payload) {
  const now = Date.now();
  memCache.set(key, { payload, fetchedAt: now });
  if (memCache.size > 200) {
    const firstKey = memCache.keys().next().value;
    if (firstKey) memCache.delete(firstKey);
  }
  await ensureCacheTable(env);
  if (env && env.DB) {
    try {
      await env.DB.prepare(
        "INSERT INTO bookings_cache (cache_key, payload, fetched_at) VALUES (?, ?, ?) " +
          "ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload, fetched_at=excluded.fetched_at"
      ).bind(key, JSON.stringify(payload), now).run();
    } catch {
      // ignore cache write error
    }
  }
}

async function fetchJson(url, options = {}, timeoutMs = UPSTREAM_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        "user-agent": UA,
        accept: "application/json",
        ...(options.headers || {}),
      },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function viewboxFromCoords(lat, lng, deltaLat = 0.14, deltaLon = 0.16) {
  return [
    Math.round((lng - deltaLon) * 10000) / 10000,
    Math.round((lat + deltaLat) * 10000) / 10000,
    Math.round((lng + deltaLon) * 10000) / 10000,
    Math.round((lat - deltaLat) * 10000) / 10000,
  ];
}

function nominatimBboxToViewbox(bb) {
  if (!Array.isArray(bb) || bb.length !== 4) return null;
  const s = Number(bb[0]);
  const n = Number(bb[1]);
  const w = Number(bb[2]);
  const e = Number(bb[3]);
  if (![s, n, w, e].every(Number.isFinite)) return null;
  const latSpan = Math.abs(n - s);
  const lonSpan = Math.abs(e - w);
  if (latSpan > 1.2 || lonSpan > 1.2) {
    const cLat = (s + n) / 2;
    const cLon = (w + e) / 2;
    return viewboxFromCoords(cLat, cLon, 0.25, 0.28);
  }
  return [w, n, e, s];
}

async function geocodePlace(placeText, { treatAnyAsPlace = true } = {}) {
  const q = String(placeText || "").trim();
  if (!q) return null;
  const low = normStr(q);
  if (DEFAULT_AREAS[low]) {
    return DEFAULT_AREAS[low];
  }
  const cacheKey = low + "|" + (treatAnyAsPlace ? "1" : "0");
  const hit = geoCache.get(cacheKey);
  if (hit && Date.now() - hit.at < GEO_TTL_MS) {
    return hit.val;
  }

  const url =
    "https://nominatim.openstreetmap.org/search?q=" +
    encodeURIComponent(q) +
    "&format=jsonv2&addressdetails=1&limit=3";
  const rows = await fetchJson(url).catch(() => null);
  if (!Array.isArray(rows) || !rows.length) {
    geoCache.set(cacheKey, { val: null, at: Date.now() });
    return null;
  }

  const placeRow = rows.find((r) => {
    const cls = String(r.class || r.category || "").toLowerCase();
    const at = String(r.addresstype || r.type || "").toLowerCase();
    return (
      cls === "boundary" ||
      cls === "place" ||
      ["country", "state", "city", "town", "village", "suburb", "municipality", "county", "island", "administrative"].includes(at)
    );
  }) || (treatAnyAsPlace ? rows[0] : null);

  if (!placeRow) {
    geoCache.set(cacheKey, { val: null, at: Date.now() });
    return null;
  }

  const lat = Number(placeRow.lat);
  const lng = Number(placeRow.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const vb = nominatimBboxToViewbox(placeRow.boundingbox) || viewboxFromCoords(lat, lng);
  const shortParts = String(placeRow.display_name || q).split(",").map((x) => x.trim()).filter(Boolean);
  const addr = placeRow.address || {};
  const label = [addr.city || addr.town || addr.village || shortParts[0], addr.country || (shortParts.length > 1 ? shortParts[shortParts.length - 1] : "")]
    .filter((v, idx, arr) => v && arr.indexOf(v) === idx)
    .join(", ");

  const val = {
    label: label || q,
    lat,
    lng,
    viewbox: vb,
    countryCode: addr.country_code ? String(addr.country_code).toLowerCase() : "",
  };
  geoCache.set(cacheKey, { val, at: Date.now() });
  return val;
}

async function resolveArea({ location = "", q = "", lat = null, lng = null, dloc = "", singleQueryBox = false } = {}) {
  const locStr = String(location || "").trim();
  if (locStr) {
    const geo = await geocodePlace(locStr, { treatAnyAsPlace: true });
    if (geo) return { ...geo, explicitLocation: locStr, keywordQuery: String(q || "").trim() };
  }

  const qStr = String(q || "").trim();
  if (singleQueryBox && qStr) {
    const inMatch = qStr.match(/^(.+?)\s+in\s+(.+)$/i);
    if (inMatch) {
      const geo = await geocodePlace(inMatch[2].trim(), { treatAnyAsPlace: true });
      if (geo) return { ...geo, explicitLocation: inMatch[2].trim(), keywordQuery: inMatch[1].trim() };
    }
    const geo = await geocodePlace(qStr, { treatAnyAsPlace: false });
    if (geo) return { ...geo, explicitLocation: qStr, keywordQuery: "" };
  }

  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    return {
      label: locStr || "Nearby",
      lat,
      lng,
      viewbox: viewboxFromCoords(lat, lng, 0.16, 0.18),
      countryCode: "",
      explicitLocation: "",
      keywordQuery: qStr,
    };
  }

  const dlocKey = normStr(dloc);
  if (dlocKey && DEFAULT_AREAS[dlocKey]) {
    return { ...DEFAULT_AREAS[dlocKey], explicitLocation: "", keywordQuery: qStr };
  }
  if (dloc) {
    const geo = await geocodePlace(dloc, { treatAnyAsPlace: true });
    if (geo) return { ...geo, explicitLocation: "", keywordQuery: qStr };
  }

  return { ...DEFAULT_AREAS.uganda, explicitLocation: "", keywordQuery: qStr };
}

async function nominatimSearch(q, { viewbox = null, bounded = false, limit = 18 } = {}) {
  let url =
    "https://nominatim.openstreetmap.org/search?q=" +
    encodeURIComponent(q) +
    "&format=jsonv2&addressdetails=1&extratags=1&namedetails=1&limit=" +
    Math.min(Math.max(Number(limit) || 15, 1), 30);
  if (Array.isArray(viewbox) && viewbox.length === 4) {
    url += "&viewbox=" + viewbox.join(",");
    if (bounded) url += "&bounded=1";
  }
  const rows = await fetchJson(url);
  return Array.isArray(rows) ? rows : [];
}

async function enrichWithWikipediaExtracts(items) {
  const byTitle = new Map();
  for (const it of items) {
    const wp = it.extratags && it.extratags.wikipedia;
    if (!wp || typeof wp !== "string") continue;
    const m = wp.match(/^(?:([a-z]{2,3}):)?(.+)$/i);
    if (!m) continue;
    const lang = (m[1] || "en").toLowerCase();
    if (lang !== "en") continue;
    const title = m[2].trim();
    if (!title) continue;
    byTitle.set(title, it);
    if (byTitle.size >= 15) break;
  }
  if (!byTitle.size) return;

  const titlesParam = [...byTitle.keys()].join("|");
  const url =
    "https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exsentences=2&redirects=1&format=json&titles=" +
    encodeURIComponent(titlesParam);
  try {
    const data = await fetchJson(url, {}, 4500);
    const pages = (data && data.query && data.query.pages) || {};
    const normMap = new Map();
    for (const n of (data && data.query && data.query.normalized) || []) {
      normMap.set(n.to, n.from);
    }
    for (const p of Object.values(pages)) {
      if (!p || p.missing) continue;
      const orig = normMap.get(p.title) || p.title;
      const target = byTitle.get(orig) || byTitle.get(p.title);
      if (!target) continue;
      if (p.extract) {
        target._wikiExtract = String(p.extract).trim();
      }
    }
  } catch {
    // optional text extract failure does not block live results
  }
}

function dedupeByKey(list, getKey) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const k = getKey(item);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

async function queryDbBusinesses(env, { categories = [], q = "", location = "" } = {}) {
  if (!env || !env.DB) return [];
  try {
    const where = [];
    const binds = [];
    if (categories.length) {
      where.push(`b.category IN (${categories.map(() => "?").join(",")})`);
      binds.push(...categories);
    }
    if (q) {
      const pat = "%" + q.toLowerCase().replace(/[!%_]/g, "!$&") + "%";
      where.push("(LOWER(b.name) LIKE ? ESCAPE '!' OR LOWER(b.description) LIKE ? ESCAPE '!' OR LOWER(b.location) LIKE ? ESCAPE '!')");
      binds.push(pat, pat, pat);
    }
    if (location) {
      const lpat = "%" + location.toLowerCase().replace(/[!%_]/g, "!$&") + "%";
      where.push("LOWER(b.location) LIKE ? ESCAPE '!'");
      binds.push(lpat);
    }
    const sql =
      "SELECT b.* FROM businesses b" +
      (where.length ? " WHERE " + where.join(" AND ") : "") +
      " ORDER BY b.created_at DESC LIMIT 20";
    const r = await env.DB.prepare(sql).bind(...binds).all();
    return r.results || [];
  } catch {
    return [];
  }
}

function parseDbBizImages(b) {
  const imgs = [];
  try {
    const parsed = JSON.parse(b.images || "[]");
    if (Array.isArray(parsed)) {
      for (const x of parsed) if (typeof x === "string" && x) imgs.push(x);
    }
  } catch {}
  if (!imgs.length && b.logo && typeof b.logo === "string") imgs.push(b.logo);
  return imgs;
}

async function withCache(env, cacheKey, refresh, fn) {
  if (!refresh) {
    const hit = await readCache(env, cacheKey);
    if (hit) return hit;
  }
  if (inFlight.has(cacheKey)) {
    return inFlight.get(cacheKey);
  }
  const promise = (async () => {
    const res = await fn();
    if (res && res.ok !== false && Array.isArray(res.items)) {
      await writeCache(env, cacheKey, res);
    }
    return { ...res, cached: false };
  })();
  inFlight.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inFlight.delete(cacheKey);
  }
}

function bookingComSearchUrl(name, destination, { checkin = "", checkout = "", guests = "" } = {}) {
  let u = "https://www.booking.com/searchresults.html?ss=" + encodeURIComponent([name, destination].filter(Boolean).join(", "));
  if (checkin) u += "&checkin=" + encodeURIComponent(checkin);
  if (checkout) u += "&checkout=" + encodeURIComponent(checkout);
  if (guests) u += "&group_adults=" + encodeURIComponent(guests);
  return u;
}

function buildPlaceDesc(ext, fallbackParts) {
  if (ext && ext.description) return String(ext.description).trim();
  const bits = fallbackParts.filter(Boolean);
  return bits.join(" · ");
}

const CATEGORY_STOP_WORDS = new Set([
  "hotel", "hotels", "resort", "resorts", "suites", "suite", "lodge", "club",
  "country", "apartments", "apartment", "inn", "the", "and", "of", "by", "at",
  "beach", "gardens", "palace", "international", "serviced", "boutique",
  "restaurant", "cafe", "bistro", "grill", "bar", "kitchen", "lounge",
  "car", "rental", "rentals", "hire", "safari", "safaris", "tours", "tour",
  "services", "service", "ltd", "limited", "clinic", "hospital", "spa", "salon",
]);

function entityKeyTokens(name) {
  return String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !CATEGORY_STOP_WORDS.has(w));
}

function isDisallowedBookingImageUrl(u) {
  if (!u || !/^https?:\/\//i.test(u)) return true;
  if (/\.(svg|gif)(\?|$)/i.test(u)) return true;
  if (/(logo|favicon|icon|sprite|avatar|badge|tripadvisor|air-bnb|airbnb|map\.|flag|christmas|promo|placeholder|banner-ad|paypal|stripe|visa|mastercard|payment|wp-content\/plugins|\/plugins\/|w_1\d{2},h_\d{1,2}|w_\d{2},h_\d{2}|gemini_generated|coat-of-arms|cropped-favicon|top-site-white|150x150|300x139|bank\.jpg)/i.test(u)) {
    return true;
  }
  if (/unsplash\.com|pexels\.com|pixabay\.com|shutterstock\.com|istockphoto\.com|gettyimages\.com|freepik\.com/i.test(u)) {
    return true;
  }
  return false;
}

function normalizeBookingImageUrl(u) {
  if (typeof u !== "string") return "";
  const s = u.trim();
  if (!/^https?:\/\//i.test(s)) return "";
  return s.split("#")[0].split("?")[0].toLowerCase();
}

function dedupeVerifiedBookingItems(items) {
  if (!Array.isArray(items)) return [];
  const seenIds = new Set();
  const seenImages = new Set();
  const out = [];

  for (const it of items) {
    if (!it) continue;
    const idKey = it.id ? String(it.id).toLowerCase() : "";
    const nameKey = it.name ? normStr(it.name) : "";
    if (idKey && seenIds.has("id:" + idKey)) continue;
    if (nameKey && seenIds.has("name:" + nameKey)) continue;

    const imgs = Array.isArray(it.images) ? it.images : [];
    if (!imgs.length) continue;
    const primaryImg = String(imgs[0] || "").trim();
    if (!/^https?:\/\//i.test(primaryImg)) continue;
    if (isDisallowedBookingImageUrl(primaryImg)) continue;

    const normImg = normalizeBookingImageUrl(primaryImg);
    if (!normImg || seenImages.has(normImg)) continue;

    if (idKey) seenIds.add("id:" + idKey);
    if (nameKey) seenIds.add("name:" + nameKey);
    seenImages.add(normImg);
    out.push(it);
  }
  return out;
}

function isUgandaArea(area, rawLoc = "", rawQ = "") {
  if (area && area.countryCode === "ug") return true;
  const hay = normStr([
    area && area.label,
    rawLoc,
    rawQ,
  ].filter(Boolean).join(" "));
  return (
    hay.includes("uganda") ||
    hay.includes("kampala") ||
    hay.includes("entebbe") ||
    hay.includes("jinja") ||
    hay.includes("kasese") ||
    hay.includes("murchison") ||
    hay.includes("bwindi") ||
    hay.includes("mburo") ||
    hay.includes("fort portal") ||
    hay.includes("kabale") ||
    hay.includes("kisoro") ||
    hay.includes("wakiso") ||
    hay.includes("kololo") ||
    hay.includes("nakasero") ||
    hay.includes("muyenga") ||
    hay.includes("bukoto")
  );
}

function extractOfficialSitePhotoCandidates(html, baseUrl) {
  const cands = [];
  const cleanHtml = String(html || "").replace(/&amp;/g, "&");
  const metaRe = /<meta\s+[^>]*>/gi;
  let m;
  while ((m = metaRe.exec(cleanHtml)) !== null) {
    const tag = m[0];
    const prop = (tag.match(/(?:property|name)=["']([^"']+)["']/i) || [])[1] || "";
    const content = (tag.match(/content=["']([^"']+)["']/i) || [])[1] || "";
    if (/^(og:image|og:image:secure_url|twitter:image|twitter:image:src)$/i.test(prop) && content) {
      try { cands.push(new URL(content, baseUrl).href); } catch {}
    }
  }
  const ldRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  while ((m = ldRe.exec(cleanHtml)) !== null) {
    try {
      const obj = JSON.parse(m[1]);
      const arr = Array.isArray(obj) ? obj : (obj && obj["@graph"] ? obj["@graph"] : [obj]);
      for (const item of arr) {
        if (!item) continue;
        const im = item.image;
        const u = typeof im === "string" ? im : (Array.isArray(im) ? (typeof im[0] === "string" ? im[0] : im[0]?.url) : im?.url);
        if (u) try { cands.push(new URL(u, baseUrl).href); } catch {}
      }
    } catch {}
  }
  const imgRe = /<img\b[^>]*>/gi;
  const bodyImgs = [];
  while ((m = imgRe.exec(cleanHtml)) !== null) {
    const tag = m[0];
    if (/(?:class|id|alt)=["'][^"']*(?:logo|brand|icon|badge|avatar|flag|payment)[^"']*["']/i.test(tag)) continue;
    const srcMatch = tag.match(/\bsrc=["']([^"']+)["']/i);
    if (!srcMatch) continue;
    const raw = srcMatch[1];
    if (!/\.(jpe?g|png|webp)(\?|$)/i.test(raw) && !/galaxy\.tf\/wi(jpeg|png|webp)/i.test(raw)) continue;
    try {
      const abs = new URL(raw, baseUrl).href;
      if (!isDisallowedBookingImageUrl(abs)) bodyImgs.push(abs);
    } catch {}
  }
  bodyImgs.sort((a, b) => {
    const aJpg = /\.(jpe?g|webp)(\?|$)|galaxy\.tf\/wijpeg/i.test(a) ? 1 : 0;
    const bJpg = /\.(jpe?g|webp)(\?|$)|galaxy\.tf\/wijpeg/i.test(b) ? 1 : 0;
    return bJpg - aJpg;
  });
  cands.push(...bodyImgs);
  return [...new Set(cands)].filter((u) => !isDisallowedBookingImageUrl(u));
}

async function verifyImageUrlLoadable(imgUrl) {
  if (isDisallowedBookingImageUrl(imgUrl)) return false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3000);
  try {
    let r = await fetch(imgUrl, {
      method: "HEAD",
      redirect: "follow",
      signal: ctrl.signal,
      headers: { "user-agent": "Mozilla/5.0 (compatible; ProcinityBookings/1.0; +https://procinity.app)" },
    });
    if (r.status === 405 || r.status === 403) {
      r = await fetch(imgUrl, {
        method: "GET",
        redirect: "follow",
        signal: ctrl.signal,
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; ProcinityBookings/1.0; +https://procinity.app)",
          range: "bytes=0-200",
        },
      });
    }
    if (!r.ok) return false;
    const ct = String(r.headers.get("content-type") || "").toLowerCase();
    const len = Number(r.headers.get("content-length") || 0);
    if (!ct.startsWith("image/") || ct.includes("svg")) return false;
    const minBytes = ct.includes("png") ? 20000 : 8000;
    if (len > 0 && len < minBytes) return false;
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const CATEGORY_CONTEXT_PATTERNS = {
  hotel: /\b(hotel|resort|lodge|suites?|rooms?|accommodation|booking|hospitality|check-in)\b/i,
  rental_acc: /\b(apartment|residence|villa|cottage|guest house|guesthouse|hostel|bed and breakfast|suites?|rooms?|stay)\b/i,
  rental_veh: /\b(car rental|car hire|rent a car|4x4|fleet|suv|safari|vehicle|self drive|chauffeur)\b/i,
  restaurant: /\b(restaurant|dining|cuisine|menu|food|grill|cafe|bistro|bar|breakfast|dishes|chef)\b/i,
  trip: /\b(safari|tour|trip|national park|wildlife|rafting|adventure|gorilla|sanctuary|attraction|travel)\b/i,
  service: /\b(service|repair|doctor|dental|clinic|hospital|spa|salon|security|towing|mechanic|laundry|clean)\b/i,
};

async function resolveOfficialSitePhoto(name, officialSite, kind = "hotel") {
  const site = cleanHttpUrl(officialSite);
  if (!site) return "";
  const cacheHit = sitePhotoCache.get(site);
  if (cacheHit && Date.now() - cacheHit.at < SITE_PHOTO_TTL_MS) {
    return cacheHit.img;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  let resolved = "";
  try {
    const res = await fetch(site, {
      redirect: "follow",
      signal: ctrl.signal,
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; ProcinityBookings/1.0; +https://procinity.app)",
        accept: "text/html,application/xhtml+xml",
      },
    });
    const ct = String(res.headers.get("content-type") || "").toLowerCase();
    if (res.ok && ct.includes("html")) {
      const html = await res.text();
      const title = ((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").trim().toLowerCase();
      const finalPath = (() => { try { return new URL(res.url).pathname.toLowerCase(); } catch { return ""; } })();
      const isGenericBrandDir = /\/brands\/|\/locations(\.|\/|$)/i.test(finalPath) || /\b(locations across|discover locations)\b/i.test(title);
      const lowHtml = html.toLowerCase();
      const contextRegex = CATEGORY_CONTEXT_PATTERNS[kind] || CATEGORY_CONTEXT_PATTERNS.hotel;
      const hasCategoryContext = contextRegex.test(lowHtml);
      const toks = entityKeyTokens(name);
      const nameMatchesSite = toks.length ? toks.some((tk) => title.includes(tk) || lowHtml.includes(tk)) : hasCategoryContext;
      const origHost = (() => { try { return new URL(site).hostname.replace(/^www\./, ""); } catch { return ""; } })();
      const finalHost = (() => { try { return new URL(res.url).hostname.replace(/^www\./, ""); } catch { return ""; } })();
      const crossDomainRedirect = origHost && finalHost && origHost !== finalHost;
      const slugMatch = !crossDomainRedirect || toks.some((tk) => finalPath.includes(tk));
      if (!isGenericBrandDir && slugMatch && hasCategoryContext && nameMatchesSite) {
        const candidates = extractOfficialSitePhotoCandidates(html, res.url);
        for (const cand of candidates.slice(0, 6)) {
          if (await verifyImageUrlLoadable(cand)) {
            resolved = cand;
            break;
          }
        }
      }
    }
  } catch {
    resolved = "";
  } finally {
    clearTimeout(timer);
  }

  sitePhotoCache.set(site, { img: resolved, at: Date.now() });
  if (sitePhotoCache.size > 400) {
    const firstKey = sitePhotoCache.keys().next().value;
    if (firstKey) sitePhotoCache.delete(firstKey);
  }
  return resolved;
}

async function resolveOfficialHotelPhoto(name, officialSite) {
  return resolveOfficialSitePhoto(name, officialSite, "hotel");
}

async function overpassHotelSearch(area) {
  const vb = area && Array.isArray(area.viewbox) && area.viewbox.length === 4 ? area.viewbox : null;
  if (!vb) return [];
  const bbox = `${vb[3]},${vb[0]},${vb[1]},${vb[2]}`;
  const ql =
    `[out:json][timeout:6];(` +
    `node["tourism"~"hotel|resort|guest_house"]["website"](${bbox});` +
    `way["tourism"~"hotel|resort|guest_house"]["website"](${bbox});` +
    `node["tourism"~"hotel|resort|guest_house"]["contact:website"](${bbox});` +
    `way["tourism"~"hotel|resort|guest_house"]["contact:website"](${bbox});` +
    `node["tourism"~"hotel|resort"]["image"](${bbox});` +
    `way["tourism"~"hotel|resort"]["image"](${bbox});` +
    `);out tags center 30;`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: "data=" + encodeURIComponent(ql),
      signal: ctrl.signal,
      headers: { "user-agent": UA, accept: "application/json" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const elements = Array.isArray(data && data.elements) ? data.elements : [];
    const areaParts = String(area.label || "").split(",").map((x) => x.trim()).filter(Boolean);
    return elements
      .filter((el) => el && el.tags && el.tags.name)
      .map((el) => {
        const t = el.tags;
        return {
          osm_type: el.type,
          osm_id: el.id,
          name: t.name,
          class: "tourism",
          type: t.tourism || "hotel",
          lat: el.lat ?? (el.center && el.center.lat),
          lon: el.lon ?? (el.center && el.center.lon),
          address: {
            house_number: t["addr:housenumber"],
            road: t["addr:street"] || t["addr:place"],
            suburb: t["addr:suburb"] || t["addr:neighbourhood"] || t["addr:quarter"],
            city: t["addr:city"] || areaParts[0] || "",
            country: t["addr:country"] || areaParts.slice(1).join(", ") || "",
          },
          extratags: t,
        };
      });
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

// ==================== HOTELS ====================
export async function getLiveHotels(env, params = {}) {
  const q = String(params.q || "").trim().slice(0, 80);
  const checkin = String(params.checkin || "").trim();
  const checkout = String(params.checkout || "").trim();
  const guests = String(params.guests || "").trim();
  const lat = params.lat != null && params.lat !== "" ? Number(params.lat) : null;
  const lng = params.lng != null && params.lng !== "" ? Number(params.lng) : null;
  const dloc = String(params.dloc || "").trim().slice(0, 60);
  const refresh = params.refresh === true || params.refresh === "1";

  const area = await resolveArea({ q, lat, lng, dloc, singleQueryBox: true });
  const cacheKey = `hotels|${normStr(area.label)}|${normStr(area.keywordQuery)}|${Math.round(area.lat * 100)}|${Math.round(area.lng * 100)}`;

  const data = await withCache(env, cacheKey, refresh, async () => {
    const rawOsm = [];
    if (area.keywordQuery) {
      const [kwRows, tagged] = await Promise.all([
        nominatimSearch(`${area.keywordQuery} hotel`, { viewbox: area.viewbox, bounded: false, limit: 25 }).catch(() => []),
        nominatimSearch("[tourism=hotel]", { viewbox: area.viewbox, bounded: true, limit: 35 }).catch(() => []),
      ]);
      rawOsm.push(...kwRows);
      const nq = normStr(area.keywordQuery);
      rawOsm.push(...tagged.filter((x) => normStr((x.name || "") + " " + (x.display_name || "")).includes(nq)));
    } else {
      const [hotels, kwHotels, ovHotels] = await Promise.all([
        nominatimSearch("[tourism=hotel]", { viewbox: area.viewbox, bounded: true, limit: 40 }).catch(() => []),
        nominatimSearch("hotel", { viewbox: area.viewbox, bounded: true, limit: 30 }).catch(() => []),
        overpassHotelSearch(area),
      ]);
      rawOsm.push(...ovHotels, ...hotels, ...kwHotels);
      if (rawOsm.length < 10) {
        const motels = await nominatimSearch("[tourism=motel]", { viewbox: area.viewbox, bounded: true, limit: 15 }).catch(() => []);
        rawOsm.push(...motels);
      }
    }

    const dedupedNamed = dedupeByKey(
      rawOsm.filter((x) => {
        if (!isNamedRealPoi(x)) return false;
        const cls = String(x.class || x.category || "").toLowerCase();
        const tp = String(x.type || "").toLowerCase();
        return cls === "tourism" || ["hotel", "motel", "resort", "hostel", "guest_house"].includes(tp);
      }),
      (x) => `${x.osm_type}:${x.osm_id}|${normStr(x.name)}`
    );

    const candidates = dedupedNamed
      .filter((x) => {
        const ext = x.extratags || {};
        return Boolean(cleanHttpUrl(ext.image || "") || cleanHttpUrl(ext.website || ext["contact:website"] || ext.url || ""));
      })
      .sort((a, b) => {
        const ae = a.extratags || {};
        const be = b.extratags || {};
        const aScore = cleanHttpUrl(ae.image || "") ? 2 : 1;
        const bScore = cleanHttpUrl(be.image || "") ? 2 : 1;
        return bScore - aScore;
      })
      .slice(0, 30);

    await enrichWithWikipediaExtracts(candidates);

    const items = [];

    // Include curated verified Uganda hotels if viewing Uganda
    if (isUgandaArea(area, dloc, q)) {
      const kq = normStr(area.keywordQuery);
      for (const h of VERIFIED_UGANDA_HOTELS) {
        if (kq) {
          const hay = normStr(`${h.name} ${h.destination} ${h.desc} ${h.type}`);
          if (!hay.includes(kq)) continue;
        }
        items.push({
          ...h,
          rating: null,
          reviews: null,
          bookingUrl: h.bookingUrl || bookingComSearchUrl(h.name, h.destination, { checkin, checkout, guests }),
        });
      }
    }

    const dbBiz = await queryDbBusinesses(env, { categories: ["Resorts"], q: area.keywordQuery, location: area.explicitLocation });
    for (const b of dbBiz) {
      const imgs = parseDbBizImages(b);
      if (!imgs.length) continue;
      items.push({
        id: `db_${b.id}`,
        name: b.name,
        type: b.category || "Resort",
        destination: b.location,
        price: null,
        rating: null,
        reviews: null,
        desc: b.description || "Registered Procinity hospitality property.",
        amenities: [b.phone ? "Phone: " + b.phone : "", b.email ? "Email available" : "", "Procinity Business"].filter(Boolean),
        images: imgs,
        imageAttribution: "Procinity Registered Business",
        bookingUrl: bookingComSearchUrl(b.name, b.location, { checkin, checkout, guests }),
        isDirect: false,
        verified: true,
        source: "Procinity Business Directory",
      });
    }

    const resolvedOsm = await Promise.all(
      candidates.map(async (r) => {
        const ext = r.extratags || {};
        const officialSite = cleanHttpUrl(ext.website || ext["contact:website"] || ext.url);
        let verifiedImg = cleanHttpUrl(ext.image || ext["image"] || "");
        let imgAttribution = "Official Website";

        if (verifiedImg && !(await verifyImageUrlLoadable(verifiedImg))) {
          verifiedImg = "";
        }
        if (!verifiedImg && officialSite) {
          verifiedImg = await resolveOfficialSitePhoto(r.name, officialSite, "hotel");
        }
        if (!verifiedImg) return null;

        const dest = formatOsmAddress(r) || area.label;
        const stars = ext.stars ? `${ext.stars}★` : "";
        const amenities = [];
        if (stars) amenities.push(`${ext.stars}-Star Property`);
        if (ext.internet_access) amenities.push("Internet: " + titleCase(ext.internet_access));
        if (ext.swimming_pool === "yes") amenities.push("Swimming Pool");
        if (ext.air_conditioning === "yes") amenities.push("Air Conditioning");
        if (ext.phone || ext["contact:phone"]) amenities.push("Phone: " + String(ext.phone || ext["contact:phone"]).trim());
        if (ext.opening_hours) amenities.push(String(ext.opening_hours));
        if (!amenities.length) amenities.push(titleCase(r.type || "Hotel"));

        return {
          id: `osm_${r.osm_type}_${r.osm_id}`,
          name: r.name,
          type: titleCase(r.type || "Hotel"),
          destination: dest,
          lat: Number(r.lat),
          lng: Number(r.lon),
          price: null,
          rating: null,
          reviews: null,
          stars: ext.stars ? Number(ext.stars) || null : null,
          desc: r._wikiExtract || buildPlaceDesc(ext, [titleCase(r.type || "Hotel"), dest, ext.phone || ext["contact:phone"]]),
          amenities,
          images: [verifiedImg],
          imageAttribution: officialSite ? `${imgAttribution} (${new URL(officialSite).hostname.replace(/^www\./, "")})` : imgAttribution,
          bookingUrl: officialSite || bookingComSearchUrl(r.name, dest, { checkin, checkout, guests }),
          osmUrl: osmLink(r),
          isDirect: !!officialSite,
          verified: true,
          source: officialSite ? `OpenStreetMap · ${new URL(officialSite).hostname.replace(/^www\./, "")}` : "OpenStreetMap Nominatim · Booking.com Search",
        };
      })
    );

    for (const item of resolvedOsm) {
      if (item) items.push(item);
    }

    const verifiedItems = dedupeVerifiedBookingItems(items);

    return {
      ok: true,
      category: "hotels",
      provider: "OpenStreetMap Nominatim + Procinity Verified Directory",
      areaLabel: area.label,
      items: verifiedItems,
      fetchedAt: Date.now(),
    };
  });

  const enrichedItems = (data.items || []).map((it) => {
    if (!it.isDirect && String(it.bookingUrl || "").includes("booking.com")) {
      return { ...it, bookingUrl: bookingComSearchUrl(it.name, it.destination, { checkin, checkout, guests }) };
    }
    return it;
  });

  return { ...data, items: enrichedItems };
}

// ==================== RENTALS (ACCOMMODATION & VEHICLES) ====================
export async function getLiveRentals(env, params = {}) {
  const tab = String(params.tab || "A").toUpperCase() === "V" ? "V" : "A";
  const q = String(params.q || "").trim().slice(0, 80);
  const vtype = String(params.vtype || "").trim().slice(0, 60);
  const checkin = String(params.checkin || "").trim();
  const checkout = String(params.checkout || "").trim();
  const guests = String(params.guests || "").trim();
  const lat = params.lat != null && params.lat !== "" ? Number(params.lat) : null;
  const lng = params.lng != null && params.lng !== "" ? Number(params.lng) : null;
  const dloc = String(params.dloc || "").trim().slice(0, 60);
  const refresh = params.refresh === true || params.refresh === "1";

  const area = await resolveArea({ q, lat, lng, dloc, singleQueryBox: true });
  const cacheKey = `rentals_${tab}|${normStr(area.label)}|${normStr(area.keywordQuery)}|${normStr(vtype)}|${Math.round(area.lat * 100)}|${Math.round(area.lng * 100)}`;

  const data = await withCache(env, cacheKey, refresh, async () => {
    if (tab === "V") {
      const items = [];
      const vtNorm = normStr(vtype);
      const kwNorm = normStr(area.keywordQuery);

      if (isUgandaArea(area, dloc, q)) {
        for (const v of VERIFIED_UGANDA_VEHICLE_RENTALS) {
          const hay = normStr(`${v.name} ${v.category} ${v.location} ${v.desc} ${(v.specs || []).join(" ")}`);
          if (vtNorm && !hay.includes(vtNorm)) continue;
          if (kwNorm && !hay.includes(kwNorm)) continue;
          items.push({ ...v });
        }
      }

      const vb = area.viewbox ? [area.viewbox[0] - 0.12, area.viewbox[1] + 0.12, area.viewbox[2] + 0.12, area.viewbox[3] - 0.12] : null;
      const raw = await nominatimSearch("[amenity=car_rental]", { viewbox: vb, bounded: true, limit: 30 });
      if (area.keywordQuery) {
        const kw = await nominatimSearch(`${area.keywordQuery} car rental`, { viewbox: vb, bounded: false, limit: 15 });
        raw.push(...kw);
      }

      const named = dedupeByKey(
        raw.filter((x) => isNamedRealPoi(x) && (x.type === "car_rental" || x.category === "amenity" || /car|rent|auto|cab|fleet/i.test(x.name || ""))),
        (x) => `${x.osm_type}:${x.osm_id}|${normStr(x.name)}`
      );

      const filtered = named.filter((r) => {
        const ext = r.extratags || {};
        const hay = normStr([r.name, r.display_name, ext.description, ext.brand, ext.operator].filter(Boolean).join(" "));
        if (kwNorm && !hay.includes(kwNorm)) return false;
        if (vtNorm && !hay.includes(vtNorm)) return false;
        return true;
      }).slice(0, 20);

      await enrichWithWikipediaExtracts(filtered);

      const resolvedOsm = await Promise.all(
        filtered.map(async (r) => {
          const ext = r.extratags || {};
          const officialSite = cleanHttpUrl(ext.website || ext["contact:website"] || ext.url);
          let verifiedImg = cleanHttpUrl(ext.image || "");
          if (verifiedImg && !(await verifyImageUrlLoadable(verifiedImg))) {
            verifiedImg = "";
          }
          if (!verifiedImg && officialSite) {
            verifiedImg = await resolveOfficialSitePhoto(r.name, officialSite, "rental_veh");
          }
          if (!verifiedImg) return null;

          const loc = formatOsmAddress(r) || area.label;
          const specs = [
            ext.brand ? "Brand: " + ext.brand : "Car Rental Agency",
            ext.opening_hours ? String(ext.opening_hours) : "",
            ext.phone || ext["contact:phone"] ? "Phone: " + String(ext.phone || ext["contact:phone"]).trim() : "",
          ].filter(Boolean);
          return {
            id: `veh_osm_${r.osm_type}_${r.osm_id}`,
            name: r.name,
            category: "Car Rental Agency",
            location: loc,
            lat: Number(r.lat),
            lng: Number(r.lon),
            price: null,
            rentalTerms: ext.opening_hours ? `Hours: ${ext.opening_hours}` : "Live provider pricing via agency link",
            desc: r._wikiExtract || buildPlaceDesc(ext, ["Verified OpenStreetMap car rental location", loc, ext.phone || ext["contact:phone"]]),
            specs,
            images: [verifiedImg],
            imageAttribution: officialSite ? `Official Website (${new URL(officialSite).hostname.replace(/^www\./, "")})` : "Official Website",
            bookingUrl: officialSite || osmLink(r),
            isDirect: !!officialSite,
            verified: true,
            source: officialSite ? `OpenStreetMap · ${new URL(officialSite).hostname.replace(/^www\./, "")}` : "OpenStreetMap Nominatim",
          };
        })
      );

      for (const item of resolvedOsm) {
        if (item) items.push(item);
      }

      return {
        ok: true,
        category: "rentals",
        tab: "V",
        provider: "OpenStreetMap Nominatim + Verified Uganda Fleets",
        areaLabel: area.label,
        items: dedupeVerifiedBookingItems(items),
        fetchedAt: Date.now(),
      };
    }

    const items = [];
    const kwNorm = normStr(area.keywordQuery);

    if (isUgandaArea(area, dloc, q)) {
      for (const a of VERIFIED_UGANDA_ACCOMMODATION_RENTALS) {
        if (kwNorm) {
          const hay = normStr(`${a.name} ${a.destination} ${a.desc} ${a.type}`);
          if (!hay.includes(kwNorm)) continue;
        }
        items.push({
          ...a,
          rating: null,
          reviews: null,
          bookingUrl: a.bookingUrl || bookingComSearchUrl(a.name, a.destination, { checkin, checkout, guests }),
        });
      }
    }

    const raw = [];
    const [apts, ghs, hostels] = await Promise.all([
      nominatimSearch("[tourism=apartment]", { viewbox: area.viewbox, bounded: true, limit: 20 }).catch(() => []),
      nominatimSearch("[tourism=guest_house]", { viewbox: area.viewbox, bounded: true, limit: 20 }).catch(() => []),
      nominatimSearch("[tourism=hostel]", { viewbox: area.viewbox, bounded: true, limit: 15 }).catch(() => []),
    ]);
    raw.push(...apts, ...ghs, ...hostels);

    if (area.keywordQuery) {
      const kw = await nominatimSearch(`${area.keywordQuery} apartment`, { viewbox: area.viewbox, bounded: false, limit: 15 }).catch(() => []);
      raw.push(...kw);
    }

    const named = dedupeByKey(
      raw.filter((x) => {
        if (!isNamedRealPoi(x)) return false;
        if (kwNorm) {
          const hay = normStr((x.name || "") + " " + (x.display_name || ""));
          if (!hay.includes(kwNorm)) return false;
        }
        return true;
      }),
      (x) => `${x.osm_type}:${x.osm_id}|${normStr(x.name)}`
    ).slice(0, 25);

    await enrichWithWikipediaExtracts(named);

    const resolvedOsm = await Promise.all(
      named.map(async (r) => {
        const ext = r.extratags || {};
        const officialSite = cleanHttpUrl(ext.website || ext["contact:website"] || ext.url);
        let verifiedImg = cleanHttpUrl(ext.image || "");
        if (verifiedImg && !(await verifyImageUrlLoadable(verifiedImg))) {
          verifiedImg = "";
        }
        if (!verifiedImg && officialSite) {
          verifiedImg = await resolveOfficialSitePhoto(r.name, officialSite, "rental_acc");
        }
        if (!verifiedImg) return null;

        const dest = formatOsmAddress(r) || area.label;
        const tLabel = r.type === "guest_house" ? "Guest House" : r.type === "hostel" ? "Hostel" : "Apartment";
        const amenities = [tLabel];
        if (ext.internet_access) amenities.push("Internet: " + titleCase(ext.internet_access));
        if (ext.phone || ext["contact:phone"]) amenities.push("Phone: " + String(ext.phone || ext["contact:phone"]).trim());
        if (ext.opening_hours) amenities.push(String(ext.opening_hours));
        return {
          id: `osm_${r.osm_type}_${r.osm_id}`,
          name: r.name,
          type: tLabel,
          destination: dest,
          lat: Number(r.lat),
          lng: Number(r.lon),
          price: null,
          rating: null,
          reviews: null,
          desc: r._wikiExtract || buildPlaceDesc(ext, [tLabel, dest, ext.phone || ext["contact:phone"]]),
          amenities,
          images: [verifiedImg],
          imageAttribution: officialSite ? `Official Website (${new URL(officialSite).hostname.replace(/^www\./, "")})` : "Official Website",
          bookingUrl: officialSite || bookingComSearchUrl(r.name, dest, { checkin, checkout, guests }),
          osmUrl: osmLink(r),
          isDirect: !!officialSite,
          verified: true,
          source: officialSite ? `OpenStreetMap · ${new URL(officialSite).hostname.replace(/^www\./, "")}` : "OpenStreetMap Nominatim · Booking.com Search",
        };
      })
    );

    for (const item of resolvedOsm) {
      if (item) items.push(item);
    }

    return {
      ok: true,
      category: "rentals",
      tab: "A",
      provider: "OpenStreetMap Nominatim + Verified Rentals",
      areaLabel: area.label,
      items: dedupeVerifiedBookingItems(items),
      fetchedAt: Date.now(),
    };
  });

  if (tab === "A") {
    const items = (data.items || []).map((it) => {
      if (!it.isDirect && String(it.bookingUrl || "").includes("booking.com")) {
        return { ...it, bookingUrl: bookingComSearchUrl(it.name, it.destination, { checkin, checkout, guests }) };
      }
      return it;
    });
    return { ...data, items: dedupeVerifiedBookingItems(items) };
  }
  return { ...data, items: dedupeVerifiedBookingItems(data.items || []) };
}

// ==================== RESTAURANTS ====================
const REST_CATEGORY_MAP = {
  All: ["[amenity=restaurant]", "[amenity=cafe]"],
  "African & Local": ["[amenity=restaurant]"],
  "Continental & Grill": ["[amenity=restaurant]"],
  "Asian & Sushi": ["[amenity=restaurant]"],
  "Fine Dining": ["[amenity=restaurant]"],
  "Cafes & Casual": ["[amenity=cafe]", "[amenity=fast_food]"],
};

function matchesRestaurantCategory(item, cat) {
  if (!cat || cat === "All") return true;
  const hay = normStr([
    item.name,
    item.cuisine,
    item.type,
    item.desc,
  ].filter(Boolean).join(" "));
  if (cat === "Cafes & Casual") {
    return item.category === "Cafes & Casual" || /\b(cafe|coffee|bakery|bistro|roast|latte|tea|casual|burger|pizza)\b/.test(hay);
  }
  if (cat === "Asian & Sushi") {
    return item.category === "Asian & Sushi" || /\b(asian|sushi|japanese|chinese|indian|thai|korean|ramen|izakaya|noodle|wok|biryani|tandoor|curry)\b/.test(hay);
  }
  if (cat === "African & Local") {
    return item.category === "African & Local" || /\b(african|ugandan|ethiopian|kenyan|rwandan|local|luwombo|nyama|choma|tilapia|matooke|rolex|swahili|regional)\b/.test(hay);
  }
  if (cat === "Continental & Grill") {
    return item.category === "Continental & Grill" || /\b(steak|grill|bbq|continental|italian|french|mediterranean|burger|european|american|brasserie)\b/.test(hay);
  }
  if (cat === "Fine Dining") {
    return item.category === "Fine Dining" || /\b(fine|bistro|lounge|wine|gourmet|chateau|terrace|steakhouse|tasting)\b/.test(hay);
  }
  return true;
}

export async function getLiveRestaurants(env, params = {}) {
  const q = String(params.q || "").trim().slice(0, 80);
  const location = String(params.location || "").trim().slice(0, 80);
  const category = String(params.category || "All").trim();
  const lat = params.lat != null && params.lat !== "" ? Number(params.lat) : null;
  const lng = params.lng != null && params.lng !== "" ? Number(params.lng) : null;
  const dloc = String(params.dloc || "").trim().slice(0, 60);
  const refresh = params.refresh === true || params.refresh === "1";

  const area = await resolveArea({ location, q, lat, lng, dloc, singleQueryBox: false });
  const cacheKey = `restaurants|${normStr(area.label)}|${normStr(q)}|${normStr(category)}|${Math.round(area.lat * 100)}|${Math.round(area.lng * 100)}`;

  return await withCache(env, cacheKey, refresh, async () => {
    const items = [];
    const qLower = normStr(q);
    const locLower = normStr(location || area.label);

    for (const r of VERIFIED_OFFICIAL_RESTAURANTS) {
      if (qLower) {
        const hay = normStr(`${r.name} ${r.cuisine} ${r.destination} ${r.desc}`);
        if (!hay.includes(qLower)) continue;
      }
      if (locLower && !locLower.includes("kampala") && !locLower.includes("nairobi") && !locLower.includes("kigali") && !locLower.includes("london") && !locLower.includes("new york") && !locLower.includes("south africa")) {
        if (!normStr(r.destination).includes(locLower)) continue;
      }
      if (category && category !== "All" && r.category !== category) {
        if (!matchesRestaurantCategory(r, category)) continue;
      }
      items.push({ ...r });
    }

    const dbBiz = await queryDbBusinesses(env, { categories: ["Restaurants"], q, location: area.explicitLocation });
    for (const b of dbBiz) {
      const imgs = parseDbBizImages(b);
      if (!imgs.length) continue;
      items.push({
        id: `db_${b.id}`,
        name: b.name,
        cuisine: b.category || "Restaurant",
        category: b.category || "Restaurants",
        destination: b.location,
        hours: "",
        price: null,
        priceTier: "",
        rating: null,
        reviews: null,
        icon: "🍽️",
        desc: b.description || "Registered Procinity restaurant.",
        dishes: [],
        images: imgs,
        imageAttribution: "Procinity Business Directory",
        bookingUrl: "",
        verified: true,
        source: "Procinity Business Directory",
      });
    }

    const osmRest = await nominatimSearch("[amenity=restaurant]", { viewbox: area.viewbox, bounded: true, limit: 20 }).catch(() => []);
    const osmNamed = dedupeByKey(
      (osmRest || []).filter((x) => isNamedRealPoi(x) && (x.type === "restaurant" || x.category === "amenity")),
      (x) => `${x.osm_type}:${x.osm_id}|${normStr(x.name)}`
    ).slice(0, 15);

    await enrichWithWikipediaExtracts(osmNamed);

    const resolvedOsm = await Promise.all(
      osmNamed.map(async (r) => {
        const ext = r.extratags || {};
        const officialSite = cleanHttpUrl(ext.website || ext["contact:website"] || ext.url);
        let verifiedImg = cleanHttpUrl(ext.image || "");
        if (verifiedImg && !(await verifyImageUrlLoadable(verifiedImg))) {
          verifiedImg = "";
        }
        if (!verifiedImg && officialSite) {
          verifiedImg = await resolveOfficialSitePhoto(r.name, officialSite, "restaurant");
        }
        if (!verifiedImg) return null;

        const dest = formatOsmAddress(r) || area.label;
        const cuisine = titleCase(ext.cuisine || r.type || "Restaurant");
        return {
          id: `res_osm_${r.osm_type}_${r.osm_id}`,
          name: r.name,
          cuisine,
          category: "Continental & Grill",
          destination: dest,
          hours: ext.opening_hours || "",
          price: null,
          priceTier: "",
          rating: null,
          reviews: null,
          icon: "🍽️",
          desc: r._wikiExtract || buildPlaceDesc(ext, [cuisine, dest, ext.phone || ext["contact:phone"]]),
          dishes: [cuisine],
          images: [verifiedImg],
          imageAttribution: officialSite ? `Official Website (${new URL(officialSite).hostname.replace(/^www\./, "")})` : "Official Website",
          bookingUrl: officialSite || osmLink(r),
          verified: true,
          source: officialSite ? `OpenStreetMap · ${new URL(officialSite).hostname.replace(/^www\./, "")}` : "OpenStreetMap Nominatim",
        };
      })
    );

    for (const item of resolvedOsm) {
      if (item) items.push(item);
    }

    const verifiedItems = dedupeVerifiedBookingItems(items);

    return {
      ok: true,
      category: "restaurants",
      provider: "Verified Official Restaurant Directory + Procinity Business Directory",
      areaLabel: area.label,
      items: verifiedItems,
      fetchedAt: Date.now(),
    };
  });
}

// ==================== TRIPS ====================
export async function getLiveTrips(env, params = {}) {
  const q = String(params.q || "").trim().slice(0, 80);
  const dloc = String(params.dloc || "").trim().slice(0, 60);
  const lat = params.lat != null && params.lat !== "" ? Number(params.lat) : null;
  const lng = params.lng != null && params.lng !== "" ? Number(params.lng) : null;
  const refresh = params.refresh === true || params.refresh === "1";

  const targetQuery = q || dloc || "Uganda";
  const area = await resolveArea({ location: targetQuery, lat, lng, dloc, singleQueryBox: false });
  const cacheKey = `trips|${normStr(targetQuery)}|${normStr(area.label)}`;

  return await withCache(env, cacheKey, refresh, async () => {
    const items = [];
    const qLower = normStr(q);

    if (isUgandaArea(area, dloc, targetQuery)) {
      for (const tr of VERIFIED_UGANDA_TRIPS) {
        if (qLower) {
          const hay = normStr(`${tr.name} ${tr.location} ${tr.desc} ${(tr.highlights || []).join(" ")}`);
          if (!hay.includes(qLower)) continue;
        }
        items.push({ ...tr });
      }
    }

    const osmAttractions = await nominatimSearch("[tourism=attraction]", { viewbox: area.viewbox, bounded: true, limit: 20 }).catch(() => []);
    const namedAttr = dedupeByKey(
      (osmAttractions || []).filter((x) => isNamedRealPoi(x) && (x.category === "tourism" || ["attraction", "museum", "viewpoint", "zoo", "theme_park"].includes(x.type))),
      (x) => `${x.osm_type}:${x.osm_id}|${normStr(x.name)}`
    ).slice(0, 15);

    await enrichWithWikipediaExtracts(namedAttr);

    const resolvedOsm = await Promise.all(
      namedAttr.map(async (r) => {
        const ext = r.extratags || {};
        const officialSite = cleanHttpUrl(ext.website || ext["contact:website"] || ext.url);
        let verifiedImg = cleanHttpUrl(ext.image || "");
        if (verifiedImg && !(await verifyImageUrlLoadable(verifiedImg))) {
          verifiedImg = "";
        }
        if (!verifiedImg && officialSite) {
          verifiedImg = await resolveOfficialSitePhoto(r.name, officialSite, "trip");
        }
        if (!verifiedImg) return null;

        const dest = formatOsmAddress(r) || area.label;
        return {
          id: `trip_osm_${r.osm_type}_${r.osm_id}`,
          name: r.name,
          location: dest,
          country: area.label,
          duration: titleCase(r.type || "Attraction"),
          price: null,
          desc: r._wikiExtract || buildPlaceDesc(ext, [titleCase(r.type || "Attraction"), dest]),
          highlights: [titleCase(r.type || "Attraction"), ext.opening_hours || "OpenStreetMap Verified"].filter(Boolean),
          images: [verifiedImg],
          imageAttribution: officialSite ? `Official Website (${new URL(officialSite).hostname.replace(/^www\./, "")})` : "Official Website",
          bookingUrl: officialSite || osmLink(r),
          verified: true,
          source: officialSite ? `OpenStreetMap · ${new URL(officialSite).hostname.replace(/^www\./, "")}` : "OpenStreetMap Nominatim",
        };
      })
    );

    for (const item of resolvedOsm) {
      if (item) items.push(item);
    }

    const verifiedItems = dedupeVerifiedBookingItems(items);

    return {
      ok: true,
      category: "trips",
      provider: "OpenStreetMap Nominatim + Verified Uganda Trips",
      areaLabel: area.label,
      items: verifiedItems,
      fetchedAt: Date.now(),
    };
  });
}

// ==================== SERVICES ====================
const SRV_CATEGORY_TAGS = {
  "Tattoos & Piercing": ["[shop=tattoo]"],
  "Pest Control": ["pest control"],
  "Plumbing & Electrical": ["[craft=plumber]", "[craft=electrician]"],
  "Cleaning & Laundry": ["[shop=laundry]", "[shop=dry_cleaning]"],
  "Locksmiths & Keys": ["[craft=locksmith]", "locksmith"],
  "Auto Repair & Towing": ["[shop=car_repair]"],
  "Phone & Laptop Repair": ["[shop=electronics_repair]", "[shop=mobile_phone]"],
  "CCTV & Solar": ["solar", "cctv"],
  "Moving & Junk Removal": ["moving", "logistics"],
  "Appliance & AC Repair": ["[craft=hvac]", "appliance repair"],
  "Painting & Pool Care": ["[craft=painter]"],
  "Landscaping & Tree Care": ["[craft=gardener]", "landscaping"],
  "Septic & Drain": ["septic", "drain"],
  "Pet Care & Vet": ["[amenity=veterinary]", "[shop=pet]"],
  "Tailoring & Shoe Repair": ["[craft=tailor]", "[shop=tailor]", "[craft=shoemaker]"],
  "Private Chefs & Catering": ["catering"],
  "Bakers & Florists": ["[shop=bakery]", "[shop=florist]"],
  "Massage & Spa": ["[leisure=spa]", "[shop=massage]"],
  "Beauty, Hair & Barber": ["[shop=hairdresser]", "[shop=beauty]"],
  "Physio & Home Nurse": ["[amenity=clinic]", "physiotherapy"],
  "Dental & Home Lab": ["[amenity=dentist]"],
  "Childcare & Elder Care": ["[amenity=kindergarten]", "childcare"],
  "Photography & Video": ["[craft=photographer]", "photography"],
  "DJs, Sound & Decor": ["sound", "events"],
  "Bodyguards & Security": ["security"],
  "Personal Training": ["[leisure=fitness_centre]"],
  "Tutoring & Music": ["[shop=music]", "tutoring"],
  "Driving Schools": ["[amenity=driving_school]"],
  "Courier & Delivery": ["courier"],
  "Mobile Notary & Legal": ["[office=lawyer]", "[office=notary]"],
};

const ALL_SERVICE_TAGS = [
  "[shop=car_repair]",
  "[shop=hairdresser]",
  "[craft=electrician]",
  "[amenity=veterinary]",
  "[shop=laundry]",
];

export async function getLiveServices(env, params = {}) {
  const q = String(params.q || "").trim().slice(0, 80);
  const location = String(params.location || "").trim().slice(0, 80);
  const category = String(params.category || "All").trim();
  const minRatingRaw = String(params.minRating || "Any rating").trim();
  const lat = params.lat != null && params.lat !== "" ? Number(params.lat) : null;
  const lng = params.lng != null && params.lng !== "" ? Number(params.lng) : null;
  const dloc = String(params.dloc || "").trim().slice(0, 60);
  const refresh = params.refresh === true || params.refresh === "1";

  const area = await resolveArea({ location, q, lat, lng, dloc, singleQueryBox: false });
  const cacheKey = `services|${normStr(area.label)}|${normStr(q)}|${normStr(category)}|${Math.round(area.lat * 100)}|${Math.round(area.lng * 100)}`;

  const data = await withCache(env, cacheKey, refresh, async () => {
    const items = [];
    const qLower = normStr(q);

    if (isUgandaArea(area, location, q)) {
      for (const s of VERIFIED_UGANDA_SERVICES) {
        if (category && category !== "All") {
          const matchCat = s.category === category || normStr(s.type + " " + s.category).includes(normStr(category));
          if (!matchCat) continue;
        }
        if (qLower) {
          const hay = normStr(`${s.name} ${s.provider} ${s.type} ${s.destination} ${s.desc} ${(s.amenities || []).join(" ")}`);
          if (!hay.includes(qLower)) continue;
        }
        items.push({ ...s });
      }
    }

    const rawOsm = [];
    if (q) {
      const textRows = await nominatimSearch(`${q} ${area.label.split(",")[0]}`, { viewbox: area.viewbox, bounded: false, limit: 18 });
      rawOsm.push(...textRows);
      const kwLow = normStr(q);
      const extraTag =
        /tattoo/.test(kwLow) ? "[shop=tattoo]" :
        /plumb/.test(kwLow) ? "[craft=plumber]" :
        /electr/.test(kwLow) ? "[craft=electrician]" :
        /lock/.test(kwLow) ? "[craft=locksmith]" :
        /auto|car|mechanic|garage/.test(kwLow) ? "[shop=car_repair]" :
        /hair|barber|salon|beauty/.test(kwLow) ? "[shop=hairdresser]" :
        /vet|pet/.test(kwLow) ? "[amenity=veterinary]" :
        /dent/.test(kwLow) ? "[amenity=dentist]" :
        /laundry|clean/.test(kwLow) ? "[shop=laundry]" : "";
      if (extraTag) {
        const tagRows = await nominatimSearch(extraTag, { viewbox: area.viewbox, bounded: true, limit: 15 });
        rawOsm.push(...tagRows);
      }
    } else if (category && category !== "All" && SRV_CATEGORY_TAGS[category]) {
      for (const spec of SRV_CATEGORY_TAGS[category]) {
        const query = spec.startsWith("[") ? spec : `${spec} ${area.label.split(",")[0]}`;
        const rows = await nominatimSearch(query, { viewbox: area.viewbox, bounded: spec.startsWith("["), limit: 15 });
        rawOsm.push(...rows);
      }
    } else {
      for (const tag of ALL_SERVICE_TAGS) {
        const rows = await nominatimSearch(tag, { viewbox: area.viewbox, bounded: true, limit: 8 });
        rawOsm.push(...rows);
      }
    }

    const named = dedupeByKey(
      rawOsm.filter((x) => isNamedRealPoi(x)),
      (x) => `${x.osm_type}:${x.osm_id}|${normStr(x.name)}`
    ).slice(0, 25);

    await enrichWithWikipediaExtracts(named);

    const dbBiz = await queryDbBusinesses(env, { categories: ["Services"], q, location: area.explicitLocation });
    for (const b of dbBiz) {
      const imgs = parseDbBizImages(b);
      if (!imgs.length) continue;
      items.push({
        id: `srv_db_${b.id}`,
        name: b.name,
        provider: b.name,
        type: b.category || "Service",
        category: category !== "All" ? category : (b.category || "Services"),
        destination: b.location,
        price: null,
        rating: null,
        reviews: null,
        icon: "🛠️",
        desc: b.description || "Registered Procinity service provider.",
        amenities: [b.phone ? "Phone: " + b.phone : "", b.email ? "Email available" : "", "Procinity Business"].filter(Boolean),
        images: imgs,
        imageAttribution: "Procinity Business Directory",
        bookingUrl: "",
        verified: true,
        source: "Procinity Business Directory",
      });
    }

    const resolvedOsm = await Promise.all(
      named.map(async (r) => {
        const ext = r.extratags || {};
        const officialSite = cleanHttpUrl(ext.website || ext["contact:website"] || ext.url);
        let verifiedImg = cleanHttpUrl(ext.image || "");
        if (verifiedImg && !(await verifyImageUrlLoadable(verifiedImg))) {
          verifiedImg = "";
        }
        if (!verifiedImg && officialSite) {
          verifiedImg = await resolveOfficialSitePhoto(r.name, officialSite, "service");
        }
        if (!verifiedImg) return null;

        const dest = formatOsmAddress(r) || area.label;
        const tpLabel = titleCase(r.type || r.category || "Local Service");
        const amenities = [tpLabel];
        if (ext.opening_hours) amenities.push(String(ext.opening_hours));
        if (ext.phone || ext["contact:phone"]) amenities.push("Phone: " + String(ext.phone || ext["contact:phone"]).trim());

        return {
          id: `srv_osm_${r.osm_type}_${r.osm_id}`,
          name: r.name,
          provider: ext.operator || ext.brand || r.name,
          type: tpLabel,
          category: category !== "All" ? category : tpLabel,
          destination: dest,
          lat: Number(r.lat),
          lng: Number(r.lon),
          price: null,
          rating: null,
          reviews: null,
          icon: "🛠️",
          desc: r._wikiExtract || buildPlaceDesc(ext, [tpLabel, dest, ext.phone || ext["contact:phone"]]),
          amenities,
          images: [verifiedImg],
          imageAttribution: officialSite ? `Official Website (${new URL(officialSite).hostname.replace(/^www\./, "")})` : "Official Website",
          bookingUrl: officialSite || osmLink(r),
          isDirect: !!officialSite,
          verified: true,
          source: officialSite ? `OpenStreetMap · ${new URL(officialSite).hostname.replace(/^www\./, "")}` : "OpenStreetMap Nominatim",
        };
      })
    );

    for (const item of resolvedOsm) {
      if (item) items.push(item);
    }

    const verifiedItems = dedupeVerifiedBookingItems(items);

    return {
      ok: true,
      category: "services",
      provider: "OpenStreetMap Nominatim + Verified Uganda Services",
      areaLabel: area.label,
      items: verifiedItems,
      fetchedAt: Date.now(),
    };
  });

  if (minRatingRaw && minRatingRaw !== "Any rating") {
    const rated = (data.items || []).filter((it) => typeof it.rating === "number" && it.rating > 0);
    return {
      ...data,
      items: rated,
      ratingNotice: rated.length
        ? ""
        : "OpenStreetMap directory listings do not include verified consumer star ratings. Choose 'Any rating' to view all live local service providers.",
    };
  }

  return data;
}

// ==================== FLIGHTS ====================
function extractIata(val) {
  const s = String(val || "").trim().toUpperCase();
  const paren = s.match(/\(([A-Z]{3})\)/);
  if (paren) return paren[1];
  if (/^[A-Z]{3}$/.test(s)) return s;
  return "";
}

async function getAmadeusToken(env) {
  const baseUrl = String(env.AMADEUS_BASE_URL || "https://test.api.amadeus.com").replace(/\/+$/, "");
  if (amadeusTokenCache.token && amadeusTokenCache.baseUrl === baseUrl && Date.now() < amadeusTokenCache.expiresAt - 15000) {
    return { token: amadeusTokenCache.token, baseUrl };
  }
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: env.AMADEUS_CLIENT_ID,
    client_secret: env.AMADEUS_CLIENT_SECRET,
  });
  const res = await fetch(`${baseUrl}/v1/security/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": UA },
    body: body.toString(),
  });
  if (!res.ok) {
    throw new Error(`Amadeus auth failed (HTTP ${res.status})`);
  }
  const tok = await res.json();
  amadeusTokenCache = {
    token: tok.access_token,
    expiresAt: Date.now() + Number(tok.expires_in || 1700) * 1000,
    baseUrl,
  };
  return { token: amadeusTokenCache.token, baseUrl };
}

export async function getLiveFlights(env, params = {}) {
  const from = String(params.from || "").trim();
  const to = String(params.to || "").trim();
  const depart = String(params.depart || "").trim();
  const ret = String(params.ret || "").trim();
  const travelers = Math.min(Math.max(parseInt(params.travelers || "1", 10) || 1, 1), 9);
  const cabin = String(params.cabin || "ECONOMY").trim().toUpperCase().replace(/\s+/g, "_");
  const refresh = params.refresh === true || params.refresh === "1";

  const hasCreds = Boolean(env && env.AMADEUS_CLIENT_ID && env.AMADEUS_CLIENT_SECRET);
  if (!hasCreds) {
    return {
      ok: false,
      configured: false,
      category: "flights",
      provider: "Amadeus Flight Offers API",
      requiredEnv: ["AMADEUS_CLIENT_ID", "AMADEUS_CLIENT_SECRET"],
      error: "Live airline schedules and ticket fares require server-side Amadeus Flight Offers API credentials (AMADEUS_CLIENT_ID and AMADEUS_CLIENT_SECRET).",
      flights: [],
      fetchedAt: Date.now(),
    };
  }

  const originCode = extractIata(from) || "EBB";
  const destCode = extractIata(to);
  if (!destCode) {
    return {
      ok: true,
      configured: true,
      category: "flights",
      provider: "Amadeus Flight Offers API",
      flights: [],
      message: "Enter a destination city or 3-letter IATA airport code (e.g., Nairobi (NBO)) and depart date to search live flights.",
      fetchedAt: Date.now(),
    };
  }

  const depDate = /^\d{4}-\d{2}-\d{2}$/.test(depart)
    ? depart
    : new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const cacheKey = `flights|${originCode}|${destCode}|${depDate}|${ret}|${travelers}|${cabin}`;
  return await withCache(env, cacheKey, refresh, async () => {
    const { token, baseUrl } = await getAmadeusToken(env);
    const qs = new URLSearchParams({
      originLocationCode: originCode,
      destinationLocationCode: destCode,
      departureDate: depDate,
      adults: String(travelers),
      max: "10",
    });
    if (ret && /^\d{4}-\d{2}-\d{2}$/.test(ret)) qs.set("returnDate", ret);
    if (["ECONOMY", "PREMIUM_ECONOMY", "BUSINESS", "FIRST"].includes(cabin)) qs.set("travelClass", cabin);

    const data = await fetchJson(`${baseUrl}/v2/shopping/flight-offers?${qs.toString()}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const carriers = (data && data.dictionaries && data.dictionaries.carriers) || {};
    const offers = Array.isArray(data && data.data) ? data.data : [];

    const flights = offers.map((offer) => {
      const it0 = offer.itineraries && offer.itineraries[0];
      const segs = (it0 && it0.segments) || [];
      const firstSeg = segs[0] || {};
      const lastSeg = segs[segs.length - 1] || firstSeg;
      const carrierCode = firstSeg.carrierCode || "";
      const stops = Math.max(segs.length - 1, 0);
      const dur = String((it0 && it0.duration) || "").replace(/^PT/, "").toLowerCase();
      return {
        id: `fl_${offer.id}`,
        fromCode: (firstSeg.departure && firstSeg.departure.iataCode) || originCode,
        toCode: (lastSeg.arrival && lastSeg.arrival.iataCode) || destCode,
        departAt: (firstSeg.departure && firstSeg.departure.at) || "",
        arriveAt: (lastSeg.arrival && lastSeg.arrival.at) || "",
        duration: dur,
        stops: stops === 0 ? "Direct" : `${stops} ${stops === 1 ? "stop" : "stops"}`,
        airline: carriers[carrierCode] || carrierCode || "Carrier",
        priceTotal: offer.price && offer.price.grandTotal ? Number(offer.price.grandTotal) : null,
        currency: (offer.price && offer.price.currency) || "USD",
        url: `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights to ${destCode} from ${originCode} on ${depDate}`)}`,
      };
    });

    return {
      ok: true,
      configured: true,
      category: "flights",
      provider: "Amadeus Flight Offers API",
      flights,
      items: flights,
      fetchedAt: Date.now(),
    };
  });
}
