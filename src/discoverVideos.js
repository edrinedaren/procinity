// Approved external Discover video pool, rotation, recent-history tracking, and health verification.
// Source: Wikimedia Commons MediaWiki API (CC0, Public domain, CC BY, CC BY-SA with creator attribution).
// All catalog entries are verified commercial businesses/venues at >=720p HD resolution.

export const DEFAULT_RECENT_WINDOW = 28;
export const RECENT_HISTORY_TTL_MS = 6 * 60 * 60 * 1000;
export const DISCOVER_VIDEO_MIN_NON_VIDEO_ITEMS = 7;
export const DISCOVER_VIDEO_TARGET_RATIO = 0.125;
export const DISCOVER_VIDEO_MAX_RATIO = 0.15;
export const MIN_DISCOVER_VIDEO_SHORT_EDGE = 720;

export const DISCOVER_CATEGORY_PRIORITY = Object.freeze({
  Boutiques: 1,
  Restaurants: 2,
  Bakeries: 2,
  Shops: 3,
  Resorts: 4,
  Supermarkets: 5,
  Butchers: 5,
  Services: 5,
});

const CATEGORY_ROUND_WEIGHT = Object.freeze({
  Boutiques: 3,
  Restaurants: 3,
  Shops: 2,
  Resorts: 2,
  Bakeries: 1,
  Supermarkets: 1,
  Butchers: 1,
  Services: 1,
});

