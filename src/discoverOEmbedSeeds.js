// Seed catalog of real public TikTok and Instagram business posts for the
// Discover feed. Every URL was verified against the platform's official
// oEmbed endpoint (see discoverOEmbed.js) in Dec 2026. TikTok's oEmbed
// returns no thumbnail/author/title, so these posts render as branded
// in-app video covers that open the official player (playback stays
// inside Procinity). Instagram embeds render through the official
// embed.js. To add: append a line with any public post URL (the sync
// validates it). To remove: delete the line.

export const DISCOVER_OEMBED_SEEDS = [
  { platform: "tiktok", url: "https://www.tiktok.com/@ypa.mbuzi.choma.r/video/7709415808463686933", name: "@ypa.mbuzi.choma.r", category: "Restaurants", loc: "Uganda" },
  { platform: "tiktok", url: "https://www.tiktok.com/@eatingwithtod/video/7411495286155021600", name: "@eatingwithtod", category: "Restaurants", loc: "Uganda" },
  { platform: "tiktok", url: "https://www.tiktok.com/@foodyfella_/video/7610031372618583318", name: "@foodyfella_", category: "Restaurants", loc: "Uganda" },
  { platform: "tiktok", url: "https://www.tiktok.com/@the.weavers.boutique/video/7719445512214105364", name: "@the.weavers.boutique", category: "Boutiques", loc: "Uganda" },
  { platform: "tiktok", url: "https://www.tiktok.com/@milanatours/video/7622012998588091656", name: "@milanatours", category: "Resorts", loc: "Uganda" },
  { platform: "tiktok", url: "https://www.tiktok.com/@ladybaby_ug/video/7594771488264260875", name: "@ladybaby_ug", category: "Boutiques", loc: "Uganda" },
  { platform: "tiktok", url: "https://www.tiktok.com/@ladybaby_ug/video/7637549010932305173", name: "@ladybaby_ug", category: "Boutiques", loc: "Uganda" },
  { platform: "tiktok", url: "https://www.tiktok.com/@kellydelson/video/7715251639052963103", name: "@kellydelson", category: "Boutiques", loc: "United States" },
  { platform: "tiktok", url: "https://www.tiktok.com/@ladybirdboutique8/video/7720230558579690804", name: "@ladybirdboutique8", category: "Boutiques", loc: "United States" },
  { platform: "tiktok", url: "https://www.tiktok.com/@ladybirdboutique_/video/7719526032969075975", name: "@ladybirdboutique_", category: "Boutiques", loc: "United States" },
  { platform: "tiktok", url: "https://www.tiktok.com/@ladybirdboutique1/video/7720676126850403602", name: "@ladybirdboutique1", category: "Boutiques", loc: "United States" },
  { platform: "tiktok", url: "https://www.tiktok.com/@ladybirdboutique5/video/7721736231150767367", name: "@ladybirdboutique5", category: "Boutiques", loc: "United States" },
  { platform: "tiktok", url: "https://www.tiktok.com/@livingtheglobe/video/7713715165128183053", name: "@livingtheglobe", category: "Resorts", loc: "International" },
  { platform: "tiktok", url: "https://www.tiktok.com/@travel_discovery1/video/7716161589774175494", name: "@travel_discovery1", category: "Resorts", loc: "International" },
  { platform: "tiktok", url: "https://www.tiktok.com/@travel_discovery1/video/7718018855745916212", name: "@travel_discovery1", category: "Resorts", loc: "International" },
  { platform: "tiktok", url: "https://www.tiktok.com/@umutdxb/video/7617051026083826964", name: "@umutdxb", category: "Resorts", loc: "Dubai, UAE" },
  { platform: "tiktok", url: "https://www.tiktok.com/@nck.ryn/video/7610427029606927630", name: "@nck.ryn", category: "Shops", loc: "Europe" },
  { platform: "tiktok", url: "https://www.tiktok.com/@nck.ryn/video/7714087014928289038", name: "@nck.ryn", category: "Shops", loc: "Europe" },
  { platform: "tiktok", url: "https://www.tiktok.com/@europefashion7/video/7720726338302119201", name: "@europefashion7", category: "Boutiques", loc: "Europe" },
  { platform: "tiktok", url: "https://www.tiktok.com/@martamie/video/7256127263165467946", name: "@martamie", category: "Shops", loc: "Europe" },
  { platform: "tiktok", url: "https://www.tiktok.com/@nilsdecks/video/7420829919371857185", name: "@nilsdecks", category: "Shops", loc: "Europe" },
  { platform: "tiktok", url: "https://www.tiktok.com/@cakesbyale/video/7486255697898917162", name: "@cakesbyale", category: "Bakeries", loc: "United States" },
  { platform: "tiktok", url: "https://www.tiktok.com/@savsgotcake/video/7283249023967038766", name: "@savsgotcake", category: "Bakeries", loc: "United States" },
  { platform: "tiktok", url: "https://www.tiktok.com/@t0nit0ne/video/7224611064279862554", name: "@t0nit0ne", category: "Shops", loc: "United States" },
  { platform: "tiktok", url: "https://www.tiktok.com/@uuser7514979123282/video/7720293278280633630", name: "@uuser7514979123282", category: "Shops", loc: "International" },
  { platform: "tiktok", url: "https://www.tiktok.com/@uuser7514979123282/video/7721054223051263263", name: "@uuser7514979123282", category: "Shops", loc: "International" },
  { platform: "tiktok", url: "https://www.tiktok.com/@uuser7514979123282/video/7721241149511355662", name: "@uuser7514979123282", category: "Shops", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DCzR5xxvNcP/", name: "", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DelrYPFhcTB/", name: "Olives Kampala", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "instagram", url: "https://www.instagram.com/reel/Dg-SPa_tR2A/", name: "Airelles", category: "Resorts", loc: "Europe" },
  { platform: "instagram", url: "https://www.instagram.com/reel/C39uAA5oAZ2/", name: "", category: "Restaurants", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/Dd0JeL_jgXc/", name: "", category: "Restaurants", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/Dd16ybEBymr/", name: "", category: "Restaurants", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DfvaZS_qA-3/", name: "", category: "Resorts", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DfzIjCkg5jq/", name: "", category: "Resorts", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/Dg-ucF0htJh/", name: "", category: "Resorts", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/Dg5is81R8GB/", name: "", category: "Resorts", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DgOxa6TxYe6/", name: "", category: "Boutiques", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DgYI7fjNNlv/", name: "", category: "Boutiques", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DgiTLaOBWb5/", name: "", category: "Boutiques", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DhCJ53gKMZs/", name: "", category: "Bakeries", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DhDRHUkxzaM/", name: "", category: "Bakeries", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DhFFxOkhL9e/", name: "", category: "Fitness", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DhGZ70axZ8Q/", name: "", category: "Fitness", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DhG_VqBh5tQ/", name: "", category: "Fitness", loc: "International" },
  { platform: "instagram", url: "https://www.instagram.com/reel/DOuRj7fgNNa/", name: "", category: "Shops", loc: "International" },
];
