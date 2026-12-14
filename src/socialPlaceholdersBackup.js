// Persistent server-side baseline snapshot of the original Procinity Social feed placeholders.
// Preserved separately from external Social content so original posts, comments, communities,
// profiles, and business updates survive reloads, rebuilds, and deployments and can be restored anytime.

export const SOCIAL_PLACEHOLDER_BACKUP_KEY = "social_original_v1";

export const SOCIAL_PLACEHOLDERS_BACKUP = {
  version: "social_original_v1",
  sourceFile: "public/index.html",
  locations: {
    POSTS: "public/index.html:9584-9599",
    POST_COMMENTS: "public/index.html:9600-9699",
    FYT: "public/index.html:9756",
    COMM: "public/index.html:9775-9787",
    CPOSTS: "public/index.html:9788-9798",
    AVS: "public/index.html:8284",
    PEOPLE: "public/index.html:8286-8293",
    IMGS: "public/index.html:7088",
    BIZ: "public/index.html:7105-7114",
  },
  AVS: [
    "/assets/aistudio/file_00000000007082118ea42c5f33942052_d7feb587.png",
    "/assets/aistudio/1795955973441_e43cee66.jpg",
    "/assets/aistudio/1795957581794_96adfc56.jpg",
    "/assets/aistudio/1795954689380_4b8ed054.jpg",
    "/assets/aistudio/IMG_20261129_143736_53e0168c.png",
    "/assets/aistudio/1795955620669_46ebd304.jpg",
    "/assets/aistudio/IMG_20261129_143716_a23e6a37.png",
  ],
  PEOPLE: [
    { n: "Brian Walker", f: "Lawyers", role: "Lawyer", loc: "Kampala, Uganda", open: true },
    { n: "Ethan Brooks", f: "Photographers", role: "Photographer", loc: "Brooklyn, New York, USA", open: true },
    { n: "Tom Anderson", f: "Secretaries", role: "Secretary", loc: "Manhattan, New York, USA", open: false },
    { n: "Jake Miller", f: "Accountants", role: "Accountant", loc: "Accra, Ghana", open: true },
    { n: "Ryan Carter", f: "Brand Managers", role: "Brand Manager", loc: "Kampala, Uganda", open: false },
    { n: "Marcus Johnson", f: "Designers", role: "Interior Designer", loc: "Nairobi, Kenya", open: true },
    { n: "Kyle Thompson", f: "Marketing", role: "Social Media Manager", loc: "Nairobi, Kenya", open: true },
  ],
  BIZ: [
    { n: "Golden Grain Bakery", c: "Bakeries", e: "🥐", r: 4.7, d: "0.20 km", loc: "Kyotera", p: "UGX 25,000", t: "Sourdough out of the oven at 7am." },
    { n: "Thread & Style Boutique", c: "Boutiques", e: "👗", r: 4.3, d: "0.64 km", loc: "Bwaise", p: "UGX 175,000", t: "Autumn collection just landed." },
    { n: "Prime Jewelry and Accessories", c: "Shops", e: "💎", r: 4.8, d: "0.26 km", loc: "Bulenga", p: "UGX 55,000", t: "New chains, rings and watches in store." },
    { n: "Mike's Bistro & Takeaway", c: "Restaurants", e: "🍗", r: 4.7, d: "0.58 km", loc: "Muyenga", p: "UGX 35,000", t: "Hot lunch served daily. Takeaway orders welcome." },
    { n: "Cocktail corner", c: "Shops", e: "🍹", r: 4.5, d: "0.52 km", loc: "Kampala", p: "UGX 15,000", t: "Ready-to-drink mojito and cosmopolitan bottles." },
    { n: "Mariam Sharia Centre", c: "Boutiques", e: "👗", r: 4.8, d: "0.34 km", loc: "Kampala", p: "UGX 140,000", t: "Elegant embroidered modest wear in new seasonal shades." },
    { n: "Derik Fashions", c: "Boutiques", e: "🛍️", r: 4.7, d: "0.44 km", loc: "Kampala", p: "UGX 120,000", t: "Fresh boutique arrivals for every occasion. Walk in or order your size." },
    { n: "Westend Apparel & Denim", c: "Boutiques", e: "👖", r: 4.5, d: "0.62 km", loc: "Ntinda", p: "UGX 85,000", t: "Quality denim, everyday casuals and outerwear restocked weekly." },
    { n: "Hilltop Home Pot", c: "Restaurants", e: "🍲", r: 4.8, d: "0.30 km", loc: "Nakasero", p: "UGX 22,000", t: "Freshly prepared local dishes, chapatis and hearty home-style meals." },
  ],
  IMGS: {
    "0": "/assets/aistudio/34d7c5825a37a5218047ea17f66a33c5_42688993.jpg",
    "1": "/assets/aistudio/4ea899137a532af307e54901c5cf9652_a8c5eec9.jpg",
    "2": "images/6052365d17.jpg",
    "3": "/assets/aistudio/72cd6587346ed9f1b964cb8ee9cd9b58_e7a8d92a.jpg",
    "4": "/assets/aistudio/0295d5ed7f9ad2ae02a443988118e03f_660a0b4a.jpg",
    "5": "/assets/aistudio/589e5a74b1563ed27e73561fcab8fe53_ac254ae1.jpg",
    "6": "/assets/aistudio/fdeacf179c8ad90715e120c26ca357c3_0f4200ae.jpg",
    "7": "/assets/aistudio/204865b6556fe9de0ee55de4002cf14f_eea04c2e.jpg",
    "8": "/assets/aistudio/863a63f47e3370186efe02e9f559c445_599ec649.jpg",
  },
  POSTS: [
    { p: 3, ago: "2h", l: 128, c: 2, t: "Closing Q4 books for three local shops this week. Keep your supplier receipts sorted weekly—it saves hours and keeps your tax filings clean." },
    { p: 4, ago: "5h", l: 96, c: 0, t: "Wrapped up a full brand positioning workshop for a local retail chain this morning. Clear messaging starts with knowing exactly who you serve." },
    { p: 5, ago: "8h", l: 211, c: 3, t: "Just wrapped up a full café interior refresh in Brooklyn. Warm lighting and natural wood textures completely change how long guests stay." },
    { p: 1, ago: "1d", l: 174, c: 1, t: "Shot a full product catalogue for a neighbourhood bakery this morning. Natural window light beats studio strobes for fresh pastries every time." },
    { p: 2, ago: "1d", l: 63, c: 0, t: "Reminder for office teams: keep client schedules and meeting minutes shared in one calendar so nothing slips through the cracks." },
    { p: 6, ago: "2d", l: 240, c: 4, t: "Short videos beat static posts for local businesses almost every time. Post consistently and show the people behind the counter." },
    { p: 0, ago: "3d", l: 152, c: 0, t: "Reviewing commercial lease agreements for two new local cafés this week. Always check your renewal clauses before signing." },
    { p: 1, ago: "4d", l: 119, c: 2, t: "Three tips for product photos that sell: clean your lens, shoot at eye level, and keep your background uncluttered so the item stands out." },
    { p: 4, ago: "4d", l: 88, c: 0, t: "Quick brand tip for growing shops: keep your tone, colours, and packaging consistent everywhere customers see you." },
    { p: 6, ago: "5d", l: 132, c: 1, t: "Three things I look for when hiring for a food brand: curiosity, reliability and a good eye for detail. Skills can be taught." },
    { p: 3, ago: "5d", l: 167, c: 2, t: "Cash flow tip of the week: separate your business and personal accounts from day one so you always know your real margins." },
    { p: 5, ago: "6d", l: 74, c: 0, t: "Hosting a free space-planning clinic for small boutique owners next month. Bring your floor plan and your questions." },
    { p: 0, ago: "6d", l: 109, c: 1, t: "Quick tip for new business owners: register your business name and keep your partner agreements in writing from day one." },
    { p: 2, ago: "1w", l: 57, c: 0, t: "Organisation tip: batch your inbox replies twice a day and file signed invoices right away so end-of-month admin takes minutes." },
    { p: 1, ago: "1w", l: 143, c: 2, t: "Editing tip: keep skin tones natural and avoid heavy filters. True-to-life photos build trust faster with local buyers." },
  ],
  FYT: [
    ["Mama Rosa", "2h", 84, 1, "Lunch special is back: two plates for the price of one, all week. Bring a friend and come hungry."],
    ["Volt Electronics", "3h", 108, 2, "Fresh shipment of original MacBooks, AirPods and smartwatches in stock. Walk in or order delivery!"],
    ["Volt Electronics", "1d", 87, 0, "20W fast charging adapters, cables and audio accessories back in stock. Free delivery over UGX 100,000."],
    ["Threadline", "5h", 61, 1, "Autumn collection restock lands on Friday. Follow us to get first pick of the new arrivals."],
    ["Lumen", "9h", 73, 0, "Thank you to everyone who came by this weekend. New chains and rings drop next Monday."],
    ["Cocktail", "1d", 96, 2, "Ready-to-drink bottles now come in gift packs of three. Perfect for weekend get-togethers."],
    ["Michael's", "2d", 110, 0, "Hot lunch served daily from noon. Takeaway orders are welcome, just call ahead."],
    ["Threadline", "4d", 67, 1, "Big thank you to our customers for the kind reviews this month. You make our work worth it."],
  ],
  POST_COMMENTS: {
    "0": [
      { name: "Sarah M.", role: "Boutique Owner", text: "Sorting receipts weekly saved us so much stress at year end.", ago: "1h" },
      { name: "Brian Walker", role: "Lawyer", text: "Clean books make contract renewals and audits way smoother too.", ago: "45m" },
    ],
    "2": [
      { name: "Ethan Brooks", role: "Photographer", text: "Warm wood + window light is unbeatable. Would love to shoot the space.", ago: "5h" },
      { name: "Grace N.", role: "Café Owner", text: "The seating layout makes such a big difference for afternoon regulars.", ago: "3h" },
      { name: "Daniel T.", role: "Architect", text: "Clean palette. What pendant lights did you go with?", ago: "2h" },
    ],
    "3": [
      { name: "Golden Grain Bakery", role: "Bakery", text: "Thank you Ethan! The pastry photos came out super crisp.", ago: "18h" },
    ],
    "5": [
      { name: "Amina R.", role: "Shop Owner", text: "Started filming quick packing clips last month and orders picked right up.", ago: "1d" },
      { name: "David K.", role: "Restaurant Manager", text: "Behind-the-scenes kitchen prep always gets the most saves for us.", ago: "1d" },
      { name: "Thread & Style", role: "Boutique", text: "How short do you usually keep yours? Under 15 seconds?", ago: "20h" },
      { name: "Kyle Thompson", role: "Social Media Manager", text: "Usually 12 to 20 seconds with a clear hook right at the start.", ago: "18h" },
    ],
    "7": [
      { name: "Lumen Accessories", role: "Shop", text: "Wiping the lens before every shoot is the simplest fix people skip.", ago: "3d" },
      { name: "Nadia K.", role: "Maker", text: "Shooting near a bright window changed my whole storefront look.", ago: "2d" },
    ],
    "9": [
      { name: "Rosa's Home Kitchen", role: "Restaurant", text: "Couldn't agree more. Reliability during lunch rush matters most.", ago: "4d" },
    ],
    "10": [
      { name: "Samuel O.", role: "Retailer", text: "Best decision I made in year one. Made pricing way clearer.", ago: "4d" },
      { name: "Fatima B.", role: "Caterer", text: "Weekly bank checks get ten times easier once accounts are split.", ago: "3d" },
    ],
    "12": [
      { name: "Kevin M.", role: "Founder", text: "Putting partner agreements in writing early saved our whole team later.", ago: "5d" },
    ],
    "14": [
      { name: "Tasha W.", role: "Stylist", text: "Heavy filters always throw off fabric colours too.", ago: "6d" },
      { name: "Ben S.", role: "Event Planner", text: "Natural edits age so much better in client galleries.", ago: "5d" },
    ],
    "201": [
      { name: "Claire T.", role: "Local Customer", text: "The fresh greens basket was super crisp this week.", ago: "3h" },
    ],
    "202": [
      { name: "Hassan M.", role: "Chef", text: "Pick up two ribeyes every Friday—never misses.", ago: "2h" },
      { name: "Denis R.", role: "Customer", text: "Do you hold cuts if I call ahead in the morning?", ago: "55m" },
    ],
    "203": [
      { name: "Miriam L.", role: "Local Customer", text: "Grabbed a loaf at 7:15 this morning, still warm!", ago: "40m" },
      { name: "Paul K.", role: "Regular", text: "Best crust in town. Saving two for Saturday.", ago: "1h" },
    ],
    "206": [
      { name: "Zainab A.", role: "Shopper", text: "Saw the gold chain display yesterday, super clean pieces.", ago: "4h" },
    ],
    "209": [
      { name: "Joan N.", role: "Local Customer", text: "The mojito mix was great for our dinner party.", ago: "2h" },
    ],
    "215": [
      { name: "Tariq H.", role: "Foodie", text: "Those stacked burgers never disappoint.", ago: "4h" },
    ],
    "300": [
      { name: "Rita K.", role: "Regular", text: "Coming by with a friend for lunch today!", ago: "1h" },
    ],
    "301": [
      { name: "Moses A.", role: "Designer", text: "Do you have the 14-inch models in stock right now?", ago: "2h" },
      { name: "Volt Tech", role: "Shop", text: "Yes, available in store and for same-day delivery.", ago: "1h" },
    ],
    "303": [
      { name: "Brenda N.", role: "Stylist", text: "Can't wait to see the new pieces on Friday.", ago: "3h" },
    ],
    "305": [
      { name: "Joan N.", role: "Local Customer", text: "Picked up the three-pack for dinner tonight!", ago: "5h" },
      { name: "Alex P.", role: "Event Host", text: "Super convenient for weekend hosting.", ago: "2h" },
    ],
    "307": [
      { name: "Harriet M.", role: "Customer", text: "Always great service when we visit.", ago: "2d" },
    ],
    "400": [
      { name: "Chef Kato", role: "Kitchen Lead", text: "Check Ggaba landing site before 7am—two wholesalers deliver straight to Nakasero.", ago: "40m" },
      { name: "Irene M.", role: "Catering", text: "Sent you our supplier contact in messages.", ago: "20m" },
    ],
    "401": [
      { name: "Moses T.", role: "Boutique Owner", text: "Would love to see the template! Status updates convert really well.", ago: "1h" },
      { name: "Linda P.", role: "Bakery Owner", text: "Posting prices clearly on each slide made a huge difference for us.", ago: "50m" },
      { name: "Grace K.", role: "Salon Owner", text: "Same here—two slides max with a quick order button works best.", ago: "25m" },
    ],
    "403": [
      { name: "Peter S.", role: "Shopkeeper", text: "Thanks for the heads up, heading there early tomorrow.", ago: "3h" },
    ],
    "405": [
      { name: "Marcus Johnson", role: "Interior Designer", text: "Warm earth tones would fit a roaster nicely—keep the icon simple for cup stamps.", ago: "8h" },
      { name: "Tina V.", role: "Brand Designer", text: "Make sure it still reads clearly at 24px on packaging stickers.", ago: "6h" },
      { name: "Lydia O.", role: "Illustrator", text: "Strong silhouette over thin lines every time for kraft bags.", ago: "4h" },
      { name: "Sam D.", role: "Roaster", text: "Excited to see the final concepts!", ago: "2h" },
    ],
    "407": [
      { name: "Joseph B.", role: "Line Cook", text: "Just sent my experience details—available immediately.", ago: "15h" },
    ],
    "409": [
      { name: "Isaac W.", role: "Butcher", text: "Wholesale went up slightly since Monday depending on the cut.", ago: "1d" },
      { name: "Ronald K.", role: "Supplier", text: "Holding steady for regular weekly orders so far.", ago: "18h" },
    ],
  },
  COMM: [
    { e: "🍳", n: "Kampala Chefs Network", m: "1.2k", d: "Recipes, sourcing tips and kitchen jobs" },
    { e: "🥩", n: "Local Butchers Guild", m: "640", d: "Suppliers, pricing and safe handling" },
    { e: "📣", n: "Small Business Marketing", m: "2.8k", d: "Grow your customers with simple ideas" },
    { e: "🥐", n: "Bakers & Pastry Circle", m: "910", d: "Share bakes, techniques and equipment tips" },
    { e: "🔧", n: "Electricians & Repairs", m: "530", d: "Safety standards, tools and call-out work" },
    { e: "🎨", n: "Designers Collective", m: "1.5k", d: "Branding, logos and freelance projects" },
    { e: "🏪", n: "Shop Owners Uganda", m: "3.4k", d: "Stock, deals and running a local shop" },
    { e: "🌽", n: "Farmers & Produce Growers", m: "1.9k", d: "Seasonal crops, prices and getting to market" },
    { e: "🧵", n: "Tailors & Fashion Makers", m: "1.1k", d: "Fabrics, patterns and custom orders" },
    { e: "💻", n: "Web & App Developers", m: "2.2k", d: "Build sites and tools for local businesses" },
    { e: "💇", n: "Salon & Beauty Pros", m: "870", d: "Styling tips, products and booking ideas" },
    { e: "🏍️", n: "Delivery & Boda Riders", m: "3.1k", d: "Routes, safety and last-mile delivery work" },
  ],
  CPOSTS: [
    { c: 0, ago: "1h", l: 48, m: 2, t: "Anyone sourcing fresh tilapia in Kampala? Looking for a reliable supplier for weekday deliveries." },
    { c: 2, ago: "2h", l: 92, m: 3, t: "Tried a simple WhatsApp status promo this weekend and sales went up. Happy to share the template." },
    { c: 1, ago: "4h", l: 37, m: 0, t: "Reminder: keep cutting boards colour coded. Raw meat and cooked food should never share a surface." },
    { c: 6, ago: "6h", l: 61, m: 1, t: "Bulk sugar and rice deals at the wholesale depot this week. Compare prices before you restock." },
    { c: 3, ago: "9h", l: 55, m: 0, t: "Overnight proofing in the fridge gave us a much better crumb. Worth the wait." },
    { c: 5, ago: "12h", l: 78, m: 4, t: "Looking for feedback on a new logo for a local coffee roaster. Drop your thoughts below." },
    { c: 4, ago: "1d", l: 44, m: 0, t: "Always test before you touch, even when the breaker is off. Stay safe out there." },
    { c: 0, ago: "1d", l: 63, m: 1, t: "Hiring a line cook for a busy lunch kitchen in Nakasero. Message me if you are interested." },
    { c: 2, ago: "2d", l: 101, m: 0, t: "Pick one thing your shop is known for and say it everywhere. Clear beats clever." },
    { c: 1, ago: "2d", l: 29, m: 2, t: "Beef prices are up this week. What are you all paying per kilo at the wholesale market?" },
  ],
};

export const SOCIAL_PLACEHOLDER_COUNTS = {
  posts: SOCIAL_PLACEHOLDERS_BACKUP.POSTS.length,
  businessUpdates: SOCIAL_PLACEHOLDERS_BACKUP.FYT.length,
  communities: SOCIAL_PLACEHOLDERS_BACKUP.COMM.length,
  communityPosts: SOCIAL_PLACEHOLDERS_BACKUP.CPOSTS.length,
  peopleProfiles: SOCIAL_PLACEHOLDERS_BACKUP.PEOPLE.length,
  businesses: SOCIAL_PLACEHOLDERS_BACKUP.BIZ.length,
  commentThreads: Object.keys(SOCIAL_PLACEHOLDERS_BACKUP.POST_COMMENTS).length,
};