export const APPROVED_DISCOVER_VIDEOS = [
  {
    "id": "wm_96853986",
    "sourceProvider": "wikimedia_commons",
    "pageId": 96853986,
    "sourceTitle": "File:DROMe Spring Summer 2017 Backstage.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:DROMe_Spring_Summer_2017_Backstage.webm",
    "caption": "Backstage lookbook and spring-summer leatherwear collection by DROMe in Milan.",
    "category": "Boutiques",
    "location": "Milan, Italy",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/DROMe_Spring_Summer_2017_Backstage.webm/1920px-DROMe_Spring_Summer_2017_Backstage.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b3/DROMe_Spring_Summer_2017_Backstage.webm/DROMe_Spring_Summer_2017_Backstage.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b3/DROMe_Spring_Summer_2017_Backstage.webm/DROMe_Spring_Summer_2017_Backstage.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 30,
    "author": "Public Image Pr",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "DROMe",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.drome.it/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_153054060",
    "sourceProvider": "wikimedia_commons",
    "pageId": 153054060,
    "sourceTitle": "File:Fashion Week presenta- Lorena Saravia.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Fashion_Week_presenta-_Lorena_Saravia.webm",
    "caption": "Contemporary tailored silhouettes and womenswear collection by Lorena Saravia.",
    "category": "Boutiques",
    "location": "Mexico City, Mexico",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/Fashion_Week_presenta-_Lorena_Saravia.webm/1920px-Fashion_Week_presenta-_Lorena_Saravia.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/35/Fashion_Week_presenta-_Lorena_Saravia.webm/Fashion_Week_presenta-_Lorena_Saravia.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/35/Fashion_Week_presenta-_Lorena_Saravia.webm/Fashion_Week_presenta-_Lorena_Saravia.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 247,
    "author": "Mercedes-Benz Fashion Week México",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Lorena Saravia",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.lorenasaravia.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_85105260",
    "sourceProvider": "wikimedia_commons",
    "pageId": 85105260,
    "sourceTitle": "File:Mama Cax at Chromat AW19 Climatic.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Mama_Cax_at_Chromat_AW19_Climatic.webm",
    "caption": "Chromat AW19 Climatic swimwear and architectural resort apparel runway showcase.",
    "category": "Boutiques",
    "location": "New York & Miami",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Mama_Cax_at_Chromat_AW19_Climatic.webm/1920px-Mama_Cax_at_Chromat_AW19_Climatic.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/23/Mama_Cax_at_Chromat_AW19_Climatic.webm/Mama_Cax_at_Chromat_AW19_Climatic.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/23/Mama_Cax_at_Chromat_AW19_Climatic.webm/Mama_Cax_at_Chromat_AW19_Climatic.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 27,
    "author": "CHROMAT",
    "licenseName": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
    "businessName": "Chromat",
    "businessCategory": "Boutiques",
    "businessUrl": "https://chromat.co/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_90401017",
    "sourceProvider": "wikimedia_commons",
    "pageId": 90401017,
    "sourceTitle": "File:Elsa Lee Paris - Parisienne 2017 - Vimeo.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Elsa_Lee_Paris_-_Parisienne_2017_-_Vimeo.webm",
    "caption": "Fine sterling silver necklaces, rings, and boutique jewelry collection by Elsa Lee Paris.",
    "category": "Boutiques",
    "location": "Paris, France",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6c/Elsa_Lee_Paris_-_Parisienne_2017_-_Vimeo.webm/1920px-Elsa_Lee_Paris_-_Parisienne_2017_-_Vimeo.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/6c/Elsa_Lee_Paris_-_Parisienne_2017_-_Vimeo.webm/Elsa_Lee_Paris_-_Parisienne_2017_-_Vimeo.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/6c/Elsa_Lee_Paris_-_Parisienne_2017_-_Vimeo.webm/Elsa_Lee_Paris_-_Parisienne_2017_-_Vimeo.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 68,
    "author": "Charles Lugagne",
    "licenseName": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
    "businessName": "Elsa Lee Paris",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.elsalee.fr/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_85198951",
    "sourceProvider": "wikimedia_commons",
    "pageId": 85198951,
    "sourceTitle": "File:(Fashion film) Sulli SWAROVSKI - with ELLE Whiteday collection (Director's cut).webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:(Fashion_film)_Sulli_SWAROVSKI_-_with_ELLE_Whiteday_collection_(Director%27s_cut).webm",
    "caption": "Swarovski seasonal crystal jewelry and fashion accessories collection lookbook.",
    "category": "Boutiques",
    "location": "Seoul, South Korea",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/36/%28Fashion_film%29_Sulli_SWAROVSKI_-_with_ELLE_Whiteday_collection_%28Director%27s_cut%29.webm/1920px-%28Fashion_film%29_Sulli_SWAROVSKI_-_with_ELLE_Whiteday_collection_%28Director%27s_cut%29.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/36/%28Fashion_film%29_Sulli_SWAROVSKI_-_with_ELLE_Whiteday_collection_%28Director%27s_cut%29.webm/%28Fashion_film%29_Sulli_SWAROVSKI_-_with_ELLE_Whiteday_collection_%28Director%27s_cut%29.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/36/%28Fashion_film%29_Sulli_SWAROVSKI_-_with_ELLE_Whiteday_collection_%28Director%27s_cut%29.webm/%28Fashion_film%29_Sulli_SWAROVSKI_-_with_ELLE_Whiteday_collection_%28Director%27s_cut%29.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 66,
    "author": "88 Gymnastic Heroes",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Swarovski",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.swarovski.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_85200184",
    "sourceProvider": "wikimedia_commons",
    "pageId": 85200184,
    "sourceTitle": "File:Prangsta \"VENGEANCE\" fashion film.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Prangsta_%22VENGEANCE%22_fashion_film.webm",
    "caption": "Bespoke couture garments and handcrafted eveningwear by London house Prangsta.",
    "category": "Boutiques",
    "location": "London, UK",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/Prangsta_%22VENGEANCE%22_fashion_film.webm/1920px-Prangsta_%22VENGEANCE%22_fashion_film.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/22/Prangsta_%22VENGEANCE%22_fashion_film.webm/Prangsta_%22VENGEANCE%22_fashion_film.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/22/Prangsta_%22VENGEANCE%22_fashion_film.webm/Prangsta_%22VENGEANCE%22_fashion_film.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 224,
    "author": "Samuel Sotiega",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Prangsta Costumiers",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.prangsta.co.uk/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_63032314",
    "sourceProvider": "wikimedia_commons",
    "pageId": 63032314,
    "sourceTitle": "File:Nice Kicks X Nike Huarache Low Rider Sneaker release.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Nice_Kicks_X_Nike_Huarache_Low_Rider_Sneaker_release.webm",
    "caption": "Limited-edition sneaker collaboration showcase from footwear boutique Nice Kicks.",
    "category": "Boutiques",
    "location": "Los Angeles, CA",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/Nice_Kicks_X_Nike_Huarache_Low_Rider_Sneaker_release.webm/1920px-Nice_Kicks_X_Nike_Huarache_Low_Rider_Sneaker_release.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/55/Nice_Kicks_X_Nike_Huarache_Low_Rider_Sneaker_release.webm/Nice_Kicks_X_Nike_Huarache_Low_Rider_Sneaker_release.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/55/Nice_Kicks_X_Nike_Huarache_Low_Rider_Sneaker_release.webm/Nice_Kicks_X_Nike_Huarache_Low_Rider_Sneaker_release.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 812,
    "durationSec": 100,
    "author": "mindru",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Nice Kicks",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.nicekicks.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_85198356",
    "sourceProvider": "wikimedia_commons",
    "pageId": 85198356,
    "sourceTitle": "File:FASHION Check-in powered by maxima - Summer Edition 2018.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:FASHION_Check-in_powered_by_maxima_-_Summer_Edition_2018.webm",
    "caption": "Summer fashion pop-up showcase featuring curated boutique dresses and resortwear.",
    "category": "Boutiques",
    "location": "Velden, Austria",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ee/FASHION_Check-in_powered_by_maxima_-_Summer_Edition_2018.webm/1920px-FASHION_Check-in_powered_by_maxima_-_Summer_Edition_2018.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ee/FASHION_Check-in_powered_by_maxima_-_Summer_Edition_2018.webm/FASHION_Check-in_powered_by_maxima_-_Summer_Edition_2018.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ee/FASHION_Check-in_powered_by_maxima_-_Summer_Edition_2018.webm/FASHION_Check-in_powered_by_maxima_-_Summer_Edition_2018.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 126,
    "author": "MoonCut",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Maxima Fashion",
    "businessCategory": "Boutiques",
    "businessUrl": "https://maxima.at/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_50250104",
    "sourceProvider": "wikimedia_commons",
    "pageId": 50250104,
    "sourceTitle": "File:Collections in Motion- Folding Miyake Dress.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Collections_in_Motion-_Folding_Miyake_Dress.webm",
    "caption": "Architectural geometric pleated fashion collection by Issey Miyake.",
    "category": "Boutiques",
    "location": "Tokyo, Japan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Collections_in_Motion-_Folding_Miyake_Dress.webm/1920px-Collections_in_Motion-_Folding_Miyake_Dress.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a4/Collections_in_Motion-_Folding_Miyake_Dress.webm/Collections_in_Motion-_Folding_Miyake_Dress.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a4/Collections_in_Motion-_Folding_Miyake_Dress.webm/Collections_in_Motion-_Folding_Miyake_Dress.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 41,
    "author": "Cooper Hewitt",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Issey Miyake",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.isseymiyake.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_116702771",
    "sourceProvider": "wikimedia_commons",
    "pageId": 116702771,
    "sourceTitle": "File:Video de la Boutique Original, Mazatlán, 10 de agosto de 2018.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Video_de_la_Boutique_Original,_Mazatl%C3%A1n,_10_de_agosto_de_2018.webm",
    "caption": "Contemporary womenswear, dresses, and footwear boutique showcase at Boutique Original.",
    "category": "Boutiques",
    "location": "Mazatlán, Mexico",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e7/Video_de_la_Boutique_Original%2C_Mazatl%C3%A1n%2C_10_de_agosto_de_2018.webm/1920px-Video_de_la_Boutique_Original%2C_Mazatl%C3%A1n%2C_10_de_agosto_de_2018.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/e7/Video_de_la_Boutique_Original%2C_Mazatl%C3%A1n%2C_10_de_agosto_de_2018.webm/Video_de_la_Boutique_Original%2C_Mazatl%C3%A1n%2C_10_de_agosto_de_2018.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/e7/Video_de_la_Boutique_Original%2C_Mazatl%C3%A1n%2C_10_de_agosto_de_2018.webm/Video_de_la_Boutique_Original%2C_Mazatl%C3%A1n%2C_10_de_agosto_de_2018.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 4,
    "author": "DogeGamer2015MZT2",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "businessName": "Boutique Original",
    "businessCategory": "Boutiques",
    "businessUrl": "https://boutiqueoriginal.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_149706933",
    "sourceProvider": "wikimedia_commons",
    "pageId": 149706933,
    "sourceTitle": "File:2024-0606 Sushi Masaki Saito clip.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:2024-0606_Sushi_Masaki_Saito_clip.webm",
    "caption": "Chef Masaki Saito slicing and shaping signature omakase nigiri at the hinoki counter.",
    "category": "Restaurants",
    "location": "Toronto, Canada",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/2024-0606_Sushi_Masaki_Saito_clip.webm/1920px-2024-0606_Sushi_Masaki_Saito_clip.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c9/2024-0606_Sushi_Masaki_Saito_clip.webm/2024-0606_Sushi_Masaki_Saito_clip.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c9/2024-0606_Sushi_Masaki_Saito_clip.webm/2024-0606_Sushi_Masaki_Saito_clip.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 8,
    "author": "Bobak Ha'Eri",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Sushi Masaki Saito",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.masakisaito.ca/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_158518189",
    "sourceProvider": "wikimedia_commons",
    "pageId": 158518189,
    "sourceTitle": "File:2025-0118 Mujo 10 wagyu supplement.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:2025-0118_Mujo_10_wagyu_supplement.webm",
    "caption": "Tableside-seared marbled wagyu beef course from the seasonal menu at Mujō.",
    "category": "Restaurants",
    "location": "Atlanta, GA",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/2025-0118_Mujo_10_wagyu_supplement.webm/1920px-2025-0118_Mujo_10_wagyu_supplement.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a7/2025-0118_Mujo_10_wagyu_supplement.webm/2025-0118_Mujo_10_wagyu_supplement.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a7/2025-0118_Mujo_10_wagyu_supplement.webm/2025-0118_Mujo_10_wagyu_supplement.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 12,
    "author": "Bobak Ha'Eri",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Mujō",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.mujoatl.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_182546344",
    "sourceProvider": "wikimedia_commons",
    "pageId": 182546344,
    "sourceTitle": "File:2026-0120 Hiden sushi making Seijun Okano.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:2026-0120_Hiden_sushi_making_Seijun_Okano.webm",
    "caption": "Chef Seijun Okano hand-pressing delicate Edomae sushi at Hiden in Miami.",
    "category": "Restaurants",
    "location": "Miami, FL",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5b/2026-0120_Hiden_sushi_making_Seijun_Okano.webm/1920px-2026-0120_Hiden_sushi_making_Seijun_Okano.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5b/2026-0120_Hiden_sushi_making_Seijun_Okano.webm/2026-0120_Hiden_sushi_making_Seijun_Okano.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5b/2026-0120_Hiden_sushi_making_Seijun_Okano.webm/2026-0120_Hiden_sushi_making_Seijun_Okano.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 25,
    "author": "Bobak Ha'Eri",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Hiden",
    "businessCategory": "Restaurants",
    "businessUrl": "https://hidenmiami.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_157499673",
    "sourceProvider": "wikimedia_commons",
    "pageId": 157499673,
    "sourceTitle": "File:2024-1219 Koya king crab prep.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:2024-1219_Koya_king_crab_prep.webm",
    "caption": "Plating steamed king crab with kaffir lime and mango gelée at Kōya.",
    "category": "Restaurants",
    "location": "Tampa, FL",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/82/2024-1219_Koya_king_crab_prep.webm/1920px-2024-1219_Koya_king_crab_prep.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/82/2024-1219_Koya_king_crab_prep.webm/2024-1219_Koya_king_crab_prep.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/82/2024-1219_Koya_king_crab_prep.webm/2024-1219_Koya_king_crab_prep.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1440,
    "height": 1080,
    "durationSec": 9,
    "author": "Bobak Ha'Eri",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Kōya",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.koyatampa.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_90128344",
    "sourceProvider": "wikimedia_commons",
    "pageId": 90128344,
    "sourceTitle": "File:Publicité nouveau restaurant Carrousel du Louvre Loulou.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Publicit%C3%A9_nouveau_restaurant_Carrousel_du_Louvre_Loulou.webm",
    "caption": "Inside Loulou Paris dining room and garden terrace at Carrousel du Louvre.",
    "category": "Restaurants",
    "location": "Paris, France",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c4/Publicit%C3%A9_nouveau_restaurant_Carrousel_du_Louvre_Loulou.webm/1920px-Publicit%C3%A9_nouveau_restaurant_Carrousel_du_Louvre_Loulou.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c4/Publicit%C3%A9_nouveau_restaurant_Carrousel_du_Louvre_Loulou.webm/Publicit%C3%A9_nouveau_restaurant_Carrousel_du_Louvre_Loulou.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c4/Publicit%C3%A9_nouveau_restaurant_Carrousel_du_Louvre_Loulou.webm/Publicit%C3%A9_nouveau_restaurant_Carrousel_du_Louvre_Loulou.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 86,
    "author": "Romain Vesin",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Loulou Paris",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.loulou-paris.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_145003053",
    "sourceProvider": "wikimedia_commons",
    "pageId": 145003053,
    "sourceTitle": "File:Il Gallo d'Oro - 2 Michelin star Restaurant in Madeira - The Cliff Bay.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Il_Gallo_d%27Oro_-_2_Michelin_star_Restaurant_in_Madeira_-_The_Cliff_Bay.webm",
    "caption": "Fine-dining tasting plates and cellar pairings at Il Gallo d'Oro in Madeira.",
    "category": "Restaurants",
    "location": "Funchal, Madeira",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/Il_Gallo_d%27Oro_-_2_Michelin_star_Restaurant_in_Madeira_-_The_Cliff_Bay.webm/1920px-Il_Gallo_d%27Oro_-_2_Michelin_star_Restaurant_in_Madeira_-_The_Cliff_Bay.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/08/Il_Gallo_d%27Oro_-_2_Michelin_star_Restaurant_in_Madeira_-_The_Cliff_Bay.webm/Il_Gallo_d%27Oro_-_2_Michelin_star_Restaurant_in_Madeira_-_The_Cliff_Bay.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/08/Il_Gallo_d%27Oro_-_2_Michelin_star_Restaurant_in_Madeira_-_The_Cliff_Bay.webm/Il_Gallo_d%27Oro_-_2_Michelin_star_Restaurant_in_Madeira_-_The_Cliff_Bay.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 960,
    "durationSec": 106,
    "author": "PortoBay",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Il Gallo d'Oro",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.portobay.com/en",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_141697842",
    "sourceProvider": "wikimedia_commons",
    "pageId": 141697842,
    "sourceTitle": "File:Avista Restaurant in Funchal, Madeira - Les Suites at The Cliff Bay 5-star hotel.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Avista_Restaurant_in_Funchal,_Madeira_-_Les_Suites_at_The_Cliff_Bay_5-star_hotel.webm",
    "caption": "Shared Mediterranean plates and sunset oceanfront dining at Avista Restaurant.",
    "category": "Restaurants",
    "location": "Funchal, Madeira",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9e/Avista_Restaurant_in_Funchal%2C_Madeira_-_Les_Suites_at_The_Cliff_Bay_5-star_hotel.webm/1920px-Avista_Restaurant_in_Funchal%2C_Madeira_-_Les_Suites_at_The_Cliff_Bay_5-star_hotel.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/9e/Avista_Restaurant_in_Funchal%2C_Madeira_-_Les_Suites_at_The_Cliff_Bay_5-star_hotel.webm/Avista_Restaurant_in_Funchal%2C_Madeira_-_Les_Suites_at_The_Cliff_Bay_5-star_hotel.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/9e/Avista_Restaurant_in_Funchal%2C_Madeira_-_Les_Suites_at_The_Cliff_Bay_5-star_hotel.webm/Avista_Restaurant_in_Funchal%2C_Madeira_-_Les_Suites_at_The_Cliff_Bay_5-star_hotel.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 960,
    "durationSec": 60,
    "author": "PortoBay",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Avista Restaurant",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.portobay.com/en",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_157142100",
    "sourceProvider": "wikimedia_commons",
    "pageId": 157142100,
    "sourceTitle": "File:24 Hours in a Celebrity Chef Restaurant- NOBU.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:24_Hours_in_a_Celebrity_Chef_Restaurant-_NOBU.webm",
    "caption": "Signature Japanese-Peruvian dishes and open-kitchen service at Nobu Singapore.",
    "category": "Restaurants",
    "location": "Singapore",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/24_Hours_in_a_Celebrity_Chef_Restaurant-_NOBU.webm/1920px-24_Hours_in_a_Celebrity_Chef_Restaurant-_NOBU.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/75/24_Hours_in_a_Celebrity_Chef_Restaurant-_NOBU.webm/24_Hours_in_a_Celebrity_Chef_Restaurant-_NOBU.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/75/24_Hours_in_a_Celebrity_Chef_Restaurant-_NOBU.webm/24_Hours_in_a_Celebrity_Chef_Restaurant-_NOBU.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 862,
    "author": "SETHLUI.com",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Nobu Singapore",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.noburestaurants.com/singapore/home",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_113400814",
    "sourceProvider": "wikimedia_commons",
    "pageId": 113400814,
    "sourceTitle": "File:The Oldest Chinese Restaurant in Singapore- Spring Court - Food Stories.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:The_Oldest_Chinese_Restaurant_in_Singapore-_Spring_Court_-_Food_Stories.webm",
    "caption": "Heritage banquet dining hall and classic wok specialties at Spring Court Singapore.",
    "category": "Restaurants",
    "location": "Singapore",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/The_Oldest_Chinese_Restaurant_in_Singapore-_Spring_Court_-_Food_Stories.webm/1920px-The_Oldest_Chinese_Restaurant_in_Singapore-_Spring_Court_-_Food_Stories.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/15/The_Oldest_Chinese_Restaurant_in_Singapore-_Spring_Court_-_Food_Stories.webm/The_Oldest_Chinese_Restaurant_in_Singapore-_Spring_Court_-_Food_Stories.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/15/The_Oldest_Chinese_Restaurant_in_Singapore-_Spring_Court_-_Food_Stories.webm/The_Oldest_Chinese_Restaurant_in_Singapore-_Spring_Court_-_Food_Stories.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 371,
    "author": "SETHLUI.com",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Spring Court Restaurant",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.springcourt.com.sg/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_188968414",
    "sourceProvider": "wikimedia_commons",
    "pageId": 188968414,
    "sourceTitle": "File:Michelin Bib Gourmand Fishball Noodles - The Fishball Story 2019.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Michelin_Bib_Gourmand_Fishball_Noodles_-_The_Fishball_Story_2019.webm",
    "caption": "Handmade fishball noodles and heritage broth preparation at The Fishball Story.",
    "category": "Restaurants",
    "location": "Singapore",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/14/Michelin_Bib_Gourmand_Fishball_Noodles_-_The_Fishball_Story_2019.webm/1920px-Michelin_Bib_Gourmand_Fishball_Noodles_-_The_Fishball_Story_2019.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/14/Michelin_Bib_Gourmand_Fishball_Noodles_-_The_Fishball_Story_2019.webm/Michelin_Bib_Gourmand_Fishball_Noodles_-_The_Fishball_Story_2019.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/14/Michelin_Bib_Gourmand_Fishball_Noodles_-_The_Fishball_Story_2019.webm/Michelin_Bib_Gourmand_Fishball_Noodles_-_The_Fishball_Story_2019.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 164,
    "author": "SETHLUI.com",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "The Fishball Story",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.facebook.com/fishballstory/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_189074952",
    "sourceProvider": "wikimedia_commons",
    "pageId": 189074952,
    "sourceTitle": "File:Roast Paradise - KL Style Char Siew in Singapore 2018.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Roast_Paradise_-_KL_Style_Char_Siew_in_Singapore_2018.webm",
    "caption": "Kuala Lumpur style glazed char siew pork roasted fresh daily at Roast Paradise.",
    "category": "Restaurants",
    "location": "Singapore",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/Roast_Paradise_-_KL_Style_Char_Siew_in_Singapore_2018.webm/1920px-Roast_Paradise_-_KL_Style_Char_Siew_in_Singapore_2018.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/22/Roast_Paradise_-_KL_Style_Char_Siew_in_Singapore_2018.webm/Roast_Paradise_-_KL_Style_Char_Siew_in_Singapore_2018.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/22/Roast_Paradise_-_KL_Style_Char_Siew_in_Singapore_2018.webm/Roast_Paradise_-_KL_Style_Char_Siew_in_Singapore_2018.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 134,
    "author": "SETHLUI.com",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Roast Paradise",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.facebook.com/Roastparadisesg/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_162994317",
    "sourceProvider": "wikimedia_commons",
    "pageId": 162994317,
    "sourceTitle": "File:2022-0816 Reykjavik - Bæjarins Beztu Pylsur - hot dog prep.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:2022-0816_Reykjavik_-_B%C3%A6jarins_Beztu_Pylsur_-_hot_dog_prep.webm",
    "caption": "Classic Icelandic hot dog counter service at historic Bæjarins Beztu Pylsur.",
    "category": "Restaurants",
    "location": "Reykjavík, Iceland",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/25/2022-0816_Reykjavik_-_B%C3%A6jarins_Beztu_Pylsur_-_hot_dog_prep.webm/1920px-2022-0816_Reykjavik_-_B%C3%A6jarins_Beztu_Pylsur_-_hot_dog_prep.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/25/2022-0816_Reykjavik_-_B%C3%A6jarins_Beztu_Pylsur_-_hot_dog_prep.webm/2022-0816_Reykjavik_-_B%C3%A6jarins_Beztu_Pylsur_-_hot_dog_prep.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/25/2022-0816_Reykjavik_-_B%C3%A6jarins_Beztu_Pylsur_-_hot_dog_prep.webm/2022-0816_Reykjavik_-_B%C3%A6jarins_Beztu_Pylsur_-_hot_dog_prep.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 7,
    "author": "Bobak Ha'Eri",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Bæjarins Beztu Pylsur",
    "businessCategory": "Restaurants",
    "businessUrl": "https://bbp.is/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_145702172",
    "sourceProvider": "wikimedia_commons",
    "pageId": 145702172,
    "sourceTitle": "File:Atmospheric River at Grand Central Market - February 2024 - Sarah Stierch.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Atmospheric_River_at_Grand_Central_Market_-_February_2024_-_Sarah_Stierch.webm",
    "caption": "Bustling food hall dining, neon counters, and eatery stalls at Grand Central Market.",
    "category": "Restaurants",
    "location": "Los Angeles, CA",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Atmospheric_River_at_Grand_Central_Market_-_February_2024_-_Sarah_Stierch.webm/1920px-Atmospheric_River_at_Grand_Central_Market_-_February_2024_-_Sarah_Stierch.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/bc/Atmospheric_River_at_Grand_Central_Market_-_February_2024_-_Sarah_Stierch.webm/Atmospheric_River_at_Grand_Central_Market_-_February_2024_-_Sarah_Stierch.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/bc/Atmospheric_River_at_Grand_Central_Market_-_February_2024_-_Sarah_Stierch.webm/Atmospheric_River_at_Grand_Central_Market_-_February_2024_-_Sarah_Stierch.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 8,
    "author": "Missvain",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Grand Central Market",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.grandcentralmarket.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_65426118",
    "sourceProvider": "wikimedia_commons",
    "pageId": 65426118,
    "sourceTitle": "File:Machine à café à l'hôtel de la Cloche (Dole, Jura, France).webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Machine_%C3%A0_caf%C3%A9_%C3%A0_l%27h%C3%B4tel_de_la_Cloche_(Dole,_Jura,_France).webm",
    "caption": "Morning espresso bar service and hospitality cafe inside Hôtel de la Cloche.",
    "category": "Restaurants",
    "location": "Dole, France",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/Machine_%C3%A0_caf%C3%A9_%C3%A0_l%27h%C3%B4tel_de_la_Cloche_%28Dole%2C_Jura%2C_France%29.webm/1920px-Machine_%C3%A0_caf%C3%A9_%C3%A0_l%27h%C3%B4tel_de_la_Cloche_%28Dole%2C_Jura%2C_France%29.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ad/Machine_%C3%A0_caf%C3%A9_%C3%A0_l%27h%C3%B4tel_de_la_Cloche_%28Dole%2C_Jura%2C_France%29.webm/Machine_%C3%A0_caf%C3%A9_%C3%A0_l%27h%C3%B4tel_de_la_Cloche_%28Dole%2C_Jura%2C_France%29.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ad/Machine_%C3%A0_caf%C3%A9_%C3%A0_l%27h%C3%B4tel_de_la_Cloche_%28Dole%2C_Jura%2C_France%29.webm/Machine_%C3%A0_caf%C3%A9_%C3%A0_l%27h%C3%B4tel_de_la_Cloche_%28Dole%2C_Jura%2C_France%29.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 61,
    "author": "Benoît Prieur",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "businessName": "Hôtel de la Cloche",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.hotel-cloche.fr/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_82291427",
    "sourceProvider": "wikimedia_commons",
    "pageId": 82291427,
    "sourceTitle": "File:Vidéo de wok (Sunsep, Beynost).webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vid%C3%A9o_de_wok_(Sunsep,_Beynost).webm",
    "caption": "High-heat Asian stir-fry and wok dining service at Restaurant Sunsep.",
    "category": "Restaurants",
    "location": "Beynost, France",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/Vid%C3%A9o_de_wok_%28Sunsep%2C_Beynost%29.webm/1920px-Vid%C3%A9o_de_wok_%28Sunsep%2C_Beynost%29.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/15/Vid%C3%A9o_de_wok_%28Sunsep%2C_Beynost%29.webm/Vid%C3%A9o_de_wok_%28Sunsep%2C_Beynost%29.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/15/Vid%C3%A9o_de_wok_%28Sunsep%2C_Beynost%29.webm/Vid%C3%A9o_de_wok_%28Sunsep%2C_Beynost%29.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 16,
    "author": "Benoît Prieur",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "businessName": "Restaurant Sunsep",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.sunsep.fr/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_139490361",
    "sourceProvider": "wikimedia_commons",
    "pageId": 139490361,
    "sourceTitle": "File:Mad Dog Creamery & Donuts - October 2023 - Sarah Stierch 02.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Mad_Dog_Creamery_%26_Donuts_-_October_2023_-_Sarah_Stierch_02.webm",
    "caption": "Freshly glazed donuts, pastries, and bakery storefront at Mad Dog's Creamery.",
    "category": "Bakeries",
    "location": "Gatlinburg, TN",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/81/Mad_Dog_Creamery_%26_Donuts_-_October_2023_-_Sarah_Stierch_02.webm/1920px-Mad_Dog_Creamery_%26_Donuts_-_October_2023_-_Sarah_Stierch_02.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/81/Mad_Dog_Creamery_%26_Donuts_-_October_2023_-_Sarah_Stierch_02.webm/Mad_Dog_Creamery_%26_Donuts_-_October_2023_-_Sarah_Stierch_02.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/81/Mad_Dog_Creamery_%26_Donuts_-_October_2023_-_Sarah_Stierch_02.webm/Mad_Dog_Creamery_%26_Donuts_-_October_2023_-_Sarah_Stierch_02.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 9,
    "author": "Missvain",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Mad Dog's Creamery & Donuts",
    "businessCategory": "Bakeries",
    "businessUrl": "https://www.maddogscreamery.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_71961149",
    "sourceProvider": "wikimedia_commons",
    "pageId": 71961149,
    "sourceTitle": "File:1-20 侯佩岑GODIVA 微風南京專門店開幕剪綵02.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:1-20_%E4%BE%AF%E4%BD%A9%E5%B2%91GODIVA_%E5%BE%AE%E9%A2%A8%E5%8D%97%E4%BA%AC%E5%B0%88%E9%96%80%E5%BA%97%E9%96%8B%E5%B9%95%E5%89%AA%E7%B6%B502.webm",
    "caption": "Luxury boxed pralines and boutique opening showcase at GODIVA Breeze Nanjing.",
    "category": "Bakeries",
    "location": "Taipei, Taiwan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/1-20_%E4%BE%AF%E4%BD%A9%E5%B2%91GODIVA_%E5%BE%AE%E9%A2%A8%E5%8D%97%E4%BA%AC%E5%B0%88%E9%96%80%E5%BA%97%E9%96%8B%E5%B9%95%E5%89%AA%E7%B6%B502.webm/1920px-1-20_%E4%BE%AF%E4%BD%A9%E5%B2%91GODIVA_%E5%BE%AE%E9%A2%A8%E5%8D%97%E4%BA%AC%E5%B0%88%E9%96%80%E5%BA%97%E9%96%8B%E5%B9%95%E5%89%AA%E7%B6%B502.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b0/1-20_%E4%BE%AF%E4%BD%A9%E5%B2%91GODIVA_%E5%BE%AE%E9%A2%A8%E5%8D%97%E4%BA%AC%E5%B0%88%E9%96%80%E5%BA%97%E9%96%8B%E5%B9%95%E5%89%AA%E7%B6%B502.webm/1-20_%E4%BE%AF%E4%BD%A9%E5%B2%91GODIVA_%E5%BE%AE%E9%A2%A8%E5%8D%97%E4%BA%AC%E5%B0%88%E9%96%80%E5%BA%97%E9%96%8B%E5%B9%95%E5%89%AA%E7%B6%B502.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b0/1-20_%E4%BE%AF%E4%BD%A9%E5%B2%91GODIVA_%E5%BE%AE%E9%A2%A8%E5%8D%97%E4%BA%AC%E5%B0%88%E9%96%80%E5%BA%97%E9%96%8B%E5%B9%95%E5%89%AA%E7%B6%B502.webm/1-20_%E4%BE%AF%E4%BD%A9%E5%B2%91GODIVA_%E5%BE%AE%E9%A2%A8%E5%8D%97%E4%BA%AC%E5%B0%88%E9%96%80%E5%BA%97%E9%96%8B%E5%B9%95%E5%89%AA%E7%B6%B502.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 115,
    "author": "全民生活報",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "GODIVA Chocolatier",
    "businessCategory": "Bakeries",
    "businessUrl": "https://www.godiva.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_114807699",
    "sourceProvider": "wikimedia_commons",
    "pageId": 114807699,
    "sourceTitle": "File:【-購物兵團】-ZaraHome 進駐中環開店 木系氣質歐式風.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:%E3%80%90-%E8%B3%BC%E7%89%A9%E5%85%B5%E5%9C%98%E3%80%91-ZaraHome_%E9%80%B2%E9%A7%90%E4%B8%AD%E7%92%B0%E9%96%8B%E5%BA%97_%E6%9C%A8%E7%B3%BB%E6%B0%A3%E8%B3%AA%E6%AD%90%E5%BC%8F%E9%A2%A8.webm",
    "caption": "Oak furniture, ceramic tableware, linens, and home decor displays at Zara Home.",
    "category": "Shops",
    "location": "Central, Hong Kong",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/%E3%80%90-%E8%B3%BC%E7%89%A9%E5%85%B5%E5%9C%98%E3%80%91-ZaraHome_%E9%80%B2%E9%A7%90%E4%B8%AD%E7%92%B0%E9%96%8B%E5%BA%97_%E6%9C%A8%E7%B3%BB%E6%B0%A3%E8%B3%AA%E6%AD%90%E5%BC%8F%E9%A2%A8.webm/960px-%E3%80%90-%E8%B3%BC%E7%89%A9%E5%85%B5%E5%9C%98%E3%80%91-ZaraHome_%E9%80%B2%E9%A7%90%E4%B8%AD%E7%92%B0%E9%96%8B%E5%BA%97_%E6%9C%A8%E7%B3%BB%E6%B0%A3%E8%B3%AA%E6%AD%90%E5%BC%8F%E9%A2%A8.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ea/%E3%80%90-%E8%B3%BC%E7%89%A9%E5%85%B5%E5%9C%98%E3%80%91-ZaraHome_%E9%80%B2%E9%A7%90%E4%B8%AD%E7%92%B0%E9%96%8B%E5%BA%97_%E6%9C%A8%E7%B3%BB%E6%B0%A3%E8%B3%AA%E6%AD%90%E5%BC%8F%E9%A2%A8.webm/%E3%80%90-%E8%B3%BC%E7%89%A9%E5%85%B5%E5%9C%98%E3%80%91-ZaraHome_%E9%80%B2%E9%A7%90%E4%B8%AD%E7%92%B0%E9%96%8B%E5%BA%97_%E6%9C%A8%E7%B3%BB%E6%B0%A3%E8%B3%AA%E6%AD%90%E5%BC%8F%E9%A2%A8.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ea/%E3%80%90-%E8%B3%BC%E7%89%A9%E5%85%B5%E5%9C%98%E3%80%91-ZaraHome_%E9%80%B2%E9%A7%90%E4%B8%AD%E7%92%B0%E9%96%8B%E5%BA%97_%E6%9C%A8%E7%B3%BB%E6%B0%A3%E8%B3%AA%E6%AD%90%E5%BC%8F%E9%A2%A8.webm/%E3%80%90-%E8%B3%BC%E7%89%A9%E5%85%B5%E5%9C%98%E3%80%91-ZaraHome_%E9%80%B2%E9%A7%90%E4%B8%AD%E7%92%B0%E9%96%8B%E5%BA%97_%E6%9C%A8%E7%B3%BB%E6%B0%A3%E8%B3%AA%E6%AD%90%E5%BC%8F%E9%A2%A8.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1080,
    "height": 1080,
    "durationSec": 74,
    "author": "U Magazine HK Official",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Zara Home",
    "businessCategory": "Shops",
    "businessUrl": "https://www.zarahome.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_106263224",
    "sourceProvider": "wikimedia_commons",
    "pageId": 106263224,
    "sourceTitle": "File:OnePlus 5T Lava Red - Launch Teaser.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:OnePlus_5T_Lava_Red_-_Launch_Teaser.webm",
    "caption": "OnePlus 5T Lava Red smartphone hardware design and flagship product showcase.",
    "category": "Shops",
    "location": "Shenzhen, China",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/OnePlus_5T_Lava_Red_-_Launch_Teaser.webm/1920px-OnePlus_5T_Lava_Red_-_Launch_Teaser.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/8c/OnePlus_5T_Lava_Red_-_Launch_Teaser.webm/OnePlus_5T_Lava_Red_-_Launch_Teaser.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/8c/OnePlus_5T_Lava_Red_-_Launch_Teaser.webm/OnePlus_5T_Lava_Red_-_Launch_Teaser.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 33,
    "author": "Nihal Anand",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "OnePlus",
    "businessCategory": "Shops",
    "businessUrl": "https://www.oneplus.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_164978056",
    "sourceProvider": "wikimedia_commons",
    "pageId": 164978056,
    "sourceTitle": "File:《台傳媒新聞》20180929 迪卡儂台中北屯店開幕 空中運動場全台最大.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:%E3%80%8A%E5%8F%B0%E5%82%B3%E5%AA%92%E6%96%B0%E8%81%9E%E3%80%8B20180929_%E8%BF%AA%E5%8D%A1%E5%84%82%E5%8F%B0%E4%B8%AD%E5%8C%97%E5%B1%AF%E5%BA%97%E9%96%8B%E5%B9%95_%E7%A9%BA%E4%B8%AD%E9%81%8B%E5%8B%95%E5%A0%B4%E5%85%A8%E5%8F%B0%E6%9C%80%E5%A4%A7.webm",
    "caption": "Sporting goods aisles, athletic gear, and rooftop courts at Decathlon Beitun.",
    "category": "Shops",
    "location": "Taichung, Taiwan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/%E3%80%8A%E5%8F%B0%E5%82%B3%E5%AA%92%E6%96%B0%E8%81%9E%E3%80%8B20180929_%E8%BF%AA%E5%8D%A1%E5%84%82%E5%8F%B0%E4%B8%AD%E5%8C%97%E5%B1%AF%E5%BA%97%E9%96%8B%E5%B9%95_%E7%A9%BA%E4%B8%AD%E9%81%8B%E5%8B%95%E5%A0%B4%E5%85%A8%E5%8F%B0%E6%9C%80%E5%A4%A7.webm/1920px-%E3%80%8A%E5%8F%B0%E5%82%B3%E5%AA%92%E6%96%B0%E8%81%9E%E3%80%8B20180929_%E8%BF%AA%E5%8D%A1%E5%84%82%E5%8F%B0%E4%B8%AD%E5%8C%97%E5%B1%AF%E5%BA%97%E9%96%8B%E5%B9%95_%E7%A9%BA%E4%B8%AD%E9%81%8B%E5%8B%95%E5%A0%B4%E5%85%A8%E5%8F%B0%E6%9C%80%E5%A4%A7.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/74/%E3%80%8A%E5%8F%B0%E5%82%B3%E5%AA%92%E6%96%B0%E8%81%9E%E3%80%8B20180929_%E8%BF%AA%E5%8D%A1%E5%84%82%E5%8F%B0%E4%B8%AD%E5%8C%97%E5%B1%AF%E5%BA%97%E9%96%8B%E5%B9%95_%E7%A9%BA%E4%B8%AD%E9%81%8B%E5%8B%95%E5%A0%B4%E5%85%A8%E5%8F%B0%E6%9C%80%E5%A4%A7.webm/%E3%80%8A%E5%8F%B0%E5%82%B3%E5%AA%92%E6%96%B0%E8%81%9E%E3%80%8B20180929_%E8%BF%AA%E5%8D%A1%E5%84%82%E5%8F%B0%E4%B8%AD%E5%8C%97%E5%B1%AF%E5%BA%97%E9%96%8B%E5%B9%95_%E7%A9%BA%E4%B8%AD%E9%81%8B%E5%8B%95%E5%A0%B4%E5%85%A8%E5%8F%B0%E6%9C%80%E5%A4%A7.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/74/%E3%80%8A%E5%8F%B0%E5%82%B3%E5%AA%92%E6%96%B0%E8%81%9E%E3%80%8B20180929_%E8%BF%AA%E5%8D%A1%E5%84%82%E5%8F%B0%E4%B8%AD%E5%8C%97%E5%B1%AF%E5%BA%97%E9%96%8B%E5%B9%95_%E7%A9%BA%E4%B8%AD%E9%81%8B%E5%8B%95%E5%A0%B4%E5%85%A8%E5%8F%B0%E6%9C%80%E5%A4%A7.webm/%E3%80%8A%E5%8F%B0%E5%82%B3%E5%AA%92%E6%96%B0%E8%81%9E%E3%80%8B20180929_%E8%BF%AA%E5%8D%A1%E5%84%82%E5%8F%B0%E4%B8%AD%E5%8C%97%E5%B1%AF%E5%BA%97%E9%96%8B%E5%B9%95_%E7%A9%BA%E4%B8%AD%E9%81%8B%E5%8B%95%E5%A0%B4%E5%85%A8%E5%8F%B0%E6%9C%80%E5%A4%A7.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 163,
    "author": "台傳媒ETVNEWS",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Decathlon Taichung Beitun",
    "businessCategory": "Shops",
    "businessUrl": "https://www.decathlon.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_146664292",
    "sourceProvider": "wikimedia_commons",
    "pageId": 146664292,
    "sourceTitle": "File:Auckland Costco - New Zealand's First Costco.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Auckland_Costco_-_New_Zealand%27s_First_Costco.webm",
    "caption": "Walkthrough of home appliances, electronics, and apparel inventory at Costco Auckland.",
    "category": "Shops",
    "location": "Auckland, New Zealand",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/Auckland_Costco_-_New_Zealand%27s_First_Costco.webm/1920px-Auckland_Costco_-_New_Zealand%27s_First_Costco.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/22/Auckland_Costco_-_New_Zealand%27s_First_Costco.webm/Auckland_Costco_-_New_Zealand%27s_First_Costco.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/22/Auckland_Costco_-_New_Zealand%27s_First_Costco.webm/Auckland_Costco_-_New_Zealand%27s_First_Costco.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 1062,
    "author": "Pretend Walker",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Costco Wholesale Auckland",
    "businessCategory": "Shops",
    "businessUrl": "https://www.costco.co.nz/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_154066772",
    "sourceProvider": "wikimedia_commons",
    "pageId": 154066772,
    "sourceTitle": "File:2024 Zeekr X review- Fast, funky, full-featured — time to go Chinese- - MrChia SG.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:2024_Zeekr_X_review-_Fast,_funky,_full-featured_%E2%80%94_time_to_go_Chinese-_-_MrChia_SG.webm",
    "caption": "Electric vehicle showroom tour and interior tech highlights for the Zeekr X.",
    "category": "Shops",
    "location": "Singapore",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/af/2024_Zeekr_X_review-_Fast%2C_funky%2C_full-featured_%E2%80%94_time_to_go_Chinese-_-_MrChia_SG.webm/1920px-2024_Zeekr_X_review-_Fast%2C_funky%2C_full-featured_%E2%80%94_time_to_go_Chinese-_-_MrChia_SG.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/af/2024_Zeekr_X_review-_Fast%2C_funky%2C_full-featured_%E2%80%94_time_to_go_Chinese-_-_MrChia_SG.webm/2024_Zeekr_X_review-_Fast%2C_funky%2C_full-featured_%E2%80%94_time_to_go_Chinese-_-_MrChia_SG.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/af/2024_Zeekr_X_review-_Fast%2C_funky%2C_full-featured_%E2%80%94_time_to_go_Chinese-_-_MrChia_SG.webm/2024_Zeekr_X_review-_Fast%2C_funky%2C_full-featured_%E2%80%94_time_to_go_Chinese-_-_MrChia_SG.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 912,
    "author": "MrChia SG",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Zeekr Singapore",
    "businessCategory": "Shops",
    "businessUrl": "https://www.zeekrlife.com/global/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_98572213",
    "sourceProvider": "wikimedia_commons",
    "pageId": 98572213,
    "sourceTitle": "File:Maalaiskauppa, Seurasaari 4K • Country Store, Seurasaari Helsinki.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Maalaiskauppa,_Seurasaari_4K_%E2%80%A2_Country_Store,_Seurasaari_Helsinki.webm",
    "caption": "Traditional wooden mercantile displays and artisan goods at Seurasaari Country Store.",
    "category": "Shops",
    "location": "Helsinki, Finland",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/Maalaiskauppa%2C_Seurasaari_4K_%E2%80%A2_Country_Store%2C_Seurasaari_Helsinki.webm/1920px-Maalaiskauppa%2C_Seurasaari_4K_%E2%80%A2_Country_Store%2C_Seurasaari_Helsinki.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/6f/Maalaiskauppa%2C_Seurasaari_4K_%E2%80%A2_Country_Store%2C_Seurasaari_Helsinki.webm/Maalaiskauppa%2C_Seurasaari_4K_%E2%80%A2_Country_Store%2C_Seurasaari_Helsinki.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/6f/Maalaiskauppa%2C_Seurasaari_4K_%E2%80%A2_Country_Store%2C_Seurasaari_Helsinki.webm/Maalaiskauppa%2C_Seurasaari_4K_%E2%80%A2_Country_Store%2C_Seurasaari_Helsinki.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 129,
    "author": "Kauko Helavuo",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Seurasaari Country Store",
    "businessCategory": "Shops",
    "businessUrl": "https://www.kansallismuseo.fi/en/seurasaarenulkomuseo",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_143677526",
    "sourceProvider": "wikimedia_commons",
    "pageId": 143677526,
    "sourceTitle": "File:Fruit Stand - Kitasenju Tokyo - 2018 1 21.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm",
    "caption": "Vibrant neighborhood seasonal produce and fresh fruit merchant display in Kitasenju.",
    "category": "Shops",
    "location": "Tokyo, Japan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm/1920px-Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ae/Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm/Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ae/Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm/Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 21,
    "author": "Nesnad",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Kitasenju Fruit Market",
    "businessCategory": "Shops",
    "businessUrl": "https://www.gotokyo.org/en/destinations/eastern-tokyo/kitasenju/index.html",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_50493237",
    "sourceProvider": "wikimedia_commons",
    "pageId": 50493237,
    "sourceTitle": "File:Stalls inside the Tsukiji fish market, Tokyo, Japan.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Stalls_inside_the_Tsukiji_fish_market,_Tokyo,_Japan.webm",
    "caption": "Fresh seafood merchant stalls and specialty culinary market alleys in Tsukiji Outer Market.",
    "category": "Shops",
    "location": "Tokyo, Japan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/Stalls_inside_the_Tsukiji_fish_market%2C_Tokyo%2C_Japan.webm/1920px-Stalls_inside_the_Tsukiji_fish_market%2C_Tokyo%2C_Japan.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/bf/Stalls_inside_the_Tsukiji_fish_market%2C_Tokyo%2C_Japan.webm/Stalls_inside_the_Tsukiji_fish_market%2C_Tokyo%2C_Japan.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/bf/Stalls_inside_the_Tsukiji_fish_market%2C_Tokyo%2C_Japan.webm/Stalls_inside_the_Tsukiji_fish_market%2C_Tokyo%2C_Japan.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 10,
    "author": "WorldContributor",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Tsukiji Outer Market",
    "businessCategory": "Shops",
    "businessUrl": "https://www.tsukiji.or.jp/english/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_191648894",
    "sourceProvider": "wikimedia_commons",
    "pageId": 191648894,
    "sourceTitle": "File:Six Senses London - entrance, lobby and spa.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Six_Senses_London_-_entrance,_lobby_and_spa.webm",
    "caption": "Grand entrance, reception lobby, and wellness spa spaces at Six Senses London.",
    "category": "Resorts",
    "location": "London, UK",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/Six_Senses_London_-_entrance%2C_lobby_and_spa.webm/1920px-Six_Senses_London_-_entrance%2C_lobby_and_spa.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/4f/Six_Senses_London_-_entrance%2C_lobby_and_spa.webm/Six_Senses_London_-_entrance%2C_lobby_and_spa.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/4f/Six_Senses_London_-_entrance%2C_lobby_and_spa.webm/Six_Senses_London_-_entrance%2C_lobby_and_spa.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 41,
    "author": "Jcsantos85",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Six Senses London",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.sixsenses.com/en/hotels-resorts/europe/united-kingdom/london/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_112543094",
    "sourceProvider": "wikimedia_commons",
    "pageId": 112543094,
    "sourceTitle": "File:Yolanda, a room service robot at Yotel in Singapore, navigates from lobby to guest room.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Yolanda,_a_room_service_robot_at_Yotel_in_Singapore,_navigates_from_lobby_to_guest_room.webm",
    "caption": "Automated room-service concierge delivering amenities from lobby to guest room at YOTEL.",
    "category": "Resorts",
    "location": "Singapore",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/Yolanda%2C_a_room_service_robot_at_Yotel_in_Singapore%2C_navigates_from_lobby_to_guest_room.webm/1920px-Yolanda%2C_a_room_service_robot_at_Yotel_in_Singapore%2C_navigates_from_lobby_to_guest_room.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2d/Yolanda%2C_a_room_service_robot_at_Yotel_in_Singapore%2C_navigates_from_lobby_to_guest_room.webm/Yolanda%2C_a_room_service_robot_at_Yotel_in_Singapore%2C_navigates_from_lobby_to_guest_room.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2d/Yolanda%2C_a_room_service_robot_at_Yotel_in_Singapore%2C_navigates_from_lobby_to_guest_room.webm/Yolanda%2C_a_room_service_robot_at_Yotel_in_Singapore%2C_navigates_from_lobby_to_guest_room.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 136,
    "author": "Z22",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "YOTEL Singapore",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.yotel.com/en/hotels/yotel-singapore",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_126512927",
    "sourceProvider": "wikimedia_commons",
    "pageId": 126512927,
    "sourceTitle": "File:Een paar checken in bij hotel Daiwa Roynet Osaka-Kitahama, gaan hun Junior Suite kamer op de elfde verdieping binnen, -1 december 2022.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Een_paar_checken_in_bij_hotel_Daiwa_Roynet_Osaka-Kitahama,_gaan_hun_Junior_Suite_kamer_op_de_elfde_verdieping_binnen,_-1_december_2022.webm",
    "caption": "Junior Suite interior walkthrough and guest amenities at Daiwa Roynet Osaka-Kitahama.",
    "category": "Resorts",
    "location": "Osaka, Japan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b2/Een_paar_checken_in_bij_hotel_Daiwa_Roynet_Osaka-Kitahama%2C_gaan_hun_Junior_Suite_kamer_op_de_elfde_verdieping_binnen%2C_-1_december_2022.webm/1920px-Een_paar_checken_in_bij_hotel_Daiwa_Roynet_Osaka-Kitahama%2C_gaan_hun_Junior_Suite_kamer_op_de_elfde_verdieping_binnen%2C_-1_december_2022.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b2/Een_paar_checken_in_bij_hotel_Daiwa_Roynet_Osaka-Kitahama%2C_gaan_hun_Junior_Suite_kamer_op_de_elfde_verdieping_binnen%2C_-1_december_2022.webm/Een_paar_checken_in_bij_hotel_Daiwa_Roynet_Osaka-Kitahama%2C_gaan_hun_Junior_Suite_kamer_op_de_elfde_verdieping_binnen%2C_-1_december_2022.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b2/Een_paar_checken_in_bij_hotel_Daiwa_Roynet_Osaka-Kitahama%2C_gaan_hun_Junior_Suite_kamer_op_de_elfde_verdieping_binnen%2C_-1_december_2022.webm/Een_paar_checken_in_bij_hotel_Daiwa_Roynet_Osaka-Kitahama%2C_gaan_hun_Junior_Suite_kamer_op_de_elfde_verdieping_binnen%2C_-1_december_2022.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 44,
    "author": "pipi nano ch",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Daiwa Roynet Hotel Osaka-Kitahama",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.daiwaroynet.jp/osaka-kitahama/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_98265615",
    "sourceProvider": "wikimedia_commons",
    "pageId": 98265615,
    "sourceTitle": "File:Resort VILA PORTO MARE - Madeira -- Portugal.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Resort_VILA_PORTO_MARE_-_Madeira_--_Portugal.webm",
    "caption": "Subtropical beachfront resort gardens, pools, and oceanfront suites at Vila Porto Mare.",
    "category": "Resorts",
    "location": "Madeira, Portugal",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/Resort_VILA_PORTO_MARE_-_Madeira_--_Portugal.webm/1920px-Resort_VILA_PORTO_MARE_-_Madeira_--_Portugal.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/15/Resort_VILA_PORTO_MARE_-_Madeira_--_Portugal.webm/Resort_VILA_PORTO_MARE_-_Madeira_--_Portugal.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/15/Resort_VILA_PORTO_MARE_-_Madeira_--_Portugal.webm/Resort_VILA_PORTO_MARE_-_Madeira_--_Portugal.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 168,
    "author": "PortoBay",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Resort Vila Porto Mare",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.portobay.com/en/hotels/madeira-hotels/vila-porto-mare/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_145003262",
    "sourceProvider": "wikimedia_commons",
    "pageId": 145003262,
    "sourceTitle": "File:PortoBay Marquês - Junior Suite.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:PortoBay_Marqu%C3%AAs_-_Junior_Suite.webm",
    "caption": "Contemporary boutique Junior Suite interior and hospitality lounge at PortoBay Marquês.",
    "category": "Resorts",
    "location": "Lisbon, Portugal",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/PortoBay_Marqu%C3%AAs_-_Junior_Suite.webm/1920px-PortoBay_Marqu%C3%AAs_-_Junior_Suite.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/55/PortoBay_Marqu%C3%AAs_-_Junior_Suite.webm/PortoBay_Marqu%C3%AAs_-_Junior_Suite.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/55/PortoBay_Marqu%C3%AAs_-_Junior_Suite.webm/PortoBay_Marqu%C3%AAs_-_Junior_Suite.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 20,
    "author": "PortoBay",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "PortoBay Marquês",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.portobay.com/en/hotels/lisbon-hotels/portobay-marques/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_146334093",
    "sourceProvider": "wikimedia_commons",
    "pageId": 146334093,
    "sourceTitle": "File:Little River Inn - March 2024 - Stierch 01.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Little_River_Inn_-_March_2024_-_Stierch_01.webm",
    "caption": "Coastal Victorian inn grounds overlooking the Mendocino shoreline at Little River Inn.",
    "category": "Resorts",
    "location": "Little River, CA",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/59/Little_River_Inn_-_March_2024_-_Stierch_01.webm/1280px-Little_River_Inn_-_March_2024_-_Stierch_01.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/59/Little_River_Inn_-_March_2024_-_Stierch_01.webm/Little_River_Inn_-_March_2024_-_Stierch_01.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/59/Little_River_Inn_-_March_2024_-_Stierch_01.webm/Little_River_Inn_-_March_2024_-_Stierch_01.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 810,
    "height": 1080,
    "durationSec": 13,
    "author": "Missvain",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Little River Inn",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.littleriverinn.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_84829838",
    "sourceProvider": "wikimedia_commons",
    "pageId": 84829838,
    "sourceTitle": "File:Cabo Azul Resort 1 2019-12-11.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cabo_Azul_Resort_1_2019-12-11.webm",
    "caption": "Terracotta resort pools and sunlit courtyard cabanas at Cabo Azul Resort.",
    "category": "Resorts",
    "location": "San José del Cabo, Mexico",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/Cabo_Azul_Resort_1_2019-12-11.webm/1920px-Cabo_Azul_Resort_1_2019-12-11.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/32/Cabo_Azul_Resort_1_2019-12-11.webm/Cabo_Azul_Resort_1_2019-12-11.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/32/Cabo_Azul_Resort_1_2019-12-11.webm/Cabo_Azul_Resort_1_2019-12-11.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 16,
    "author": "F ASTILY",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Cabo Azul Resort",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.hilton.com/en/hotels/sjdcvgv-cabo-azul/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_54435039",
    "sourceProvider": "wikimedia_commons",
    "pageId": 54435039,
    "sourceTitle": "File:Fairtrade- Hoe groeit een ananas.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Fairtrade-_Hoe_groeit_een_ananas.webm",
    "caption": "Fresh Fairtrade pineapple sourcing and produce aisles by PLUS Supermarkt.",
    "category": "Supermarkets",
    "location": "Utrecht, Netherlands",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Fairtrade-_Hoe_groeit_een_ananas.webm/1920px-Fairtrade-_Hoe_groeit_een_ananas.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/87/Fairtrade-_Hoe_groeit_een_ananas.webm/Fairtrade-_Hoe_groeit_een_ananas.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/87/Fairtrade-_Hoe_groeit_een_ananas.webm/Fairtrade-_Hoe_groeit_een_ananas.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 89,
    "author": "PLUS Supermarkt",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "PLUS Supermarkt",
    "businessCategory": "Supermarkets",
    "businessUrl": "https://www.plus.nl/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_60080712",
    "sourceProvider": "wikimedia_commons",
    "pageId": 60080712,
    "sourceTitle": "File:Pre-blizzard line at Whole Foods Williamsburg, March 13, 2017.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Pre-blizzard_line_at_Whole_Foods_Williamsburg,_March_13,_2017.webm",
    "caption": "Fresh grocery aisles and storefront bustling with Williamsburg shoppers at Whole Foods.",
    "category": "Supermarkets",
    "location": "Brooklyn, NY",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/45/Pre-blizzard_line_at_Whole_Foods_Williamsburg%2C_March_13%2C_2017.webm/1920px-Pre-blizzard_line_at_Whole_Foods_Williamsburg%2C_March_13%2C_2017.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/45/Pre-blizzard_line_at_Whole_Foods_Williamsburg%2C_March_13%2C_2017.webm/Pre-blizzard_line_at_Whole_Foods_Williamsburg%2C_March_13%2C_2017.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/45/Pre-blizzard_line_at_Whole_Foods_Williamsburg%2C_March_13%2C_2017.webm/Pre-blizzard_line_at_Whole_Foods_Williamsburg%2C_March_13%2C_2017.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 116,
    "author": "Gothamist",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Whole Foods Market Williamsburg",
    "businessCategory": "Supermarkets",
    "businessUrl": "https://www.wholefoodsmarket.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_146664864",
    "sourceProvider": "wikimedia_commons",
    "pageId": 146664864,
    "sourceTitle": "File:Lidl - Air - Fresh.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Lidl_-_Air_-_Fresh.webm",
    "caption": "Daily fresh produce and in-store bakery showcase from Lidl supermarkets.",
    "category": "Supermarkets",
    "location": "Neckarsulm, Germany",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/Lidl_-_Air_-_Fresh.webm/1920px-Lidl_-_Air_-_Fresh.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/94/Lidl_-_Air_-_Fresh.webm/Lidl_-_Air_-_Fresh.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/94/Lidl_-_Air_-_Fresh.webm/Lidl_-_Air_-_Fresh.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 30,
    "author": "SCHOKOLADE Filmproduktion",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Lidl",
    "businessCategory": "Supermarkets",
    "businessUrl": "https://www.lidl.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_74197710",
    "sourceProvider": "wikimedia_commons",
    "pageId": 74197710,
    "sourceTitle": "File:Ceagesp, um dos maiores mercados atacadistas da América Latina.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ceagesp,_um_dos_maiores_mercados_atacadistas_da_Am%C3%A9rica_Latina.webm",
    "caption": "Wholesale fruit, vegetable, and flower trading pavilions inside CEAGESP São Paulo.",
    "category": "Supermarkets",
    "location": "São Paulo, Brazil",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Ceagesp%2C_um_dos_maiores_mercados_atacadistas_da_Am%C3%A9rica_Latina.webm/1920px-Ceagesp%2C_um_dos_maiores_mercados_atacadistas_da_Am%C3%A9rica_Latina.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/87/Ceagesp%2C_um_dos_maiores_mercados_atacadistas_da_Am%C3%A9rica_Latina.webm/Ceagesp%2C_um_dos_maiores_mercados_atacadistas_da_Am%C3%A9rica_Latina.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/87/Ceagesp%2C_um_dos_maiores_mercados_atacadistas_da_Am%C3%A9rica_Latina.webm/Ceagesp%2C_um_dos_maiores_mercados_atacadistas_da_Am%C3%A9rica_Latina.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 152,
    "author": "CartaCapital",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "CEAGESP Wholesale Market",
    "businessCategory": "Supermarkets",
    "businessUrl": "https://ceagesp.gov.br/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_146799008",
    "sourceProvider": "wikimedia_commons",
    "pageId": 146799008,
    "sourceTitle": "File:Suya Seller in Ikeja Computer Village Lagos.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm",
    "caption": "Street-side evening grilled suya barbecue service outside Ikeja Computer Village market.",
    "category": "Services",
    "location": "Ikeja, Lagos, Nigeria",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/99/Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm/1280px-Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/99/Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm/Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/99/Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm/Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1440,
    "height": 1080,
    "durationSec": 42,
    "author": "Ready Street",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Ikeja Street Food & Grills",
    "businessCategory": "Services",
    "businessUrl": "https://www.procinity.com/ikeja-suya",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  }
];

