// Seed catalog of real public TikTok and Instagram business posts for the
// Discover feed. Every URL below was found through web search and CONFIRMED
// against the platform's official oEmbed endpoint (see discoverOEmbed.js):
// each TikTok row returned the official embed player for that exact post and
// each Instagram row returned the official embed markup (checked Dec 2026).
//
// Attribution: `name` is the publisher identity the post URL itself carries
// (the @handle for TikTok). Where the platform's oEmbed response returns an
// author name, the live value wins over the seed hint. `loc` is the market a
// post surfaced in during curation (best effort — refine freely); it is a
// display hint, not a verified address.
//
// To add content: append one line with any public post URL, then let the
// sync validate it (invalid/private posts never reach the feed). To remove:
// delete the line. The availability monitor automatically retires posts
// whose original is deleted, private, or has embeds disabled.

export const DISCOVER_OEMBED_SEEDS = [
  // --- TikTok — verified via https://www.tiktok.com/oembed (Dec 2026) ---
  { platform: "tiktok", url: "https://www.tiktok.com/@ypa.mbuzi.choma.r/video/7709415808463686933", name: "@ypa.mbuzi.choma.r", category: "Restaurants", loc: "Uganda" },
  { platform: "tiktok", url: "https://www.tiktok.com/@eatingwithtod/video/7411495286155021600", name: "@eatingwithtod", category: "Restaurants", loc: "Uganda" },
  { platform: "tiktok", url: "https://www.tiktok.com/@foodyfella_/video/7610031372618583318", name: "@foodyfella_", category: "Restaurants", loc: "Uganda" },
  { platform: "tiktok", url: "https://www.tiktok.com/@the.weavers.boutique/video/7719445512214105364", name: "@the.weavers.boutique", category: "Boutiques", loc: "Uganda" },
  { platform: "tiktok", url: "https://www.tiktok.com/@milanatours/video/7622012998588091656", name: "@milanatours", category: "Resorts", loc: "Uganda" },
  { platform: "tiktok", url: "https://www.tiktok.com/@kellydelson/video/7715251639052963103", name: "@kellydelson", category: "Boutiques", loc: "United States" },
  { platform: "tiktok", url: "https://www.tiktok.com/@ladybirdboutique8/video/7720230558579690804", name: "@ladybirdboutique8", category: "Boutiques", loc: "United States" },
  { platform: "tiktok", url: "https://www.tiktok.com/@ladybirdboutique_/video/7719526032969075975", name: "@ladybirdboutique_", category: "Boutiques", loc: "United States" },
  { platform: "tiktok", url: "https://www.tiktok.com/@livingtheglobe/video/7713715165128183053", name: "@livingtheglobe", category: "Resorts", loc: "International" },
  { platform: "tiktok", url: "https://www.tiktok.com/@travel_discovery1/video/7716161589774175494", name: "@travel_discovery1", category: "Resorts", loc: "International" },
  { platform: "tiktok", url: "https://www.tiktok.com/@travel_discovery1/video/7718018855745916212", name: "@travel_discovery1", category: "Resorts", loc: "International" },
  { platform: "tiktok", url: "https://www.tiktok.com/@umutdxb/video/7617051026083826964", name: "@umutdxb", category: "Resorts", loc: "Dubai, UAE" },
  { platform: "tiktok", url: "https://www.tiktok.com/@nck.ryn/video/7610427029606927630", name: "@nck.ryn", category: "Shops", loc: "Europe" },
  { platform: "tiktok", url: "https://www.tiktok.com/@nck.ryn/video/7714087014928289038", name: "@nck.ryn", category: "Shops", loc: "Europe" },
  // --- Instagram — verified via the official Instagram oEmbed endpoint ---
  { platform: "instagram", url: "https://www.instagram.com/reel/DCzR5xxvNcP/", name: "", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DelrYPFhcTB/", name: "Olives Kampala", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "instagram", url: "https://www.instagram.com/reel/Dg-SPa_tR2A/", name: "Airelles", category: "Resorts", loc: "Europe" },
];

