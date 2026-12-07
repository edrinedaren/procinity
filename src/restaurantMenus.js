const MENU_CACHE_TTL_MS = 30 * 60 * 1000;
const MENU_CACHE_VERSION = 2;
const memCache = new Map();
let tableReady = false;

function decodeEntities(str) {
  return String(str || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#038;/gi, "&")
    .replace(/&#039;|&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#8211;|&ndash;/gi, "–")
    .replace(/&#8212;|&mdash;/gi, "—")
    .replace(/&#8217;|&rsquo;/gi, "’")
    .replace(/\u200b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseNumPrice(raw) {
  const m = String(raw || "").match(/(\d[\d,]*(?:\.\d{1,2})?)/);
  if (!m) return null;
  const val = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(val) && val > 0 ? val : null;
}

async function ensureMenuCacheTable(env) {
  if (tableReady || !env || !env.DB) return;
  try {
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS restaurant_menus_cache (" +
        "restaurant_id TEXT PRIMARY KEY, " +
        "payload TEXT NOT NULL, " +
        "fetched_at INTEGER NOT NULL" +
      ")"
    ).run();
    tableReady = true;
  } catch (e) {
    console.warn("[restaurantMenus] cache table init warning:", e && e.message ? e.message : e);
  }
}

async function fetchHtml(url, timeoutMs = 7500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; ProcinityMenuSync/1.0)",
        accept: "text/html,application/xhtml+xml,application/json",
      },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseRootsJsonLd(html) {
  if (!html) return null;
  const categories = [];
  const matches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of matches) {
    try {
      const parsed = JSON.parse(m[1]);
      const graph = Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
      for (const node of graph) {
        const sections = node && Array.isArray(node.hasMenuSection) ? node.hasMenuSection : null;
        if (!sections) continue;
        for (const sec of sections) {
          const catName = decodeEntities(sec.name || "Menu");
          const rawItems = Array.isArray(sec.hasMenuItem) ? sec.hasMenuItem : [];
          const items = [];
          for (const it of rawItems) {
            const name = decodeEntities(it.name);
            const offer = Array.isArray(it.offers) ? it.offers[0] : it.offers;
            const price = parseNumPrice(offer && offer.price);
            const desc = decodeEntities(it.description || "");
            if (name && price) {
              items.push({ name, price, desc });
            }
          }
          if (items.length) {
            categories.push({ name: catName, items: items.slice(0, 12) });
          }
        }
      }
    } catch {
      // ignore malformed ld+json block
    }
  }
  const total = categories.reduce((sum, c) => sum + c.items.length, 0);
  if (categories.length < 3 || total < 10) return null;
  return categories.slice(0, 12);
}

function parseWpCafeMenu(html) {
  if (!html) return null;
  const headingMatches = [...html.matchAll(/<h[23][^>]*class="[^"]*(?:elementor-heading-title|wpc-post-title|wpcafe|title|heading)[^"]*"[^>]*>([\s\S]*?)<\/h[23]>([\s\S]*?)(?=<h[23][^>]*class="[^"]*(?:elementor-heading-title|wpc-post-title|wpcafe|title|heading)[^"]*"|$)/gi)];
  const map = new Map();
  let curCat = "Breakfast";
  for (const m of headingMatches) {
    const rawHeading = decodeEntities(m[1].replace(/<[^>]+>/g, " "));
    if (!rawHeading || /cart|checkout|search|total|subtotal/i.test(rawHeading)) continue;
    const priceMatch = rawHeading.match(/UGX\s*([\d,]+)/i);
    if (!priceMatch) {
      if (rawHeading.length <= 42 && !/\d/.test(rawHeading)) {
        curCat = rawHeading
          .replace(/^Break\s*Fast$/i, "Breakfast")
          .replace(/^Starter[​\s]*$/i, "Starters")
          .replace(/^Soup$/i, "Soups")
          .replace(/^DELICIOUS DESSERT$/i, "Desserts")
          .replace(/^Wok\s*&\s*Curries$/i, "Wok & Curries")
          .replace(/^Burgers\s*&\s*wraps$/i, "Burgers & Wraps")
          .replace(/^Platter\s*to\s*Share$/i, "Platters to Share");
      }
      continue;
    }
    const name = rawHeading.replace(/UGX\s*[\d,]+/i, "").trim();
    const price = parseNumPrice(priceMatch[1]);
    const pMatch = m[2].match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    let desc = pMatch ? decodeEntities(pMatch[1].replace(/<[^>]+>/g, " ")) : "";
    if (!desc) {
      const dMatch = m[2].match(/class="[^"]*(?:desc|wpc-item-desc|description)[^"]*"[^>]*>([\s\S]*?)<\/(?:div|p)>/i);
      if (dMatch) desc = decodeEntities(dMatch[1].replace(/<[^>]+>/g, " "));
    }
    if (/no products in the cart/i.test(desc)) desc = "";
    if (name && price && name.length <= 95) {
      if (!map.has(curCat)) map.set(curCat, []);
      map.get(curCat).push({ name, price, desc });
    }
  }
  const categories = [...map.entries()].map(([name, items]) => ({ name, items }));
  const total = categories.reduce((sum, c) => sum + c.items.length, 0);
  if (categories.length < 3 || total < 10) return null;
  return categories;
}

function parsePiatoMenu(html) {
  if (!html) return null;
  const lines = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<(?:h[1-6]|div|p|li|tr|td|span)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .split("\n")
    .map((s) => decodeEntities(s))
    .filter(Boolean);

  const isPriceLine = (s) => /^[\d,]+\s*\/-$/.test(s);
  const map = new Map();
  let curCat = "Menu";
  const skipCat = /^(contact us|close|find a table|sides for breakfast|breakfast is served|all prices|menu)$/i;

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const next1 = lines[i + 1] || "";
    const next2 = lines[i + 2] || "";

    if (
      l.length >= 4 &&
      l.length <= 34 &&
      !isPriceLine(l) &&
      !isPriceLine(next1) &&
      !/\d/.test(l) &&
      !skipCat.test(l) &&
      /^(Breakfast|Starters & Soups|Starters|Soups|Salads|Burgers & Sandwiches|Burgers|Sandwiches|Pizza|Pastas|Pasta|Grills|Main Courses|Steaks|Fish|Chicken|Vegetarian|Indian Cuisine|Desserts|Platters|Drinks)$/i.test(l)
    ) {
      curCat = l.replace(/&amp;/g, "&");
      continue;
    }

    if (isPriceLine(l) && i > 0) {
      const nameRaw = lines[i - 1];
      const price = parseNumPrice(l);
      if (!nameRaw || !price || price < 4000 || nameRaw.length > 90 || isPriceLine(nameRaw)) continue;
      let desc = "";
      if (next1 && !isPriceLine(next1) && !isPriceLine(next2) && next1.length > 6 && !/^(Breakfast|Starters|Soups|Salads|Pizza|Pastas|Fish|Desserts)$/i.test(next1)) {
        desc = next1;
      }
      const cleanName = nameRaw
        .split(" ")
        .map((w) => (w.length > 2 && w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w))
        .join(" ");
      if (!map.has(curCat)) map.set(curCat, []);
      map.get(curCat).push({ name: cleanName, price, desc });
    }
  }

  const categories = [...map.entries()]
    .filter(([, items]) => items.length > 0)
    .map(([name, items]) => ({ name, items: items.slice(0, 14) }));
  const total = categories.reduce((sum, c) => sum + c.items.length, 0);
  if (categories.length < 3 || total < 12) return null;
  return categories.slice(0, 12);
}

function parseCafeRezeMenu(html) {
  if (!html) return null;
  const blocks = html.split(/<div class="home-category-block-header[^"]*">/i);
  const categories = [];
  for (let i = 1; i < blocks.length; i++) {
    const catM = blocks[i].match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
    const catName = catM ? decodeEntities(catM[1].replace(/<[^>]+>/g, " ")) : "";
    if (!catName) continue;
    const cards = [...blocks[i].matchAll(/<article[^>]*class="[^"]*home-bestseller-card[^"]*"[^>]*>([\s\S]*?)<\/article>/gi)];
    const items = [];
    for (const c of cards) {
      const nM = c[1].match(/<h4[^>]*class="[^"]*home-bestseller-name[^"]*"[^>]*>([\s\S]*?)<\/h4>/i);
      const pM = c[1].match(/class="price-badge-desktop"[^>]*>([\s\S]*?)<\/span>/i);
      const name = nM ? decodeEntities(nM[1].replace(/<[^>]+>/g, " ")) : "";
      const price = pM ? parseNumPrice(pM[1]) : null;
      if (name && price) items.push({ name, price, desc: "" });
    }
    if (items.length) categories.push({ name: catName, items: items.slice(0, 14) });
  }
  const total = categories.reduce((sum, c) => sum + c.items.length, 0);
  if (categories.length < 2 || total < 6) return null;
  return categories.slice(0, 12);
}

function parseAntoniosMenu(html) {
  if (!html) return null;
  const catChunks = html.split(/<h3[^>]*class="menu-cat-heading"[^>]*>/i);
  const categories = [];
  for (let i = 1; i < catChunks.length; i++) {
    const endH3 = catChunks[i].indexOf("</h3>");
    if (endH3 < 0) continue;
    const catName = decodeEntities(catChunks[i].slice(0, endH3).replace(/<[^>]+>/g, " "));
    const rest = catChunks[i].slice(endH3);
    const matches = [...rest.matchAll(/<article[^>]*class="menu-item"[^>]*>([\s\S]*?)<\/article>/gi)];
    const items = [];
    for (const m of matches) {
      const nM = m[1].match(/<p[^>]*class="menu-item-name"[^>]*>([\s\S]*?)<\/p>/i);
      const pM = m[1].match(/<strong[^>]*>([\s\S]*?)<\/strong>/i);
      const dM = m[1].match(/<\/p>\s*<p[^>]*>([\s\S]*?)<\/p>/i);
      const name = nM ? decodeEntities(nM[1].replace(/<[^>]+>/g, " ")) : "";
      const price = pM ? parseNumPrice(pM[1]) : null;
      const desc = dM ? decodeEntities(dM[1].replace(/<[^>]+>/g, " ")) : "";
      if (name && price) items.push({ name, price, desc });
    }
    if (catName && items.length) categories.push({ name: catName, items: items.slice(0, 14) });
  }
  const total = categories.reduce((sum, c) => sum + c.items.length, 0);
  if (categories.length < 3 || total < 10) return null;
  return categories.slice(0, 14);
}

function parseShopifyProductsMenu(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const products = Array.isArray(parsed && parsed.products) ? parsed.products : [];
    const map = new Map();
    for (const p of products) {
      const name = decodeEntities(p.title || "");
      const rawType = decodeEntities(p.product_type || "Delicatessen");
      const cat = rawType
        ? rawType.replace(/\b\w/g, (ch) => ch.toUpperCase())
        : "Delicatessen";
      const v = Array.isArray(p.variants) ? p.variants[0] : null;
      const price = parseNumPrice(v && v.price);
      const desc = decodeEntities(String(p.body_html || "").replace(/<[^>]+>/g, " ")).slice(0, 180);
      if (name && price) {
        if (!map.has(cat)) map.set(cat, []);
        map.get(cat).push({ name, price, desc });
      }
    }
    const categories = [...map.entries()]
      .filter(([, items]) => items.length > 0)
      .map(([name, items]) => ({ name, items: items.slice(0, 14) }));
    const total = categories.reduce((s, c) => s + c.items.length, 0);
    if (categories.length < 2 || total < 8) return null;
    return categories.slice(0, 12);
  } catch {
    return null;
  }
}

const RESTAURANT_MENUS = {
  res_1: {
    id: "res_1",
    name: "Café Javas (CJ's)",
    currency: "UGX",
    menuUrl: "https://cafejavas.co.ug/",
    categories: [
      {
        name: "Breakfast",
        items: [
          { name: "CJ's House Breakfast", price: 34000, tag: "Popular", desc: "Eggs any style, beef sausages, beef strips, home fries, toast, fresh juice, and house coffee or tea." },
          { name: "Breakfast Burger Combo", price: 34000, desc: "Beef or chicken patty with fried egg and bell peppers on a sesame bun, served with home fries & pancakes." },
          { name: "Grilled Chicken & Eggs", price: 34000, desc: "Herb-grilled chicken breast paired with two eggs, home fries, toast, fresh juice, and hot drink." },
          { name: "Loaded Chapati Combo", price: 34000, desc: "Folded chapati omelette with spiced fillings, breakfast potatoes, fresh juice, and coffee or tea." }
        ]
      },
      {
        name: "Burgers & Sandwiches",
        items: [
          { name: "Chicken Burger", price: 29500, desc: "Grilled chicken breast, shredded lettuce, tomato, caramelized onion, and house mayo." },
          { name: "Big Ben Burger", price: 35000, tag: "Popular", desc: "Double flame-grilled beef patties, melted cheddar, smoky sauce, and crisp fries." },
          { name: "Mexican Burger", price: 34000, tag: "Spicy", desc: "Seasoned patty topped with jalapeños, salsa, melted cheese, and guacamole." },
          { name: "Chicken Avocado Melt", price: 34000, desc: "Toasted artisan bread with tender grilled chicken, ripe avocado, and melted mozzarella." }
        ]
      },
      {
        name: "Generous Big Meals & Pizza",
        items: [
          { name: "Juicy Grilled Chicken Breast Combo", price: 54000, tag: "Chef's Pick", desc: "Double marinated chicken breasts served with chips, rice or mash, and fresh juice." },
          { name: "Caribbean Jerk Chicken Combo", price: 51000, tag: "Spicy", desc: "Chargrilled spiced chicken with seasoned rice, sautéed vegetables, and juice." },
          { name: "Chicken Hawaii Pizza", price: 39000, desc: "Grilled chicken cubes, sweet pineapple, BBQ glaze, and mozzarella on stuffed crust." },
          { name: "Chicken Alfredo Pasta", price: 36000, desc: "Fettuccine tossed in rich parmesan cream sauce with grilled chicken strips." }
        ]
      },
      {
        name: "Coffee, Shakes & Desserts",
        items: [
          { name: "Peanut Butter Chocolate Milkshake", price: 19000, tag: "Popular", desc: "Thick hand-spun ice cream shake blended with roasted peanut butter and cocoa." },
          { name: "Cappuccino / Café Latte", price: 11000, desc: "Freshly pulled espresso with velvety steamed milk." },
          { name: "Fresh Tropical Juice", price: 12000, desc: "Cold-pressed passion, pineapple, watermelon, or cocktail blend." },
          { name: "Decadent Cake Slice", price: 18000, desc: "Daily bakery selection including red velvet, fudge chocolate, or carrot cake." }
        ]
      }
    ]
  },
  res_2: {
    id: "res_2",
    name: "The Lawns Restaurant",
    currency: "UGX",
    menuUrl: "https://thelawns.co.ug/menu/",
    liveParser: "wpcafe",
    categories: [
      {
        name: "Breakfast & Starters",
        items: [
          { name: "Hunter's Breakfast Rolex", price: 35000, tag: "Popular", desc: "Omelette, grilled antelope or buffalo sausage, and cabbage rolled in chapatti with home fries." },
          { name: "Avocado Toast", price: 25000, tag: "Vegetarian", desc: "Fresh avocado salsa served on two crispy artisan toast slices." },
          { name: "Sizzling Eland & Pineapple Skewers", price: 39000, tag: "Chef's Pick", desc: "Lightly seasoned eland tender cubes and pineapple on skewers with peppercorn sauce." },
          { name: "Antelope Meatballs", price: 39000, desc: "Spiced wild antelope meatballs glazed with classic Cumberland sauce." }
        ]
      },
      {
        name: "Steaks, Pork & Wild Game",
        items: [
          { name: "Lawns Super Steak", price: 69000, tag: "Chef's Pick", desc: "Prime beef cut stuffed with mustard, peppercorn & garlic, served with potato & sauce." },
          { name: "T-Bone Steak", price: 89000, desc: "Chargrilled to your preference and topped with garlic butter and mushroom sauce." },
          { name: "550g Rack of Pork Ribs", price: 65000, tag: "Popular", desc: "Slow-braised chargrilled pork ribs glazed in BBQ, sticky, or honey-ginger sauce." },
          { name: "Antelope Muchomo", price: 69000, desc: "Skewered antelope fillet cubes with bell peppers and onions." },
          { name: "Game Meat Platter (To Share)", price: 120000, tag: "Popular", desc: "Four chef-selected cuts of wild game (800g–1kg) served with fries and sauces." }
        ]
      },
      {
        name: "Desserts",
        items: [
          { name: "Hot Chocolate Brownie", price: 22000, desc: "Warm dark chocolate brownie served with vanilla ice cream." },
          { name: "Baileys Brownie Parfait", price: 28000, desc: "Layered brownie pieces, whipped cream, and Baileys drizzle." },
          { name: "Banoffee Sundae", price: 24000, desc: "Caramelized banana, toffee sauce, biscuit crumble, and cream." }
        ]
      }
    ]
  },
  res_3: {
    id: "res_3",
    name: "Yujo Izakaya",
    currency: "UGX",
    menuUrl: "https://www.yujo.ug/menu",
    categories: [
      {
        name: "Sushi & Sashimi",
        items: [
          { name: "Volcano Roll (8 pcs)", price: 38000, tag: "Popular", desc: "Crispy prawn tempura maki topped with spicy mayo, tobiko, and seared fish." },
          { name: "Rainbow Roll (8 pcs)", price: 42000, desc: "California roll layered with fresh salmon, tuna, and avocado." },
          { name: "Wagyu Beef Gunkan", price: 45000, tag: "Chef's Pick", desc: "Torch-seared Japanese wagyu over seasoned sushi rice with truffle soy." },
          { name: "Chef's Sashimi & Sushi Platter", price: 95000, desc: "Assorted nigiri, sashimi cuts, and signature maki rolls for sharing." }
        ]
      },
      {
        name: "Ramen & Izakaya Plates",
        items: [
          { name: "Tonkotsu Pork Ramen", price: 40000, tag: "Popular", desc: "Rich slow-simmered pork bone broth, chashu pork, soft egg, and wheat noodles." },
          { name: "Chicken Yakiudon", price: 35000, desc: "Wok-tossed thick udon noodles with grilled chicken, cabbage, and savory soy glaze." },
          { name: "Pork & Ginger Gyoza (6 pcs)", price: 26000, desc: "Pan-seared Japanese dumplings served with sesame chili dipping sauce." },
          { name: "Chicken Karaage", price: 28000, desc: "Crispy ginger-soy marinated fried chicken bites with Japanese yuzu mayo." }
        ]
      },
      {
        name: "Teppanyaki Courses",
        items: [
          { name: "Vegetarian Teppanyaki Course", price: 100000, tag: "Vegetarian", desc: "Multi-course table-side grilled tofu, seasonal vegetables, fried rice, and soup." },
          { name: "Mini Chicken or Beef Teppanyaki", price: 125000, desc: "Live teppan-grilled chicken or beef fillet with garlic fried rice and vegetables." },
          { name: "Yujo Special Teppanyaki", price: 250000, tag: "Chef's Pick", desc: "Multi-course live show featuring king prawns, Norwegian salmon, and tenderloin." },
          { name: "Seafood Special Teppanyaki", price: 300000, desc: "Luxury live teppan feast with lobster tail, salmon, prawns, and fried rice." }
        ]
      }
    ]
  },
  res_4: {
    id: "res_4",
    name: "Piato Restaurant",
    currency: "UGX",
    menuUrl: "https://piatokampala.com/menu/",
    liveParser: "piato",
    categories: [
      {
        name: "Breakfast",
        items: [
          { name: "American Breakfast", price: 43000, tag: "Popular", desc: "Two eggs, sausages or mini steak, baked beans, mushrooms, toast or pancake, fruit, juice & coffee." },
          { name: "English Breakfast", price: 40000, desc: "Two eggs, streaky bacon, sausages, baked beans, mushrooms, potatoes, toast, juice & tea." },
          { name: "The Vegetarian Combo", price: 32000, tag: "Vegetarian", desc: "Poached eggs, pancake, sautéed spinach and mushrooms, avocado, potatoes, juice & coffee." },
          { name: "American Pancakes", price: 20000, desc: "Three fluffy buttermilk pancakes with seasonal fruit and honey or maple syrup." }
        ]
      },
      {
        name: "Grills & Mains",
        items: [
          { name: "Kampala Mixed Grill", price: 65000, tag: "Popular", desc: "Chargrilled steak, chicken skewers, pork ribs, and sausages with fries and grilled tomato." },
          { name: "Caribbean Jerk Chicken", price: 48000, tag: "Spicy", desc: "Spiced herb-grilled chicken served with seasoned rice and sautéed vegetables." },
          { name: "Fish & Chips", price: 45000, desc: "Crispy golden Nile perch fillet with hand-cut chips and tartar sauce." },
          { name: "Piato Beef Burger", price: 38000, desc: "Flame-grilled beef patty with cheddar, caramelized onions, lettuce, and chips." }
        ]
      },
      {
        name: "Pizza & Pasta",
        items: [
          { name: "Grilled Chicken Alfredo", price: 42000, desc: "Fettuccine pasta in creamy garlic parmesan sauce with roasted chicken." },
          { name: "BBQ Chicken Wood-Fired Pizza", price: 43000, desc: "Smoky barbecue chicken, red onions, sweetcorn, and melted mozzarella." },
          { name: "Margherita Pizza", price: 36000, tag: "Vegetarian", desc: "San Marzano tomato base, fresh mozzarella, and sweet garden basil." }
        ]
      }
    ]
  },
  res_5: {
    id: "res_5",
    name: "Le Château Brasserie Belge",
    currency: "UGX",
    menuUrl: "https://lechateaukla.com/",
    categories: [
      {
        name: "Starters & Tapas",
        items: [
          { name: "Belgian Beef Carpaccio", price: 48000, desc: "Paper-thin cured tenderloin with aged parmesan shavings, capers, and rocket." },
          { name: "Garlic & Herb Escargots", price: 52000, desc: "Baked snails in parsley garlic butter served with warm artisan baguette." },
          { name: "Trio of Brasserie Tapas", price: 58000, tag: "Popular", desc: "Curated European small plates ideal for sharing with aperitifs." }
        ]
      },
      {
        name: "Belgian Classics & Steaks",
        items: [
          { name: "Moules-Frites (Belgian Mussels)", price: 115000, tag: "Chef's Pick", desc: "Steamed mussels in white wine, shallots, and celery broth with crispy Belgian fries." },
          { name: "Prime Angus Ribeye Steak", price: 135000, tag: "Popular", desc: "Chargrilled aged Angus ribeye served with béarnaise or green peppercorn sauce and fries." },
          { name: "Pan-Seared Nile Perch & Beurre Blanc", price: 95000, desc: "Fresh Ugandan Nile perch fillet with saffron butter sauce and market vegetables." },
          { name: "Slow-Roasted Belgian Beef Stew", price: 120000, desc: "Classic Carbonnade Flamande braised in dark Belgian ale with mash." }
        ]
      },
      {
        name: "Brunch & Desserts",
        items: [
          { name: "Monthly Bottomless Brunch", price: 170000, tag: "Popular", desc: "Signature weekend feast featuring European brunch courses and free-flowing drinks." },
          { name: "Warm Belgian Chocolate Fondant", price: 35000, desc: "Molten dark Belgian chocolate cake paired with vanilla bean ice cream." }
        ]
      }
    ]
  },
  res_6: {
    id: "res_6",
    name: "The Roots Restaurant",
    currency: "UGX",
    menuUrl: "https://therootsrestaurant.ug/menu",
    liveParser: "roots_jsonld",
    categories: [
      {
        name: "Breakfast",
        items: [
          { name: "Chapatti and Egg Combo", price: 30000, desc: "Fried egg, potato cubes, chapatti, vegetables, and baked beans." },
          { name: "Katogo Combo", price: 25000, tag: "Popular", desc: "Traditional peas, offals, or beans katogo served with fresh fruit, juice, and tea." },
          { name: "Rolex", price: 10000, desc: "Classic Ugandan Spanish omelette rolled in freshly griddled chapatti." },
          { name: "English Breakfast", price: 35000, desc: "Sausage, eggs, toast, baked beans, tomato, gonja wedges, tea, and fresh juice." }
        ]
      },
      {
        name: "Traditional Luwombo & Local Mains",
        items: [
          { name: "Beef Luwombo", price: 38000, tag: "Chef's Pick", desc: "Slow-steamed tender beef in rich groundnut sauce wrapped in banana leaves with local starches." },
          { name: "Chicken Luwombo", price: 36000, tag: "Popular", desc: "Traditional Ugandan chicken steamed in banana leaves, served with matooke, sweet potatoes & rice." },
          { name: "Boiled Goat Meat & Broth", price: 38000, desc: "Slow-simmered local goat stew seasoned with natural herbs and served with choice of starch." },
          { name: "Whole Charcoal-Grilled Tilapia", price: 42000, desc: "Fresh Lake Victoria tilapia grilled over charcoal with local greens and chips or matooke." },
          { name: "Mushroom in Groundnut Sauce", price: 30000, tag: "Vegetarian", desc: "Oyster mushrooms simmered in creamy roasted groundnut sauce with traditional sides." }
        ]
      },
      {
        name: "Platters & Drinks",
        items: [
          { name: "The Roots Special Platter", price: 120000, tag: "Popular", desc: "Charcoal-grilled chicken, roast goat, beef sausage, fried plantain, chips, and steamed greens." },
          { name: "Fresh Tropical Juice", price: 12000, desc: "Freshly squeezed passion, mango, or pineapple juice with zero added sugar." }
        ]
      }
    ]
  },
  res_7: {
    id: "res_7",
    name: "Endiro Coffee",
    currency: "UGX",
    menuUrl: "https://endirocoffee.com/",
    categories: [
      {
        name: "Single-Origin Ugandan Coffee",
        items: [
          { name: "Bududa Arabica Pour-Over", price: 14000, tag: "Popular", desc: "Single-origin Mount Elgon Ugandan Arabica brewed fresh by hand." },
          { name: "Cappuccino / Flat White", price: 13000, desc: "Double espresso topped with steamed dairy or oat/almond milk." },
          { name: "Iced Caramel Latte", price: 16000, desc: "Chilled espresso over ice with house caramel and milk." },
          { name: "Spiced African Chai", price: 12000, desc: "Simmered Ugandan black tea infused with ginger, cardamom, and cinnamon." }
        ]
      },
      {
        name: "All-Day Breakfast & Rolex",
        items: [
          { name: "The Endiro Rolex Wrap", price: 24000, tag: "Chef's Pick", desc: "Artisan chapatti stuffed with herb omelette, avocado, tomatoes, and greens." },
          { name: "Savory Chicken & Waffle Plate", price: 32000, tag: "Popular", desc: "Crispy Belgian-style waffle topped with spiced chicken strips and honey drizzle." },
          { name: "Avocado & Poached Egg Toast", price: 26000, tag: "Vegetarian", desc: "Sourdough toast topped with smashed avocado, two poached eggs, and chili flakes." },
          { name: "Vegan Power Bowl", price: 29000, tag: "Vegetarian", desc: "Quinoa, roasted sweet potato, chickpeas, avocado, and tahini lemon dressing." }
        ]
      },
      {
        name: "Smoothies & Pastries",
        items: [
          { name: "Tropical Mango Passion Smoothie", price: 18000, desc: "Blended ripe mango, fresh passionfruit, banana, and yoghurt." },
          { name: "Warm Cinnamon Roll", price: 14000, desc: "Baked daily in-house with cream cheese vanilla glaze." }
        ]
      }
    ]
  },
  res_8: {
    id: "res_8",
    name: "Banana Bar & Bistro",
    currency: "UGX",
    menuUrl: "https://www.bananabarug.com/menu",
    categories: [
      {
        name: "Grills & Hanging Skewers",
        items: [
          { name: "Hanging Beef & Chicken Skewers", price: 58000, tag: "Chef's Pick", desc: "Chargrilled marinated skewers served suspended with garlic butter, fries, and slaw." },
          { name: "Nyama Choma Sharing Platter", price: 85000, tag: "Popular", desc: "Flame-grilled goat and beef cuts with kachumbari, roast potatoes, and dipping sauces." },
          { name: "Smokey BBQ Burger", price: 45000, desc: "Juicy beef or chicken patty with smoky BBQ glaze, cheddar, onion rings, and chips." }
        ]
      },
      {
        name: "Stone-Baked Pizzas",
        items: [
          { name: "Margherita Pizza", price: 35000, tag: "Vegetarian", desc: "Classic tomato sauce, mozzarella, and fresh basil on crisp thin dough." },
          { name: "Chicken BBQ / Hawaiian Pizza", price: 45000, desc: "Chargrilled chicken, red onions, mozzarella, and tangy BBQ or pineapple." },
          { name: "Meat Lovers Pizza", price: 55000, tag: "Popular", desc: "Loaded with spiced beef, pepperoni, bacon, and extra mozzarella." }
        ]
      },
      {
        name: "Coffee & Signature Drinks",
        items: [
          { name: "Double Espresso", price: 10000, desc: "Rich double shot of roasted East African espresso." },
          { name: "Iced Latte", price: 15000, desc: "Chilled espresso poured over cold milk and ice." },
          { name: "Bugolobi Passion Mojito", price: 28000, tag: "Popular", desc: "Fresh mint, lime, cane sugar, and Ugandan passionfruit cocktail." }
        ]
      }
    ]
  },
  res_9: {
    id: "res_9",
    name: "Carnivore Restaurant",
    currency: "KES",
    menuUrl: "https://tamarind.co.ke/carnivore/",
    categories: [
      {
        name: "Signature Charcoal Experience",
        items: [
          { name: "The Beast of a Feast (All-You-Can-Eat)", price: 5200, tag: "Popular", desc: "Carved tableside from Maasai swords: prime beef, lamb, pork, chicken, ostrich & crocodile, plus soup, salads, sides, desserts & Kenyan coffee." },
          { name: "Vegetarian Feast Menu", price: 4200, tag: "Vegetarian", desc: "Full soup, salad bar, charcoal-grilled vegetable skewers, stuffed peppers, sides, and dessert." }
        ]
      },
      {
        name: "À La Carte Steaks & Roast Platters",
        items: [
          { name: "Mbuzi Roast Meat Platter", price: 2800, tag: "Chef's Pick", desc: "Charcoal-roasted goat meat served with kachumbari, ugali or chips." },
          { name: "T-Bone Steak (500g)", price: 3980, desc: "Prime aged Kenyan beef T-bone grilled over hardwood charcoal." },
          { name: "Rib-Eye Steak on Bone (375g)", price: 3180, desc: "Charcoal-seared bone-in ribeye with house herb butter." },
          { name: "600g Charcoal Beef Ribs", price: 2950, desc: "Slow-roasted beef ribs basted with smoky Carnivore glaze." },
          { name: "Whole Tilapia & Chips", price: 1900, desc: "Crispy fried or grilled whole tilapia served with fries." }
        ]
      },
      {
        name: "Sides & Signature Cocktails",
        items: [
          { name: "Classic Carnivore Dawa", price: 950, tag: "Popular", desc: "Vodka, fresh lime, crushed ice, and Kenyan honey stirred with a traditional dawa stick." },
          { name: "Tamutura Local Sausage", price: 420, desc: "Traditional Kenyan spiced sausage grilled over embers." }
        ]
      }
    ]
  },
  res_10: {
    id: "res_10",
    name: "Heaven Restaurant",
    currency: "RWF",
    menuUrl: "https://heavenrwanda.com/",
    categories: [
      {
        name: "Starters & Soups",
        items: [
          { name: "Lake Kivu Sambaza", price: 10000, tag: "Popular", desc: "Crisp fried Lake Kivu sardines served with tangy citrus chili dipping sauce." },
          { name: "Coconut Nile Perch Fish Cakes", price: 10000, tag: "Chef's Pick", desc: "Pan-seared fish cakes crusted with toasted coconut and served with mango salsa." },
          { name: "Virunga Yam Croquette", price: 9000, tag: "Vegetarian", desc: "Crispy local yam croquettes with spiced tomato chutney." },
          { name: "Roasted Butternut & Peanut Soup", price: 8000, tag: "Vegetarian", desc: "Velvety Rwandan squash soup finished with roasted peanut crunch." }
        ]
      },
      {
        name: "Salads & Mains",
        items: [
          { name: "Kuku Paka (Coconut Chicken Curry)", price: 17000, tag: "Popular", desc: "Swahili-style chargrilled chicken simmered in spiced coconut curry sauce with rice." },
          { name: "Heaven Rwandan Agatogo", price: 12000, tag: "Vegetarian", desc: "Traditional braised green plantain and seasonal vegetable stew (add beef or chicken +RWF 3,000)." },
          { name: "Roasted Whole Lakeside Tilapia", price: 20000, desc: "Herb-stuffed whole tilapia roasted to order with local greens and sautéed potatoes." },
          { name: "Slow-Cooked Goat Stew", price: 17000, desc: "Tender spiced goat braised in aromatic tomato-garlic sauce." },
          { name: "Crispy Avocado Salad", price: 12000, tag: "Vegetarian", desc: "Organic mixed greens, crispy panko avocado, cherry tomatoes, and passionfruit vinaigrette." }
        ]
      }
    ]
  },
  res_11: {
    id: "res_11",
    name: "Java House",
    currency: "KES",
    menuUrl: "https://javahouseafrica.com/",
    categories: [
      {
        name: "Kenyan AA Coffee & Dawa",
        items: [
          { name: "House Coffee (Double)", price: 310, tag: "Popular", desc: "Signature freshly roasted 100% Kenyan AA dark roast coffee." },
          { name: "Cappuccino / Caffè Latte", price: 390, desc: "Freshly pulled espresso topped with steamed milk foam." },
          { name: "Classic Java Dawa", price: 290, tag: "Popular", desc: "Hot soothing blend of fresh lemon, crushed ginger, and Kenyan honey." },
          { name: "Iced Vanilla Latte", price: 410, desc: "Double espresso shaken with cold milk, ice, and vanilla syrup." }
        ]
      },
      {
        name: "Breakfast & Sandwiches",
        items: [
          { name: "Full Java Breakfast", price: 1050, tag: "Popular", desc: "Two eggs any style, beef or pork sausages, bacon, home fries, baked beans, and toast." },
          { name: "Egg & Cheese Bacon Croissant", price: 480, desc: "Flaky butter croissant filled with scrambled egg, cheddar, and smoky bacon." },
          { name: "BBQ Chicken Club Sandwich", price: 750, desc: "Triple-decker toasted sandwich with grilled BBQ chicken, bacon, lettuce, and fries." }
        ]
      },
      {
        name: "Mains, Burgers & Cakes",
        items: [
          { name: "Double-Double Burger", price: 1500, tag: "Chef's Pick", desc: "Two flame-grilled beef patties, double cheddar, secret Java sauce, and fries." },
          { name: "Chicken Mandi", price: 1490, desc: "Fragrant spiced basmati rice served with slow-roasted half chicken and salsa." },
          { name: "Chips Masala", price: 490, tag: "Spicy", desc: "Crispy fries tossed in tangy spiced tomato-garlic masala sauce." },
          { name: "Chocolate Fudge / Carrot Cake Slice", price: 470, desc: "Freshly baked multi-layer cake slice." }
        ]
      }
    ]
  },
  res_12: {
    id: "res_12",
    name: "La Colombe",
    currency: "ZAR",
    menuUrl: "https://www.lacolombe.restaurant/",
    categories: [
      {
        name: "Tasting Menus",
        items: [
          { name: "Reduced Lunch Tasting Menu", price: 1995, tag: "Popular", desc: "Seasonal multi-course Constantia culinary journey showcasing Cape seafood, game, and Asian-French flair." },
          { name: "Full Gourmand Tasting Menu", price: 2195, tag: "Chef's Pick", desc: "Flagship multi-course evening tasting experience including Tuna 'La Colombe', wagyu, and petit fours." },
          { name: "Vegetarian Gourmand Menu", price: 1995, tag: "Vegetarian", desc: "Complete plant-focused tasting progression crafted from estate garden produce." }
        ]
      },
      {
        name: "Wine Pairings",
        items: [
          { name: "Classic Estate Wine Pairing", price: 1150, desc: "Curated pairing of premier Constantia and Western Cape vintages across each course." },
          { name: "Rare & Iconic Wine Pairing", price: 2450, desc: "Cellar selection of limited-release South African and French fine wines." }
        ]
      }
    ]
  },
  res_13: {
    id: "res_13",
    name: "Dishoom Covent Garden",
    currency: "GBP",
    menuUrl: "https://www.dishoom.com/",
    categories: [
      {
        name: "Breakfast & Small Plates",
        items: [
          { name: "Bacon Naan Roll", price: 8.50, tag: "Popular", desc: "Smoked streaky bacon in freshly baked tandoor naan with chili tomato jam and cream cheese." },
          { name: "Okra Fries", price: 6.90, tag: "Vegetarian", desc: "Fine lady's fingers crisp-fried with kala namak and lime." },
          { name: "Keema Pau", price: 10.90, desc: "Spiced minced lamb curry served with toasted buttered buns." }
        ]
      },
      {
        name: "Ruby, Grills & Biryanis",
        items: [
          { name: "House Black Daal", price: 10.50, tag: "Chef's Pick", desc: "Dark, rich urad lentils simmered over 24 hours with tomato, garlic, and cream." },
          { name: "Chicken Ruby", price: 18.90, tag: "Popular", desc: "Tender tandoor-charred chicken in silky spiced makhani tomato gravy." },
          { name: "Dishoom Chicken Berry Britannia", price: 15.50, desc: "Fragrant steamed saffron biryani layered with chicken, cranberries, and mint." },
          { name: "Lamb Chops (Spicy)", price: 19.50, tag: "Spicy", desc: "Marinated overnight in lime, ginger, garlic, and Kashmiri chili, charred over charcoal." }
        ]
      },
      {
        name: "Chai & Coolers",
        items: [
          { name: "House Masala Chai", price: 3.90, tag: "Popular", desc: "Comforting spiced Indian tea brewed with Assam leaf, ginger, and cardamom." },
          { name: "Mango Lassi", price: 5.50, desc: "Chilled blended yoghurt and Alphonso mango." }
        ]
      }
    ]
  },
  res_14: {
    id: "res_14",
    name: "Balthazar",
    currency: "USD",
    menuUrl: "https://balthazarny.com/menus/",
    categories: [
      {
        name: "Hors d'Oeuvres & Raw Bar",
        items: [
          { name: "Onion Soup Gratinée", price: 24, tag: "Popular", desc: "Classic caramelized onion beef broth topped with melted Gruyère crouton." },
          { name: "Escargots", price: 28, desc: "Burgundy snails baked in garlic herb butter." },
          { name: "Le Grand Seafood Plateau", price: 149, tag: "Chef's Pick", desc: "Chilled Maine lobster, East & West Coast oysters, clams, shrimp, and crab." }
        ]
      },
      {
        name: "Les Plats Principaux",
        items: [
          { name: "Steak Frites", price: 53, tag: "Popular", desc: "Seared prime hangar steak with maître d'hôtel butter and crisp pommes frites." },
          { name: "NY Strip Steak au Poivre", price: 69, desc: "Peppercorn-crusted NY strip finished with cognac cream reduction." },
          { name: "Duck Shepherd's Pie / Confit", price: 46, desc: "Traditional slow-cooked French bistro duck with seasonal garnish." },
          { name: "Moules Frites", price: 38, desc: "PEI mussels steamed in white wine, shallots, garlic, and herbs with fries." }
        ]
      },
      {
        name: "Bakery & Desserts",
        items: [
          { name: "Balthazar Pastry Basket", price: 19, desc: "Warm croissants, pain au chocolat, and brioche from Balthazar Bakery." },
          { name: "Crème Brûlée", price: 17, desc: "Classic Tahitian vanilla custard with caramelized sugar crust." }
        ]
      }
    ]
  },
  res_16: {
    id: "res_16",
    name: "Café Reze",
    currency: "UGX",
    menuUrl: "https://cafereze.com/menu/",
    liveParser: "cafereze",
    categories: []
  },
  res_17: {
    id: "res_17",
    name: "Antonio's Restaurant & Takeaway",
    currency: "UGX",
    menuUrl: "https://antonios247.com/",
    liveParser: "antonios",
    categories: []
  },
  res_27: {
    id: "res_27",
    name: "Le Gourmet Delicatessen",
    currency: "UGX",
    menuUrl: "https://legourmetkampala.com/",
    liveUrl: "https://legourmetkampala.com/products.json?limit=60",
    liveParser: "shopify_json",
    categories: []
  }
};

export function listRestaurantMenusMeta() {
  return Object.values(RESTAURANT_MENUS).map((m) => ({
    id: m.id,
    name: m.name,
    currency: m.currency,
    menuUrl: m.menuUrl,
    categoryCount: m.categories.length,
    itemCount: m.categories.reduce((sum, c) => sum + c.items.length, 0),
  }));
}

export async function getRestaurantMenu(env, id, { refresh = false } = {}) {
  const key = String(id || "").trim();
  const base = RESTAURANT_MENUS[key];
  if (!base) return null;

  const now = Date.now();
  if (!refresh) {
    const mem = memCache.get(key);
    if (mem && mem.v === MENU_CACHE_VERSION && now - mem.fetchedAt < MENU_CACHE_TTL_MS) {
      return mem;
    }
    await ensureMenuCacheTable(env);
    if (env && env.DB) {
      try {
        const row = await env.DB.prepare(
          "SELECT payload, fetched_at FROM restaurant_menus_cache WHERE restaurant_id=?"
        ).bind(key).first();
        if (row && row.payload && now - Number(row.fetched_at || 0) < MENU_CACHE_TTL_MS) {
          const parsed = JSON.parse(row.payload);
          if (parsed && parsed.v === MENU_CACHE_VERSION && Array.isArray(parsed.categories) && parsed.categories.length > 0) {
            memCache.set(key, parsed);
            return parsed;
          }
        }
      } catch {
        // fallback cleanly
      }
    }
  }

  let categories = base.categories;
  let liveSynced = false;
  let sourceLabel = "Verified Official Menu";

  const targetUrl = base.liveUrl || base.menuUrl;
  if (base.liveParser && targetUrl) {
    const html = await fetchHtml(targetUrl, 7500);
    if (html) {
      let liveCats = null;
      if (base.liveParser === "roots_jsonld") liveCats = parseRootsJsonLd(html);
      else if (base.liveParser === "wpcafe") liveCats = parseWpCafeMenu(html);
      else if (base.liveParser === "piato") liveCats = parsePiatoMenu(html);
      else if (base.liveParser === "cafereze") liveCats = parseCafeRezeMenu(html);
      else if (base.liveParser === "antonios") liveCats = parseAntoniosMenu(html);
      else if (base.liveParser === "shopify_json") liveCats = parseShopifyProductsMenu(html);

      if (liveCats && liveCats.length >= 2) {
        categories = liveCats;
        liveSynced = true;
        sourceLabel = "Live Official Menu";
      }
    }
  }

  if (!Array.isArray(categories) || categories.length === 0) {
    return null;
  }

  const totalItems = categories.reduce((sum, c) => sum + c.items.length, 0);
  if (totalItems === 0) {
    return null;
  }

  const result = {
    v: MENU_CACHE_VERSION,
    id: base.id,
    name: base.name,
    currency: base.currency,
    menuUrl: base.menuUrl,
    liveSynced,
    sourceLabel,
    fetchedAt: Date.now(),
    totalItems,
    categories,
  };

  memCache.set(key, result);
  await ensureMenuCacheTable(env);
  if (env && env.DB) {
    try {
      await env.DB.prepare(
        "INSERT INTO restaurant_menus_cache (restaurant_id, payload, fetched_at) VALUES (?, ?, ?) " +
          "ON CONFLICT(restaurant_id) DO UPDATE SET payload=excluded.payload, fetched_at=excluded.fetched_at"
      ).bind(key, JSON.stringify(result), result.fetchedAt).run();
    } catch {
      // ignore cache write issues
    }
  }

  return result;
}