const curatedById = new Map(APPROVED_DISCOVER_VIDEOS.map((v) => [v.id, v]));
const seededDbs = new WeakSet();
let lastSyncCheckAt = 0;
const SYNC_VERIFY_INTERVAL_MS = 6 * 60 * 60 * 1000;

export function isValidHttpsUrl(u) {
  if (typeof u !== "string") return false;
  const s = u.trim();
  return /^https:\/\/[^\s]+$/i.test(s);
}

function isValidLocalVideoUrl(u) {
  if (typeof u !== "string") return false;
  const s = u.trim();
  if (s.includes("..") || s.includes("//")) return false;
  return /^\/api\/videos\/(users|businesses|products)\/[a-zA-Z0-9_\-\/.]+\.(mp4|webm)$/.test(s);
}

function isValidThumbOrImageUrl(u) {
  if (typeof u !== "string") return false;
  const s = u.trim();
  return isValidHttpsUrl(s) || s.startsWith("/api/images/") || s.startsWith("/images/") || s.startsWith("/assets/");
}

function isLowResWikimediaTranscode(u) {
  return /\.(?:120p|160p|180p|240p|360p|480p)\.(?:vp9\.)?(?:webm|ogv|mp4)(?:\?|$)/i.test(String(u || ""));
}

export function deriveRightsBasis(licenseName, isBizVideo = false) {
  if (isBizVideo) {
    return "Uploaded and authorized by the verified Procinity business owner.";
  }
  const lic = String(licenseName || "").trim();
  if (/CC0/i.test(lic)) {
    return "CC0 1.0 Public Domain Dedication — commercial display and streaming permitted without restriction.";
  }
  if (/CC\s*BY-SA/i.test(lic)) {
    return `${lic} — commercial display and streaming permitted with creator & license attribution.`;
  }
  if (/CC\s*BY/i.test(lic)) {
    return `${lic} — commercial display and streaming permitted with creator attribution.`;
  }
  if (/Public\s*domain/i.test(lic)) {
    return "Public domain — commercial display and streaming permitted.";
  }
  return lic ? `${lic} — display permitted with attribution.` : "Open license — display permitted with attribution.";
}

function extractUrlHost(u) {
  try {
    return new URL(String(u || "")).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

export function sanitizeVideoRecord(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim();
  const sourceProvider = String(raw.sourceProvider || raw.source_provider || "wikimedia_commons").trim();
  const isBizVideo = sourceProvider === "procinity_business";
  const rawVideoUrl = String(raw.videoUrl || raw.video_url || "").trim();
  const rawVideoUrlLow = String(raw.videoUrlLow || raw.video_url_low || rawVideoUrl).trim();
  const videoUrl = /upload\.wikimedia\.org/i.test(rawVideoUrl) ? rawVideoUrl.split("?")[0] : rawVideoUrl;
  const videoUrlLow = /upload\.wikimedia\.org/i.test(rawVideoUrlLow) ? rawVideoUrlLow.split("?")[0] : rawVideoUrlLow;
  const rawSourceUrl = String(raw.sourceUrl || raw.source_url || (isBizVideo ? videoUrl : "")).trim();
  const rawThumb = String(raw.thumbnailUrl || raw.thumbnail_url || "").trim();
  const status = String(raw.status || "active").trim().toLowerCase();
  const verificationStatus = String(raw.verificationStatus || raw.verification_status || "unverified").trim().toLowerCase();
  const businessName = String(raw.businessName || raw.business_name || "").trim();
  const businessCategory = String(raw.businessCategory || raw.business_category || raw.category || "").trim();
  const businessUrl = String(raw.businessUrl || raw.business_url || "").trim();
  const procinityBusinessId = String(raw.procinityBusinessId || raw.procinity_business_id || "").trim();
  const width = Number(raw.width) || 0;
  const height = Number(raw.height) || 0;

  if (!id || status !== "active") return null;
  if (verificationStatus !== "verified") return null;
  if (!businessName) return null;
  if (Math.min(width, height) < MIN_DISCOVER_VIDEO_SHORT_EDGE) return null;

  if (isBizVideo) {
    if (!procinityBusinessId && !isValidHttpsUrl(businessUrl)) return null;
    if (!isValidHttpsUrl(videoUrl) && !isValidLocalVideoUrl(videoUrl)) return null;
    if (rawThumb && !isValidThumbOrImageUrl(rawThumb)) return null;
  } else {
    if (!isValidHttpsUrl(businessUrl) && !procinityBusinessId) return null;
    if (!isValidHttpsUrl(videoUrl) || isLowResWikimediaTranscode(videoUrl)) return null;
    if (!isValidHttpsUrl(rawThumb) || !isValidHttpsUrl(rawSourceUrl)) return null;
  }

  const catalogRef = curatedById.get(id);
  const thumbnailUrl = rawThumb;
  const sourceUrl = rawSourceUrl || videoUrl;
  const safeVideoLow =
    !isLowResWikimediaTranscode(videoUrlLow) &&
    (isValidHttpsUrl(videoUrlLow) || (isBizVideo && isValidLocalVideoUrl(videoUrlLow)))
      ? videoUrlLow
      : videoUrl;
  const licenseName = String(raw.licenseName || raw.license_name || (isBizVideo ? "Business Video" : "CC BY-SA")).trim();
  const rightsBasis = String(
    raw.rightsBasis || raw.rights_basis || (catalogRef && catalogRef.rightsBasis) || deriveRightsBasis(licenseName, isBizVideo)
  ).trim();
  const permittedUsage = String(
    raw.permittedUsage || raw.permitted_usage || (catalogRef && catalogRef.permittedUsage) || (isBizVideo ? "owner_uploaded_display" : "display_and_stream_with_attribution")
  ).trim();

  return {
    id,
    sourceProvider,
    pageId: Number(raw.pageId ?? raw.page_id ?? 0) || null,
    sourceTitle: String(raw.sourceTitle || raw.source_title || ""),
    sourceUrl,
    caption: String(raw.caption || "").trim() || "Featured business showcase",
    category: String(raw.category || businessCategory || "Shops").trim() || "Shops",
    location: String(raw.location || "").trim(),
    thumbnailUrl,
    videoUrl,
    videoUrlLow: safeVideoLow,
    mimeType: String(raw.mimeType || raw.mime_type || (isBizVideo ? "video/mp4" : "video/webm")),
    width,
    height,
    durationSec: Math.min(1800, Math.max(1, Number(raw.durationSec ?? raw.duration_sec ?? 15) || 15)),
    author: String(raw.author || businessName).trim(),
    licenseName,
    licenseUrl: isValidHttpsUrl(raw.licenseUrl || raw.license_url)
      ? String(raw.licenseUrl || raw.license_url).trim()
      : (isBizVideo ? (isValidHttpsUrl(sourceUrl) ? sourceUrl : "") : "https://creativecommons.org/licenses/"),
    businessName,
    businessCategory: businessCategory || String(raw.category || "Shops").trim() || "Shops",
    businessUrl,
    procinityBusinessId,
    verificationStatus: "verified",
    verificationSource: String(raw.verificationSource || raw.verification_source || (isBizVideo ? "owner_uploaded" : "wikimedia_commons_commercial_entity")).trim(),
    rightsBasis,
    permittedUsage,
    ownerUserId: raw.ownerUserId ?? raw.owner_user_id ?? null,
    status: "active",
  };
}

export function deduplicateVideoPool(pool) {
  const seenIds = new Set();
  const seenPages = new Set();
  const seenUrls = new Set();
  const out = [];
  for (const raw of Array.isArray(pool) ? pool : []) {
    const v = sanitizeVideoRecord(raw);
    if (!v) continue;
    const urlKey = v.videoUrl.toLowerCase();
    const srcKey = v.sourceUrl.toLowerCase();
    if (seenIds.has(v.id)) continue;
    if (v.pageId && seenPages.has(v.pageId)) continue;
    if (seenUrls.has(urlKey) || seenUrls.has(srcKey)) continue;
    seenIds.add(v.id);
    if (v.pageId) seenPages.add(v.pageId);
    seenUrls.add(urlKey);
    seenUrls.add(srcKey);
    out.push(v);
  }
  return out;
}

export function seededShuffle(arr, seed) {
  const out = arr.slice();
  let s = Number(seed);
  if (!Number.isFinite(s) || s <= 0) {
    s = Math.floor(Math.random() * 1000000) + 1;
  }
  for (let i = out.length - 1; i > 0; i--) {
    const x = Math.sin((s + i * 97) * 12.9898) * 43758.5453;
    const r = x - Math.floor(x);
    const j = Math.floor(r * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function computeDiscoverVideoQuota(nonVideoCount, opts = {}) {
  const n = Math.max(0, Math.floor(Number(nonVideoCount) || 0));
  if (n < (opts.minNonVideoItems ?? DISCOVER_VIDEO_MIN_NON_VIDEO_ITEMS)) return 0;
  const maxRatio = opts.maxRatio ?? DISCOVER_VIDEO_MAX_RATIO;
  const targetRatio = opts.targetRatio ?? DISCOVER_VIDEO_TARGET_RATIO;
  const maxAllowed = Math.floor((n * maxRatio) / (1 - maxRatio));
  let target = Math.round((n * targetRatio) / (1 - targetRatio));
  if (target < 1 && maxAllowed >= 1) target = 1;
  target = Math.min(target, maxAllowed);
  while (target > 0 && target / (n + target) > maxRatio) {
    target--;
  }
  return Math.max(0, target);
}

function getCategoryPriority(cat) {
  return DISCOVER_CATEGORY_PRIORITY[String(cat || "")] || 6;
}

function getBusinessKey(v) {
  if (v.procinityBusinessId) return "id:" + v.procinityBusinessId.toLowerCase();
  return "name:" + String(v.businessName || v.author || v.id).trim().toLowerCase();
}

export function selectDiscoverVideos({
  pool = APPROVED_DISCOVER_VIDEOS,
  nonVideoCount = 100,
  limit = null,
  excludeIds = [],
  recentIds = [],
  category = "",
  seed = 0,
  recentWindowLimit = DEFAULT_RECENT_WINDOW,
} = {}) {
  const cleanPool = deduplicateVideoPool(pool);
  const catFilter = String(category || "").trim();
  const catMatched = catFilter
    ? cleanPool.filter((v) => v.category.toLowerCase() === catFilter.toLowerCase())
    : cleanPool;

  const excludeSet = new Set((Array.isArray(excludeIds) ? excludeIds : []).map((x) => String(x || "").trim()).filter(Boolean));
  const recentList = (Array.isArray(recentIds) ? recentIds : []).map((x) => String(x || "").trim()).filter(Boolean);
  const windowedRecent = recentWindowLimit > 0 ? recentList.slice(-recentWindowLimit) : [];
  const recentSet = new Set(windowedRecent);

  const eligibleFresh = catMatched.filter((v) => !excludeSet.has(v.id) && !recentSet.has(v.id));

  const quota = limit != null && Number.isFinite(Number(limit)) && Number(limit) >= 0
    ? Math.floor(Number(limit))
    : computeDiscoverVideoQuota(nonVideoCount);

  if (quota <= 0 || eligibleFresh.length === 0) {
    return {
      selected: [],
      quota,
      eligibleFreshCount: eligibleFresh.length,
      poolSize: catMatched.length,
    };
  }

  const baseSeed = Number(seed) || Math.floor(Math.random() * 100000);
  const byCat = new Map();
  for (const v of eligibleFresh) {
    if (!byCat.has(v.category)) byCat.set(v.category, []);
    byCat.get(v.category).push(v);
  }

  const orderedCats = Array.from(byCat.keys()).sort((a, b) => {
    const pa = getCategoryPriority(a);
    const pb = getCategoryPriority(b);
    if (pa !== pb) return pa - pb;
    if (a === "Restaurants" && b === "Bakeries") return -1;
    if (b === "Restaurants" && a === "Bakeries") return 1;
    return a.localeCompare(b);
  });

  const queues = new Map();
  orderedCats.forEach((c, idx) => {
    queues.set(c, seededShuffle(byCat.get(c), baseSeed + 53 * (idx + 1)));
  });

  const selected = [];
  const usedBiz = new Set();
  const usedHosts = new Map();

  function pickFromCategory(cat, allowRepeatBiz, allowRepeatHost) {
    const q = queues.get(cat);
    if (!q || !q.length) return null;
    for (let i = 0; i < q.length; i++) {
      const cand = q[i];
      const bk = getBusinessKey(cand);
      const host = extractUrlHost(cand.businessUrl);
      if (!allowRepeatBiz && usedBiz.has(bk)) continue;
      if (!allowRepeatHost && host && (usedHosts.get(host) || 0) >= 1) continue;
      return q.splice(i, 1)[0];
    }
    return null;
  }

  function recordPick(item) {
    selected.push(item);
    usedBiz.add(getBusinessKey(item));
    const host = extractUrlHost(item.businessUrl);
    if (host) usedHosts.set(host, (usedHosts.get(host) || 0) + 1);
  }

  const roundSchedule = [];
  const maxWeight = 3;
  for (let w = 0; w < maxWeight; w++) {
    for (const c of orderedCats) {
      const catWeight = CATEGORY_ROUND_WEIGHT[c] || 1;
      if (w < catWeight) roundSchedule.push(c);
    }
  }

  let progress = true;
  while (selected.length < quota && progress) {
    progress = false;
    for (const c of roundSchedule) {
      if (selected.length >= quota) break;
      const lastCat = selected.length ? selected[selected.length - 1].category : "";
      if (orderedCats.length > 1 && c === lastCat) continue;
      const item =
        pickFromCategory(c, false, false) ||
        pickFromCategory(c, false, true);
      if (item) {
        recordPick(item);
        progress = true;
      }
    }
  }

  if (selected.length < quota) {
    let anyMore = true;
    while (selected.length < quota && anyMore) {
      anyMore = false;
      for (const c of orderedCats) {
        if (selected.length >= quota) break;
        const lastCat = selected.length ? selected[selected.length - 1].category : "";
        const availableCats = orderedCats.filter((oc) => (queues.get(oc) || []).length > 0);
        if (availableCats.length > 1 && c === lastCat) continue;
        const item =
          pickFromCategory(c, false, true) ||
          pickFromCategory(c, true, true);
        if (item) {
          recordPick(item);
          anyMore = true;
        }
      }
    }
  }

  return {
    selected,
    quota,
    eligibleFreshCount: eligibleFresh.length,
    poolSize: catMatched.length,
  };
}

export async function ensureDiscoverVideosSeeded(env) {
  if (!env || !env.DB) return false;
  if (seededDbs.has(env.DB)) return true;
  const now = Date.now();
  try {
    const info = await env.DB.prepare("PRAGMA table_info(discover_videos)").all();
    const cols = new Set((info.results || []).map((c) => c.name));
    const neededCols = [
      ["business_name", "TEXT DEFAULT ''"],
      ["business_category", "TEXT DEFAULT ''"],
      ["business_url", "TEXT DEFAULT ''"],
      ["procinity_business_id", "TEXT DEFAULT ''"],
      ["verification_status", "TEXT DEFAULT 'unverified'"],
      ["verification_source", "TEXT DEFAULT ''"],
      ["owner_user_id", "TEXT"],
    ];
    for (const [col, def] of neededCols) {
      if (!cols.has(col)) {
        await env.DB.prepare(`ALTER TABLE discover_videos ADD COLUMN ${col} ${def}`).run();
      }
    }

    const activeIds = APPROVED_DISCOVER_VIDEOS.map((v) => v.id);
    if (activeIds.length > 0) {
      const placeholders = activeIds.map((_, i) => `?${i + 2}`).join(",");
      await env.DB.prepare(
        `UPDATE discover_videos
         SET status = 'archived', updated_at = ?1
         WHERE source_provider != 'procinity_business' AND id NOT IN (${placeholders})`
      )
        .bind(now, ...activeIds)
        .run();
    }

    for (const v of APPROVED_DISCOVER_VIDEOS) {
      await env.DB.prepare(
        `INSERT INTO discover_videos
          (id, source_provider, page_id, source_title, source_url, caption, category, location, thumbnail_url, video_url, video_url_low, mime_type, width, height, duration_sec, author, license_name, license_url, status, business_name, business_category, business_url, procinity_business_id, verification_status, verification_source, failure_count, last_verified_at, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, 'active', ?19, ?20, ?21, ?22, ?23, ?24, 0, ?25, ?25, ?25)
         ON CONFLICT(id) DO UPDATE SET
          source_provider = excluded.source_provider,
          page_id = excluded.page_id,
          source_title = excluded.source_title,
          source_url = excluded.source_url,
          caption = excluded.caption,
          category = excluded.category,
          location = excluded.location,
          thumbnail_url = excluded.thumbnail_url,
          video_url = excluded.video_url,
          video_url_low = excluded.video_url_low,
          mime_type = excluded.mime_type,
          width = excluded.width,
          height = excluded.height,
          duration_sec = excluded.duration_sec,
          author = excluded.author,
          license_name = excluded.license_name,
          license_url = excluded.license_url,
          status = 'active',
          business_name = excluded.business_name,
          business_category = excluded.business_category,
          business_url = excluded.business_url,
          procinity_business_id = excluded.procinity_business_id,
          verification_status = excluded.verification_status,
          verification_source = excluded.verification_source,
          failure_count = 0,
          last_verified_at = excluded.last_verified_at,
          updated_at = excluded.updated_at`
      )
        .bind(
          v.id,
          v.sourceProvider,
          v.pageId,
          v.sourceTitle,
          v.sourceUrl,
          v.caption,
          v.category,
          v.location,
          v.thumbnailUrl,
          v.videoUrl,
          v.videoUrlLow,
          v.mimeType,
          v.width,
          v.height,
          v.durationSec,
          v.author,
          v.licenseName,
          v.licenseUrl,
          v.businessName,
          v.businessCategory,
          v.businessUrl,
          v.procinityBusinessId || "",
          v.verificationStatus,
          v.verificationSource,
          now
        )
        .run();
    }
    seededDbs.add(env.DB);
    return true;
  } catch (err) {
    console.warn("[DiscoverVideos Seed Warning]", err && err.message ? err.message : err);
    return false;
  }
}

export async function getActiveDiscoverVideoPool(env) {
  if (!env || !env.DB) {
    return deduplicateVideoPool(APPROVED_DISCOVER_VIDEOS);
  }
  await ensureDiscoverVideosSeeded(env);
  try {
    const res = await env.DB.prepare(
      `SELECT id, source_provider, page_id, source_title, source_url, caption, category, location,
              thumbnail_url, video_url, video_url_low, mime_type, width, height, duration_sec,
              author, license_name, license_url, status,
              business_name, business_category, business_url, procinity_business_id,
              verification_status, verification_source, owner_user_id
       FROM discover_videos
       WHERE status = 'active'
       ORDER BY created_at DESC, id ASC`
    ).all();
    const rows = Array.isArray(res && res.results) ? res.results : [];
    return deduplicateVideoPool(rows);
  } catch (err) {
    console.warn("[DiscoverVideos DB Read Warning]", err && err.message ? err.message : err);
    return deduplicateVideoPool(APPROVED_DISCOVER_VIDEOS);
  }
}

export async function getRecentVideoHistory(env, viewerKey, limit = DEFAULT_RECENT_WINDOW) {
  if (!env || !env.DB || !viewerKey) return [];
  const cutoff = Date.now() - RECENT_HISTORY_TTL_MS;
  try {
    const res = await env.DB.prepare(
      `SELECT video_id FROM discover_video_history
       WHERE viewer_key = ?1 AND seen_at >= ?2
       ORDER BY seen_at DESC
       LIMIT ?3`
    )
      .bind(String(viewerKey), cutoff, Math.max(1, limit))
      .all();
    const rows = Array.isArray(res && res.results) ? res.results : [];
    return rows.map((r) => String(r.video_id)).reverse();
  } catch {
    return [];
  }
}

export async function recordSeenVideos(env, viewerKey, videoIds = []) {
  if (!env || !env.DB || !viewerKey || !Array.isArray(videoIds) || !videoIds.length) return 0;
  const now = Date.now();
  let written = 0;
  try {
    for (let i = 0; i < videoIds.length; i++) {
      const vid = String(videoIds[i] || "").trim();
      if (!vid) continue;
      await env.DB.prepare(
        `INSERT INTO discover_video_history (viewer_key, video_id, seen_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(viewer_key, video_id) DO UPDATE SET seen_at = excluded.seen_at`
      )
        .bind(String(viewerKey), vid, now + i)
        .run();
      written++;
    }
    await env.DB.prepare(
      `DELETE FROM discover_video_history
       WHERE viewer_key = ?1 AND video_id NOT IN (
         SELECT video_id FROM discover_video_history
         WHERE viewer_key = ?1
         ORDER BY seen_at DESC
         LIMIT 60
       )`
    )
      .bind(String(viewerKey))
      .run();
  } catch {}
  return written;
}

async function probeMediaUrl(url, isVideo = false) {
  if (!isValidHttpsUrl(url)) return false;
  try {
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
    const res = await fetch(url, {
      method: isVideo ? "GET" : "HEAD",
      headers: {
        "User-Agent": "ProcinityDiscoverBot/1.0 (https://procinity.app)",
        ...(isVideo ? { Range: "bytes=0-1023" } : {}),
      },
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (timer) clearTimeout(timer);
    const ct = String(res.headers.get("content-type") || "").toLowerCase();
    if (isVideo) {
      return (res.status === 206 || res.status === 200) && ct.startsWith("video/");
    }
    return res.status === 200 && ct.startsWith("image/");
  } catch {
    return false;
  }
}

export async function reportUnavailableDiscoverVideo(env, { id = "", reason = "" } = {}) {
  const vid = String(id || "").trim();
  if (!vid || !env || !env.DB) return { ok: false, updated: false };
  await ensureDiscoverVideosSeeded(env);
  try {
    const row = await env.DB.prepare(
      "SELECT id, video_url, thumbnail_url, failure_count, status FROM discover_videos WHERE id = ?1"
    )
      .bind(vid)
      .first();
    if (!row) return { ok: false, updated: false, notFound: true };

    const isLocalVideo = isValidLocalVideoUrl(row.video_url);
    const [thumbOk, videoOk] = isLocalVideo
      ? [true, true]
      : await Promise.all([
          probeMediaUrl(row.thumbnail_url, false),
          probeMediaUrl(row.video_url, true),
        ]);
    const now = Date.now();
    const nextFails = Number(row.failure_count || 0) + 1;
    const shouldDeactivate = !thumbOk || !videoOk || (!isLocalVideo && (nextFails >= 2 || /media_error|404|410|broken/i.test(String(reason))));

    if (shouldDeactivate) {
      await env.DB.prepare(
        "UPDATE discover_videos SET status = 'unavailable', failure_count = ?2, updated_at = ?3 WHERE id = ?1"
      )
        .bind(vid, nextFails, now)
        .run();
      return { ok: true, id: vid, status: "unavailable", deactivated: true, thumbOk, videoOk };
    }

    await env.DB.prepare(
      "UPDATE discover_videos SET failure_count = ?2, updated_at = ?3 WHERE id = ?1"
    )
      .bind(vid, nextFails, now)
      .run();
    return { ok: true, id: vid, status: row.status, deactivated: false, failureCount: nextFails };
  } catch (err) {
    return { ok: false, updated: false, error: err && err.message ? err.message : "Failed" };
  }
}

export async function verifyAndSyncDiscoverVideos(env, { force = false } = {}) {
  if (!env || !env.DB) return { ok: false, checked: 0 };
  const now = Date.now();
  if (!force && now - lastSyncCheckAt < SYNC_VERIFY_INTERVAL_MS) {
    return { ok: true, skipped: true, checked: 0 };
  }
  lastSyncCheckAt = now;
  await ensureDiscoverVideosSeeded(env);
  try {
    const res = await env.DB.prepare(
      "SELECT id, page_id FROM discover_videos WHERE status = 'active' AND source_provider = 'wikimedia_commons' AND page_id IS NOT NULL LIMIT 100"
    ).all();
    const rows = Array.isArray(res && res.results) ? res.results : [];
    const pageIds = rows.map((r) => Number(r.page_id)).filter((n) => Number.isFinite(n) && n > 0);
    if (!pageIds.length) return { ok: true, checked: 0, deactivated: 0 };

    const pages = {};
    for (let i = 0; i < pageIds.length; i += 15) {
      const batch = pageIds.slice(i, i + 15);
      const apiUrl =
        "https://commons.wikimedia.org/w/api.php?action=query&format=json&pageids=" +
        encodeURIComponent(batch.join("|")) +
        "&prop=videoinfo&viprop=url|mime|size|derivatives|extmetadata&viurlwidth=1920";
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 7000) : null;
      const apiRes = await fetch(apiUrl, {
        headers: { "User-Agent": "ProcinityDiscoverBot/1.0 (https://procinity.app)" },
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (timer) clearTimeout(timer);
      if (!apiRes.ok) return { ok: false, checked: 0, status: apiRes.status };
      const data = await apiRes.json();
      Object.assign(pages, (data && data.query && data.query.pages) || {});
    }

    let deactivated = 0;
    for (const row of rows) {
      const p = pages[String(row.page_id)];
      const vi = p && Array.isArray(p.videoinfo) ? p.videoinfo[0] : null;
      if (!p || p.missing !== undefined || !vi || !vi.thumburl) {
        await env.DB.prepare(
          "UPDATE discover_videos SET status = 'unavailable', updated_at = ?2 WHERE id = ?1"
        )
          .bind(row.id, now)
          .run();
        deactivated++;
        continue;
      }
      const derivs = Array.isArray(vi.derivatives) ? vi.derivatives : [];
      const hdDerivs = derivs.filter(
        (d) =>
          /video\/webm/i.test(String(d.type || "")) &&
          Math.min(Number(d.width) || 0, Number(d.height) || 0) >= MIN_DISCOVER_VIDEO_SHORT_EDGE
      );
      const d1080 =
        hdDerivs.find((d) => /\.1080p\.vp9\.webm/i.test(String(d.src || ""))) ||
        hdDerivs.find((d) => Math.min(Number(d.width) || 0, Number(d.height) || 0) >= 1080);
      const d720 =
        hdDerivs.find((d) => /\.720p\.vp9\.webm/i.test(String(d.src || ""))) ||
        hdDerivs.find((d) => {
          const m = Math.min(Number(d.width) || 0, Number(d.height) || 0);
          return m >= MIN_DISCOVER_VIDEO_SHORT_EDGE && m < 1080;
        });

      const cleanDerivSrc = (d) => String((d && d.src) || "").split("?")[0];
      const cleanOrig = String(vi.url || "").split("?")[0];
      const origShortEdge = Math.min(Number(vi.width) || 0, Number(vi.height) || 0);
      const origWebm = /video\/webm/i.test(String(vi.mime || "")) && origShortEdge >= MIN_DISCOVER_VIDEO_SHORT_EDGE;

      let mainSrc = "";
      let mainW = 0;
      let mainH = 0;
      if (d1080 && isValidHttpsUrl(cleanDerivSrc(d1080))) {
        mainSrc = cleanDerivSrc(d1080);
        mainW = Number(d1080.width) || 1920;
        mainH = Number(d1080.height) || 1080;
      } else if (d720 && isValidHttpsUrl(cleanDerivSrc(d720))) {
        mainSrc = cleanDerivSrc(d720);
        mainW = Number(d720.width) || 1280;
        mainH = Number(d720.height) || 720;
      } else if (origWebm && isValidHttpsUrl(cleanOrig)) {
        mainSrc = cleanOrig;
        mainW = Number(vi.width);
        mainH = Number(vi.height);
      }

      if (!mainSrc || !isValidHttpsUrl(vi.thumburl)) {
        await env.DB.prepare(
          "UPDATE discover_videos SET status = 'unavailable', updated_at = ?2 WHERE id = ?1"
        )
          .bind(row.id, now)
          .run();
        deactivated++;
        continue;
      }

      const cleanLow = cleanDerivSrc(d720);
      const lowSrc = d720 && isValidHttpsUrl(cleanLow) ? cleanLow : mainSrc;
      await env.DB.prepare(
        "UPDATE discover_videos SET thumbnail_url = ?2, video_url = ?3, video_url_low = ?4, width = ?5, height = ?6, last_verified_at = ?7, updated_at = ?7 WHERE id = ?1"
      )
        .bind(row.id, vi.thumburl, mainSrc, lowSrc, mainW, mainH, now)
        .run();
    }
    return { ok: true, checked: rows.length, deactivated };
  } catch (err) {
    return { ok: false, checked: 0, error: err && err.message ? err.message : "Sync failed" };
  }
}

export async function getDiscoverVideosPayload(
  env,
  {
    viewerKey = "",
    seed = 0,
    nonVideoCount = 100,
    limit = null,
    exclude = "",
    recent = "",
    category = "",
    includePool = false,
    record = false,
  } = {}
) {
  const pool = await getActiveDiscoverVideoPool(env);
  const parseList = (s) =>
    String(s || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  const excludeIds = parseList(exclude);
  const clientRecentIds = parseList(recent);
  const serverRecentIds = viewerKey ? await getRecentVideoHistory(env, viewerKey, DEFAULT_RECENT_WINDOW) : [];
  const combinedRecent = [];
  const seenR = new Set();
  for (const id of serverRecentIds.concat(clientRecentIds)) {
    if (!seenR.has(id)) {
      seenR.add(id);
      combinedRecent.push(id);
    }
  }

  const selection = selectDiscoverVideos({
    pool,
    nonVideoCount,
    limit,
    excludeIds,
    recentIds: combinedRecent,
    category,
    seed: Number(seed) || Math.floor(Date.now() + Math.random() * 100000),
    recentWindowLimit: DEFAULT_RECENT_WINDOW,
  });

  if (record && viewerKey && selection.selected.length > 0) {
    await recordSeenVideos(
      env,
      viewerKey,
      selection.selected.map((v) => v.id)
    );
  }

  return {
    ok: true,
    videos: selection.selected,
    ...(includePool ? { pool } : {}),
    poolSize: selection.poolSize,
    eligibleFreshCount: selection.eligibleFreshCount,
    quota: selection.quota,
    recentHistoryLimit: DEFAULT_RECENT_WINDOW,
  };
}

export function getDiscoverFeedVerificationReport(pool = APPROVED_DISCOVER_VIDEOS) {
  const clean = deduplicateVideoPool(pool);
  const sources = new Set(clean.map(v => v.sourceProvider));
  const countries = new Set(clean.map(v => {
    const parts = String(v.location || "").split(",");
    return parts[parts.length - 1].trim();
  }).filter(Boolean));
  const creators = new Set(clean.map(v => v.author).filter(Boolean));
  const boutiquesCount = clean.filter(v => v.category === "Boutiques" || v.category === "Shops" || /boutique|retail|fashion|jewel|store|mall|shop/i.test(v.caption + " " + v.businessName)).length;
  const restaurantDiningCount = clean.filter(v => v.category === "Restaurants" || v.category === "Bakeries" || /restaurant|dining|meal|food|plate|sushi|cafe|bistro/i.test(v.caption + " " + v.businessName)).length;
  
  const totalCount = pool.length;
  const duplicateRate = totalCount > 0 ? ((totalCount - clean.length) / totalCount) * 100 : 0;
  
  let validPlayable = 0;
  for (const v of clean) {
    if (isValidHttpsUrl(v.videoUrl) && isValidThumbOrImageUrl(v.thumbnailUrl)) {
      validPlayable++;
    }
  }
  const validPlayablePct = clean.length > 0 ? (validPlayable / clean.length) * 100 : 0;

  return {
    activeSourcesCount: sources.size,
    regionsRepresented: Array.from(countries),
    distinctCreatorsCount: creators.size,
    premiumBoutiqueRetailVideosCount: boutiquesCount,
    restaurantDiningPlatedFoodVideosCount: restaurantDiningCount,
    duplicateVideoRate: Number(duplicateRate.toFixed(2)),
    validPlayableUrlAndThumbPct: Number(validPlayablePct.toFixed(2)),
    totalActivePoolSize: clean.length
  };
}

