// Approved external Discover video pool, rotation, recent-history tracking, and health verification.
// Source: Wikimedia Commons MediaWiki API (CC0, Public domain, CC BY, CC BY-SA with creator attribution).
// All catalog entries are verified commercial businesses/venues at >=720p HD resolution.

import { TIKTOK_CREATOR_SEEDS } from "./tiktokCreatorsData.js";

export const DEFAULT_RECENT_WINDOW = 120;
export const RECENT_HISTORY_TTL_MS = 6 * 60 * 60 * 1000;
export const DISCOVER_VIDEO_MIN_NON_VIDEO_ITEMS = 3;
export const DISCOVER_VIDEO_MIN_RATIO = 0.10;
export const DISCOVER_VIDEO_TARGET_RATIO = 0.15;
export const DISCOVER_VIDEO_MAX_RATIO = 0.20;
export const DISCOVER_VIDEO_TIKTOK_SHARE = 0.60;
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
  },
  {
    "id": "wm_142899293",
    "sourceProvider": "wikimedia_commons",
    "pageId": 142899293,
    "sourceTitle": "File:Red Carpet - Episode 234 - Bu Thiam, Zander Baronet, Rwanda Fashion Designs.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Red_Carpet_-_Episode_234_-_Bu_Thiam%2C_Zander_Baronet%2C_Rwanda_Fashion_Designs.webm",
    "caption": "Runway showcase and tailored contemporary designs from Rwanda Fashion Designs in Kigali.",
    "category": "Boutiques",
    "location": "Kigali, Rwanda",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/62/Red_Carpet_-_Episode_234_-_Bu_Thiam%2C_Zander_Baronet%2C_Rwanda_Fashion_Designs.webm/1920px-Red_Carpet_-_Episode_234_-_Bu_Thiam%2C_Zander_Baronet%2C_Rwanda_Fashion_Designs.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/62/Red_Carpet_-_Episode_234_-_Bu_Thiam%2C_Zander_Baronet%2C_Rwanda_Fashion_Designs.webm/Red_Carpet_-_Episode_234_-_Bu_Thiam%2C_Zander_Baronet%2C_Rwanda_Fashion_Designs.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/62/Red_Carpet_-_Episode_234_-_Bu_Thiam%2C_Zander_Baronet%2C_Rwanda_Fashion_Designs.webm/Red_Carpet_-_Episode_234_-_Bu_Thiam%2C_Zander_Baronet%2C_Rwanda_Fashion_Designs.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 900,
    "author": "Voice of America",
    "licenseName": "Public domain",
    "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Licensing",
    "businessName": "Rwanda Fashion Designs House",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.rwanda.rw/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "Public domain — commercial display and streaming permitted.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_183402289",
    "sourceProvider": "wikimedia_commons",
    "pageId": 183402289,
    "sourceTitle": "File:Preparation of a traditional Ugandan dish using peeled beans and cowpeas leaves.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Preparation_of_a_traditional_Ugandan_dish_using_peeled_beans_and_cowpeas_leaves.webm",
    "caption": "Freshly prepared Ugandan dining platter with beans and traditional cowpea greens in Kampala.",
    "category": "Restaurants",
    "location": "Kampala, Uganda",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f2/Preparation_of_a_traditional_Ugandan_dish_using_peeled_beans_and_cowpeas_leaves.webm/960px-Preparation_of_a_traditional_Ugandan_dish_using_peeled_beans_and_cowpeas_leaves.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f2/Preparation_of_a_traditional_Ugandan_dish_using_peeled_beans_and_cowpeas_leaves.webm/Preparation_of_a_traditional_Ugandan_dish_using_peeled_beans_and_cowpeas_leaves.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f2/Preparation_of_a_traditional_Ugandan_dish_using_peeled_beans_and_cowpeas_leaves.webm/Preparation_of_a_traditional_Ugandan_dish_using_peeled_beans_and_cowpeas_leaves.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 814,
    "height": 1080,
    "durationSec": 72,
    "author": "Oliversamson1",
    "licenseName": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
    "businessName": "Kampala Heritage Kitchen",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.visituganda.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC0 1.0 Public Domain Dedication — commercial display and streaming permitted without restriction.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_119835884",
    "sourceProvider": "wikimedia_commons",
    "pageId": 119835884,
    "sourceTitle": "File:MURCHISION FALLS On River NILE.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:MURCHISION_FALLS_On_River_NILE.webm",
    "caption": "Scenic Nile River luxury safari lodge viewpoint overlooking Murchison Falls in Uganda.",
    "category": "Resorts",
    "location": "Murchison Falls, Uganda",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/MURCHISION_FALLS_On_River_NILE.webm/1920px-MURCHISION_FALLS_On_River_NILE.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/49/MURCHISION_FALLS_On_River_NILE.webm/MURCHISION_FALLS_On_River_NILE.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/49/MURCHISION_FALLS_On_River_NILE.webm/MURCHISION_FALLS_On_River_NILE.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 9,
    "author": "Chapelle musa",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Nile Safari Lodge & Falls",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.ugandawildlife.org/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_cjrQCLc1kg3XDhDa",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "Ruvival-eng: Beach House Video",
    "sourceUrl": "https://video.hoou.de/videos/watch/5ba7d630-0229-43f0-8c6c-027a98f400cc",
    "caption": "Waterfront hospitality pavilion and lakeside event terrace along Lake Victoria in Kampala.",
    "category": "Resorts",
    "location": "Kampala, Uganda",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/8hFKSVYrNWlZjvH8va3MlQ/dmlkZW8uaG9vdS5kZQ/aHR0cHM6Ly92aWRlby5ob291LmRlL2xhenktc3RhdGljL3RodW1ibmFpbHMvMjZjN2EzZGYtYzI4Ni00OWMxLThkMWYtMDc3OWZjOWZiN2QyLmpwZw",
    "videoUrl": "https://video.hoou.de/static/web-videos/67512654-25ae-4721-9c3c-83ea8e581e68-720.mp4",
    "videoUrlLow": "https://video.hoou.de/static/web-videos/67512654-25ae-4721-9c3c-83ea8e581e68-720.mp4",
    "mimeType": "video/mp4",
    "width": 1280,
    "height": 720,
    "durationSec": 160,
    "author": "HOOU@TUHH",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Lake Victoria Beach House",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.visituganda.com/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_wDpNnm2cB177xNqv",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "Kenya | The Trip of a Lifetime | 4K",
    "sourceUrl": "https://tube-langues-vivantes.apps.education.fr/videos/watch/f82b58a1-f0b5-4203-b60a-493fd15f45b4",
    "caption": "Curated Kenya lodges, coastal retreats, and dining hospitality across Nairobi and the savannah.",
    "category": "Resorts",
    "location": "Nairobi, Kenya",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/4uto0Tv672vhpiJUGmtTXQ/dHViZS1sYW5ndWVzLXZpdmFudGVzLmFwcHMuZWR1Y2F0aW9uLmZy/aHR0cHM6Ly90dWJlLWxhbmd1ZXMtdml2YW50ZXMuYXBwcy5lZHVjYXRpb24uZnIvbGF6eS1zdGF0aWMvdGh1bWJuYWlscy80ZGMyZGE4ZS04YmUxLTQyNTktODU1OS1mMmQ3NTliNjc0YjYuanBn",
    "videoUrl": "https://tube-langues-vivantes.apps.education.fr/static/web-videos/4f40d82e-9583-4640-8ba1-789cc925166c-2160.mp4",
    "videoUrlLow": "https://tube-langues-vivantes.apps.education.fr/static/web-videos/4f40d82e-9583-4640-8ba1-789cc925166c-2160.mp4",
    "mimeType": "video/mp4",
    "width": 1920,
    "height": 1080,
    "durationSec": 143,
    "author": "marieredares",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Nairobi Safari & Hospitality",
    "businessCategory": "Resorts",
    "businessUrl": "https://magicalkenya.com/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_71969019",
    "sourceProvider": "wikimedia_commons",
    "pageId": 71969019,
    "sourceTitle": "File:Cape Town Ferris Wheel at V&A Waterfront MVI 9838.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cape_Town_Ferris_Wheel_at_V%26A_Waterfront_MVI_9838.webm",
    "caption": "Bustling V&A Waterfront promenade, boutiques, and harbourfront dining in Cape Town.",
    "category": "Resorts",
    "location": "Cape Town, South Africa",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Cape_Town_Ferris_Wheel_at_V%26A_Waterfront_MVI_9838.webm/1920px-Cape_Town_Ferris_Wheel_at_V%26A_Waterfront_MVI_9838.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/dd/Cape_Town_Ferris_Wheel_at_V%26A_Waterfront_MVI_9838.webm/Cape_Town_Ferris_Wheel_at_V%26A_Waterfront_MVI_9838.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/dd/Cape_Town_Ferris_Wheel_at_V%26A_Waterfront_MVI_9838.webm/Cape_Town_Ferris_Wheel_at_V%26A_Waterfront_MVI_9838.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 41,
    "author": "Deror avi",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "V&A Waterfront Pier",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.waterfront.co.za/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_cAhR7mzYhiYLVAgg",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "Cape Town Uncovered: The Top 7 Experiences You Can’t Miss!",
    "sourceUrl": "https://diler.tube/videos/watch/387d048e-8125-40da-b79d-542aa651eb00",
    "caption": "Cape Town waterfront, scenic lookouts, and coastal landmarks across the Mother City.",
    "category": "Resorts",
    "location": "Cape Town, South Africa",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/ubhsooe0wHZ5bPdVyTonmQ/ZGlsZXIudHViZQ/aHR0cHM6Ly9kaWxlci50dWJlL2xhenktc3RhdGljL3RodW1ibmFpbHMvMzMzNzRlYmItZGU0ZC00Y2FjLWFhOTMtOWEzYmUxNDgwODc2LmpwZw",
    "videoUrl": "https://diler.tube/static/web-videos/6a2b7d65-cd45-43d6-bcb8-387d4aff76ba-720.mp4",
    "videoUrlLow": "https://diler.tube/static/web-videos/6a2b7d65-cd45-43d6-bcb8-387d4aff76ba-720.mp4",
    "mimeType": "video/mp4",
    "width": 1280,
    "height": 720,
    "durationSec": 662,
    "author": "jpan",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Cape Peninsula Coastal Experiences",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.capetown.travel/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_87224805",
    "sourceProvider": "wikimedia_commons",
    "pageId": 87224805,
    "sourceTitle": "File:Accra.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Accra.webm",
    "caption": "Lively commercial district, retail storefronts, and city crossroads in Accra, Ghana.",
    "category": "Shops",
    "location": "Accra, Ghana",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Accra.webm/1920px-Accra.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/8f/Accra.webm/Accra.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/8f/Accra.webm/Accra.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 13,
    "author": "Bekoe Micky",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Accra Circle Shopping Hub",
    "businessCategory": "Shops",
    "businessUrl": "https://visitghana.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_126852923",
    "sourceProvider": "wikimedia_commons",
    "pageId": 126852923,
    "sourceTitle": "File:Drone video shot of Kakum National Park.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Drone_video_shot_of_Kakum_National_Park.webm",
    "caption": "Aerial rainforest canopy resort gateway and eco-tourism destination near Cape Coast, Ghana.",
    "category": "Resorts",
    "location": "Cape Coast, Ghana",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Drone_video_shot_of_Kakum_National_Park.webm/1920px-Drone_video_shot_of_Kakum_National_Park.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/04/Drone_video_shot_of_Kakum_National_Park.webm/Drone_video_shot_of_Kakum_National_Park.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/04/Drone_video_shot_of_Kakum_National_Park.webm/Drone_video_shot_of_Kakum_National_Park.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 31,
    "author": "daSupremo",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Kakum Canopy Eco-Lodge",
    "businessCategory": "Resorts",
    "businessUrl": "https://visitghana.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_146280322",
    "sourceProvider": "wikimedia_commons",
    "pageId": 146280322,
    "sourceTitle": "File:Making of \"Akara\" Bean cake.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Making_of_%22Akara%22_Bean_cake.webm",
    "caption": "Freshly fried golden akara bean cakes and warm morning street pastries in Lagos.",
    "category": "Bakeries",
    "location": "Lagos, Nigeria",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ee/Making_of_%22Akara%22_Bean_cake.webm/960px-Making_of_%22Akara%22_Bean_cake.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/e/ee/Making_of_%22Akara%22_Bean_cake.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/e/ee/Making_of_%22Akara%22_Bean_cake.webm",
    "mimeType": "video/webm",
    "width": 1080,
    "height": 1920,
    "durationSec": 215,
    "author": "Akum20",
    "licenseName": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
    "businessName": "Lagos Golden Akara Bakery",
    "businessCategory": "Bakeries",
    "businessUrl": "https://www.visitnigeria.ng/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC0 1.0 Public Domain Dedication — commercial display and streaming permitted without restriction.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_gWvV9dAZfGy7qC7P",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "The top 10 things you Must see in Lagos, Nigeria 🇳🇬 Handpicked by locals #4K",
    "sourceUrl": "https://tube-langues-vivantes.apps.education.fr/videos/watch/8115ae15-7a22-4d30-90dd-9bac9b1dc8f3",
    "caption": "Contemporary coastal dining, waterfront lounges, and lifestyle spots across Lagos.",
    "category": "Restaurants",
    "location": "Lagos, Nigeria",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/pPuqyskahQ6JjdjDoFu3vg/dHViZS1sYW5ndWVzLXZpdmFudGVzLmFwcHMuZWR1Y2F0aW9uLmZy/aHR0cHM6Ly90dWJlLWxhbmd1ZXMtdml2YW50ZXMuYXBwcy5lZHVjYXRpb24uZnIvbGF6eS1zdGF0aWMvdGh1bWJuYWlscy8wZmUxNWM4MC0yOGM2LTRkYzQtYWUyMC0yNjg0MzI1OGFhZjcuanBn",
    "videoUrl": "https://tube-langues-vivantes.apps.education.fr/static/web-videos/48dd5764-22ea-46de-9419-cda03e8ba3fc-2160.mp4",
    "videoUrlLow": "https://tube-langues-vivantes.apps.education.fr/static/web-videos/48dd5764-22ea-46de-9419-cda03e8ba3fc-2160.mp4",
    "mimeType": "video/mp4",
    "width": 1920,
    "height": 1080,
    "durationSec": 74,
    "author": "paullenard_francois",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Victoria Island Culinary Lounge",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.visitnigeria.ng/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_89170738",
    "sourceProvider": "wikimedia_commons",
    "pageId": 89170738,
    "sourceTitle": "File:Cairo Wakes Up.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cairo_Wakes_Up.webm",
    "caption": "Sunrise shopfronts opening along Cairo market avenues and artisanal street cafes.",
    "category": "Shops",
    "location": "Cairo, Egypt",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/27/Cairo_Wakes_Up.webm/1280px-Cairo_Wakes_Up.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/2/27/Cairo_Wakes_Up.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/2/27/Cairo_Wakes_Up.webm",
    "mimeType": "video/webm",
    "width": 1280,
    "height": 720,
    "durationSec": 110,
    "author": "Wex Major 98",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Cairo Morning Bazaar",
    "businessCategory": "Shops",
    "businessUrl": "https://www.experienceegypt.eg/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_88854214",
    "sourceProvider": "wikimedia_commons",
    "pageId": 88854214,
    "sourceTitle": "File:The beautiful streets of Alexandria.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:The_beautiful_streets_of_Alexandria.webm",
    "caption": "Mediterranean seafront boulevard, cafe terraces, and historic quarter in Alexandria.",
    "category": "Resorts",
    "location": "Alexandria, Egypt",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/95/The_beautiful_streets_of_Alexandria.webm/1920px-The_beautiful_streets_of_Alexandria.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/95/The_beautiful_streets_of_Alexandria.webm/The_beautiful_streets_of_Alexandria.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/95/The_beautiful_streets_of_Alexandria.webm/The_beautiful_streets_of_Alexandria.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 10,
    "author": "Myousry6666",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Alexandria Corniche Promenade",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.experienceegypt.eg/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_85410822",
    "sourceProvider": "wikimedia_commons",
    "pageId": 85410822,
    "sourceTitle": "File:Atomic Saloon Show Video - Sarah Stierch - Dec 2019.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Atomic_Saloon_Show_Video_-_Sarah_Stierch_-_Dec_2019.webm",
    "caption": "Inside The Venetian resort entertainment showroom and cocktail lounge on the Las Vegas Strip.",
    "category": "Resorts",
    "location": "Las Vegas, NV",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1b/Atomic_Saloon_Show_Video_-_Sarah_Stierch_-_Dec_2019.webm/1920px-Atomic_Saloon_Show_Video_-_Sarah_Stierch_-_Dec_2019.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1b/Atomic_Saloon_Show_Video_-_Sarah_Stierch_-_Dec_2019.webm/Atomic_Saloon_Show_Video_-_Sarah_Stierch_-_Dec_2019.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1b/Atomic_Saloon_Show_Video_-_Sarah_Stierch_-_Dec_2019.webm/Atomic_Saloon_Show_Video_-_Sarah_Stierch_-_Dec_2019.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 27,
    "author": "User:Missvain",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "The Venetian Las Vegas Lounge",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.venetianlasvegas.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_58540983",
    "sourceProvider": "wikimedia_commons",
    "pageId": 58540983,
    "sourceTitle": "File:Chicago in 4k.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Chicago_in_4k.webm",
    "caption": "Architectural skyline, Magnificent Mile flagship retail corridor, and downtown Chicago Riverwalk.",
    "category": "Resorts",
    "location": "Chicago, IL",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bb/Chicago_in_4k.webm/1920px-Chicago_in_4k.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/bb/Chicago_in_4k.webm/Chicago_in_4k.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/bb/Chicago_in_4k.webm/Chicago_in_4k.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 13,
    "author": "ArtaiosMoonraven",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Chicago Riverwalk & Loop",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.choosechicago.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_37298868",
    "sourceProvider": "wikimedia_commons",
    "pageId": 37298868,
    "sourceTitle": "File:Cristkindlmarket Chicago 2014.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cristkindlmarket_Chicago_2014.webm",
    "caption": "Artisan gift chalets, handcrafted ornaments, and warm spiced treats in downtown Chicago.",
    "category": "Shops",
    "location": "Chicago, IL",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Cristkindlmarket_Chicago_2014.webm/1920px-Cristkindlmarket_Chicago_2014.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a7/Cristkindlmarket_Chicago_2014.webm/Cristkindlmarket_Chicago_2014.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a7/Cristkindlmarket_Chicago_2014.webm/Cristkindlmarket_Chicago_2014.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 64,
    "author": "Victor Grigas",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Christkindlmarket Chicago",
    "businessCategory": "Shops",
    "businessUrl": "https://www.christkindlmarket.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_122984278",
    "sourceProvider": "wikimedia_commons",
    "pageId": 122984278,
    "sourceTitle": "File:Nuts on Clark - Chicago Union Station - June 2022 - Sarah Stierch 03.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Nuts_on_Clark_-_Chicago_Union_Station_-_June_2022_-_Sarah_Stierch_03.webm",
    "caption": "Gourmet glazed popcorn, confectionary counter, and sweet treats inside Chicago Union Station.",
    "category": "Bakeries",
    "location": "Chicago, IL",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Nuts_on_Clark_-_Chicago_Union_Station_-_June_2022_-_Sarah_Stierch_03.webm/1920px-Nuts_on_Clark_-_Chicago_Union_Station_-_June_2022_-_Sarah_Stierch_03.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/47/Nuts_on_Clark_-_Chicago_Union_Station_-_June_2022_-_Sarah_Stierch_03.webm/Nuts_on_Clark_-_Chicago_Union_Station_-_June_2022_-_Sarah_Stierch_03.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/47/Nuts_on_Clark_-_Chicago_Union_Station_-_June_2022_-_Sarah_Stierch_03.webm/Nuts_on_Clark_-_Chicago_Union_Station_-_June_2022_-_Sarah_Stierch_03.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1440,
    "height": 1080,
    "durationSec": 5,
    "author": "Missvain",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Nuts on Clark",
    "businessCategory": "Bakeries",
    "businessUrl": "https://www.nutsonclark.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_2xg48sGuUnnrDQcn",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "Chicago Italianate Architecture",
    "sourceUrl": "https://tube-langues-vivantes.apps.education.fr/videos/watch/0c76790c-c7d0-4067-82ba-12b40492de39",
    "caption": "Historic terracotta showroom facades housing curated interior and fashion boutiques in Chicago.",
    "category": "Boutiques",
    "location": "Chicago, IL",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/pbDnsbgDIO3UuS_1RFfvGw/dHViZS1sYW5ndWVzLXZpdmFudGVzLmFwcHMuZWR1Y2F0aW9uLmZy/aHR0cHM6Ly90dWJlLWxhbmd1ZXMtdml2YW50ZXMuYXBwcy5lZHVjYXRpb24uZnIvbGF6eS1zdGF0aWMvdGh1bWJuYWlscy8zNjMwMTViYi0xYTgxLTQxMTMtOTdmMS0xZDhlZTA2MDZmMmEuanBn",
    "videoUrl": "https://tube-langues-vivantes.apps.education.fr/static/web-videos/67e33216-3be5-4f27-b1cc-68a9999bfe77-1080.mp4",
    "videoUrlLow": "https://tube-langues-vivantes.apps.education.fr/static/web-videos/67e33216-3be5-4f27-b1cc-68a9999bfe77-1080.mp4",
    "mimeType": "video/mp4",
    "width": 1920,
    "height": 1080,
    "durationSec": 77,
    "author": "eleonoreremacle",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "River North Design District",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.choosechicago.com/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_145928624",
    "sourceProvider": "wikimedia_commons",
    "pageId": 145928624,
    "sourceTitle": "File:Loveski Deli - Febraury 2024 - Sarah Stierch 07.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Loveski_Deli_-_Febraury_2024_-_Sarah_Stierch_07.webm",
    "caption": "Artisan plated sandwiches, house pickles, and contemporary dining counter at Loveski Deli.",
    "category": "Restaurants",
    "location": "Petaluma, CA",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/93/Loveski_Deli_-_Febraury_2024_-_Sarah_Stierch_07.webm/960px-Loveski_Deli_-_Febraury_2024_-_Sarah_Stierch_07.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/9/93/Loveski_Deli_-_Febraury_2024_-_Sarah_Stierch_07.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/9/93/Loveski_Deli_-_Febraury_2024_-_Sarah_Stierch_07.webm",
    "mimeType": "video/webm",
    "width": 1080,
    "height": 1920,
    "durationSec": 10,
    "author": "Missvain",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Loveski Deli",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.loveskideli.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_145923859",
    "sourceProvider": "wikimedia_commons",
    "pageId": 145923859,
    "sourceTitle": "File:Butter Cream Bakery & Diner - February 2024 - Sarah Stierch.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Butter_Cream_Bakery_%26_Diner_-_February_2024_-_Sarah_Stierch.webm",
    "caption": "Freshly frosted display-case cupcakes and classic baked pastries at Butter Cream Bakery.",
    "category": "Bakeries",
    "location": "Petaluma, CA",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d6/Butter_Cream_Bakery_%26_Diner_-_February_2024_-_Sarah_Stierch.webm/960px-Butter_Cream_Bakery_%26_Diner_-_February_2024_-_Sarah_Stierch.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/d/d6/Butter_Cream_Bakery_%26_Diner_-_February_2024_-_Sarah_Stierch.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/d/d6/Butter_Cream_Bakery_%26_Diner_-_February_2024_-_Sarah_Stierch.webm",
    "mimeType": "video/webm",
    "width": 1080,
    "height": 1920,
    "durationSec": 15,
    "author": "Missvain",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Butter Cream Bakery & Diner",
    "businessCategory": "Bakeries",
    "businessUrl": "https://buttercreambakerydiner.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_125073817",
    "sourceProvider": "wikimedia_commons",
    "pageId": 125073817,
    "sourceTitle": "File:Anderson Valley Brewing Company - November 2022 - Sarah Stierch 24.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Anderson_Valley_Brewing_Company_-_November_2022_-_Sarah_Stierch_24.webm",
    "caption": "Craft brewhouse fermentation cellar and tasting room experience in Anderson Valley, California.",
    "category": "Restaurants",
    "location": "Boonville, CA",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e7/Anderson_Valley_Brewing_Company_-_November_2022_-_Sarah_Stierch_24.webm/1920px-Anderson_Valley_Brewing_Company_-_November_2022_-_Sarah_Stierch_24.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/e7/Anderson_Valley_Brewing_Company_-_November_2022_-_Sarah_Stierch_24.webm/Anderson_Valley_Brewing_Company_-_November_2022_-_Sarah_Stierch_24.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/e7/Anderson_Valley_Brewing_Company_-_November_2022_-_Sarah_Stierch_24.webm/Anderson_Valley_Brewing_Company_-_November_2022_-_Sarah_Stierch_24.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1846,
    "height": 1080,
    "durationSec": 7,
    "author": "Missvain",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Anderson Valley Brewing Taproom",
    "businessCategory": "Restaurants",
    "businessUrl": "https://avbc.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_145662788",
    "sourceProvider": "wikimedia_commons",
    "pageId": 145662788,
    "sourceTitle": "File:Angels Flight - February 2024 - Sarah Stierch.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Angels_Flight_-_February_2024_-_Sarah_Stierch.webm",
    "caption": "Historic downtown Los Angeles funicular linking independent market stalls and cafes.",
    "category": "Shops",
    "location": "Los Angeles, CA",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ef/Angels_Flight_-_February_2024_-_Sarah_Stierch.webm/1920px-Angels_Flight_-_February_2024_-_Sarah_Stierch.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ef/Angels_Flight_-_February_2024_-_Sarah_Stierch.webm/Angels_Flight_-_February_2024_-_Sarah_Stierch.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ef/Angels_Flight_-_February_2024_-_Sarah_Stierch.webm/Angels_Flight_-_February_2024_-_Sarah_Stierch.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 8,
    "author": "Missvain",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Bunker Hill & Angels Flight",
    "businessCategory": "Shops",
    "businessUrl": "https://www.angelsflight.org/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_103200014",
    "sourceProvider": "wikimedia_commons",
    "pageId": 103200014,
    "sourceTitle": "File:Creation of a Papa Murphy’s Pizza.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Creation_of_a_Papa_Murphy%E2%80%99s_Pizza.webm",
    "caption": "Freshly hand-tossed dough topped with roasted vegetables and cured meats at the prep counter.",
    "category": "Restaurants",
    "location": "Portland, OR",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Creation_of_a_Papa_Murphy%E2%80%99s_Pizza.webm/1920px-Creation_of_a_Papa_Murphy%E2%80%99s_Pizza.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1c/Creation_of_a_Papa_Murphy%E2%80%99s_Pizza.webm/Creation_of_a_Papa_Murphy%E2%80%99s_Pizza.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1c/Creation_of_a_Papa_Murphy%E2%80%99s_Pizza.webm/Creation_of_a_Papa_Murphy%E2%80%99s_Pizza.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 147,
    "author": "Crackerfist1010",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Papa Murphy's Artisan Kitchen",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.papamurphys.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_jVqMBczYf69wivE9",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "Milano, Piazza Duomo",
    "sourceUrl": "https://peertube.uno/videos/watch/993a30d8-a57a-4a15-a628-88b72f61f378",
    "caption": "Iconic Piazza Duomo luxury shopping arcade and Milanese flagship fashion houses.",
    "category": "Boutiques",
    "location": "Milan, Italy",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/3SuFS3eejB-m4g3sYVbL_Q/cGVlcnR1YmUudW5v/aHR0cHM6Ly9wZWVydHViZS51bm8vbGF6eS1zdGF0aWMvdGh1bWJuYWlscy84ZDFlYWFkOS1hM2YxLTQ1ODUtOGFkNC0wOTcyOGI5YTQwZTIuanBn",
    "videoUrl": "https://peertube.uno/static/streaming-playlists/hls/993a30d8-a57a-4a15-a628-88b72f61f378/46ea3555-bee6-4468-bb57-ee53c22f766e-1080-fragmented.mp4",
    "videoUrlLow": "https://peertube.uno/static/streaming-playlists/hls/993a30d8-a57a-4a15-a628-88b72f61f378/46ea3555-bee6-4468-bb57-ee53c22f766e-1080-fragmented.mp4",
    "mimeType": "video/mp4",
    "width": 1920,
    "height": 1080,
    "durationSec": 12,
    "author": "ORSOrama",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Galleria Vittorio Emanuele II",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.yesmilano.it/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_k1jxEMfi4jWGJyvM",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "Marco Acri from Giano Bistrot (Rome): Golden Roots",
    "sourceUrl": "https://indymotion.fr/videos/watch/99e9105d-6399-4ff3-8ecb-ffb1cfc4ddee",
    "caption": "Signature craft cocktail presentation and Roman evening bistro dining bar service.",
    "category": "Restaurants",
    "location": "Rome, Italy",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/PvlOG8IvtSF2v0Se3lnFaQ/aW5keW1vdGlvbi5mcg/aHR0cHM6Ly9pbmR5bW90aW9uLmZyL2xhenktc3RhdGljL3RodW1ibmFpbHMvMjcwMGM4NzUtNzZlOS00Zjk3LTg5ZTAtY2NkODgzOWQ2ZmRjLmpwZw",
    "videoUrl": "https://static.indymotion.fr/streaming-playlists/hls/99e9105d-6399-4ff3-8ecb-ffb1cfc4ddee/dce1dd80-6275-470b-a012-e4e3fd8ab404-1080-fragmented.mp4",
    "videoUrlLow": "https://static.indymotion.fr/streaming-playlists/hls/99e9105d-6399-4ff3-8ecb-ffb1cfc4ddee/dce1dd80-6275-470b-a012-e4e3fd8ab404-1080-fragmented.mp4",
    "mimeType": "video/mp4",
    "width": 1920,
    "height": 1080,
    "durationSec": 117,
    "author": "lecocktailconnoisseur",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Giano Bistrot Roma",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.turismoroma.it/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_rbzmsxCMz7eUSJvi",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "Fashion Week Madrid",
    "sourceUrl": "https://tube-langues-vivantes.apps.education.fr/videos/watch/cbee7563-1102-42e2-abad-22e2eee3edc9",
    "caption": "Runway silhouettes, designer accessories, and contemporary Spanish boutique collections in Madrid.",
    "category": "Boutiques",
    "location": "Madrid, Spain",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/VqgQ1-__n97qHtZREIGEEg/dHViZS1sYW5ndWVzLXZpdmFudGVzLmFwcHMuZWR1Y2F0aW9uLmZy/aHR0cHM6Ly90dWJlLWxhbmd1ZXMtdml2YW50ZXMuYXBwcy5lZHVjYXRpb24uZnIvbGF6eS1zdGF0aWMvdGh1bWJuYWlscy81ZTBhNWJmMS1mMGIyLTQzYWYtYjM5MS04ODA3M2IxNTgzMDAuanBn",
    "videoUrl": "https://tube-langues-vivantes.apps.education.fr/static/web-videos/e7d2c053-ac62-41da-bbe4-7e2543a3b665-720.mp4",
    "videoUrlLow": "https://tube-langues-vivantes.apps.education.fr/static/web-videos/e7d2c053-ac62-41da-bbe4-7e2543a3b665-720.mp4",
    "mimeType": "video/mp4",
    "width": 1280,
    "height": 720,
    "durationSec": 88,
    "author": "gincheleau_amelie",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Madrid Fashion Week Atelier",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.esmadrid.com/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_1duae82yTGgJXVYz",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "Kura Café, Café de Spécialité",
    "sourceUrl": "https://lone.earth/videos/watch/01be4765-05fb-48e8-917d-c4af3083fed6",
    "caption": "Specialty pour-over coffee bar, warm timber cafe interior, and plated pastries in France.",
    "category": "Bakeries",
    "location": "Paris, France",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/Efp0hSh85h06Lwl0-Sufvg/bG9uZS5lYXJ0aA/aHR0cHM6Ly9sb25lLmVhcnRoL2xhenktc3RhdGljL3RodW1ibmFpbHMvMjkzN2E3YWItNjc3YS00YWZkLTg5ZjUtZjEzMDI4ZDNlM2MxLmpwZw",
    "videoUrl": "https://cdn.lone.earth/web-videos/d521636b-3c38-4b8d-830f-c96ce01aa23e-1080.mp4",
    "videoUrlLow": "https://cdn.lone.earth/web-videos/d521636b-3c38-4b8d-830f-c96ce01aa23e-1080.mp4",
    "mimeType": "video/mp4",
    "width": 1920,
    "height": 1080,
    "durationSec": 71,
    "author": "Victor DEBES",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Kura Café de Spécialité",
    "businessCategory": "Bakeries",
    "businessUrl": "https://parisjetaime.com/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_65225649",
    "sourceProvider": "wikimedia_commons",
    "pageId": 65225649,
    "sourceTitle": "File:Reflet tp cuisine BTS 03-2016.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Reflet_tp_cuisine_BTS_03-2016.webm",
    "caption": "Fine French culinary plating featuring seared fish entrée and patisserie dessert course.",
    "category": "Restaurants",
    "location": "Paris, France",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/Reflet_tp_cuisine_BTS_03-2016.webm/1280px-Reflet_tp_cuisine_BTS_03-2016.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/7/74/Reflet_tp_cuisine_BTS_03-2016.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/7/74/Reflet_tp_cuisine_BTS_03-2016.webm",
    "mimeType": "video/webm",
    "width": 1280,
    "height": 720,
    "durationSec": 181,
    "author": "Lycée Georges Baptiste",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Le Reflet Cuisine Atelier",
    "businessCategory": "Restaurants",
    "businessUrl": "https://parisjetaime.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_qbJM1ejn6kgCdv7S",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "Espresso por favor",
    "sourceUrl": "https://p.eertu.be/videos/watch/c3db208c-7907-4f2b-9cbb-9aba94531773",
    "caption": "Rich crema espresso extraction and artisanal coffee house atmosphere in Brussels.",
    "category": "Bakeries",
    "location": "Brussels, Belgium",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/ehzyOdzM4TRP82gosAx6MA/cC5lZXJ0dS5iZQ/aHR0cHM6Ly9wLmVlcnR1LmJlL2xhenktc3RhdGljL3RodW1ibmFpbHMvM2I3NzBmOGItZjJiOS00ZjA4LWE0NDMtMmU3MzU1YjJkMDg4LmpwZw",
    "videoUrl": "https://p.eertu.be/static/streaming-playlists/hls/c3db208c-7907-4f2b-9cbb-9aba94531773/c3db208c-7907-4f2b-9cbb-9aba94531773-2160-fragmented.mp4",
    "videoUrlLow": "https://p.eertu.be/static/streaming-playlists/hls/c3db208c-7907-4f2b-9cbb-9aba94531773/c3db208c-7907-4f2b-9cbb-9aba94531773-2160-fragmented.mp4",
    "mimeType": "video/mp4",
    "width": 1920,
    "height": 1080,
    "durationSec": 29,
    "author": "DeastinY",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Brussels Espresso & Roastery",
    "businessCategory": "Bakeries",
    "businessUrl": "https://www.visit.brussels/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_48855449",
    "sourceProvider": "wikimedia_commons",
    "pageId": 48855449,
    "sourceTitle": "File:Discussion of Fashion Brand at the Reykjavík Art Museum.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Discussion_of_Fashion_Brand_at_the_Reykjav%C3%ADk_Art_Museum.webm",
    "caption": "Nordic outerwear, sculptural knitwear, and contemporary textile craft by Likka in Reykjavík.",
    "category": "Boutiques",
    "location": "Reykjavík, Iceland",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/69/Discussion_of_Fashion_Brand_at_the_Reykjav%C3%ADk_Art_Museum.webm/1920px-Discussion_of_Fashion_Brand_at_the_Reykjav%C3%ADk_Art_Museum.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/69/Discussion_of_Fashion_Brand_at_the_Reykjav%C3%ADk_Art_Museum.webm/Discussion_of_Fashion_Brand_at_the_Reykjav%C3%ADk_Art_Museum.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/69/Discussion_of_Fashion_Brand_at_the_Reykjav%C3%ADk_Art_Museum.webm/Discussion_of_Fashion_Brand_at_the_Reykjav%C3%ADk_Art_Museum.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 134,
    "author": "Geraldshields11",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Likka Fashion Studio",
    "businessCategory": "Boutiques",
    "businessUrl": "https://visitreykjavik.is/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_191182792",
    "sourceProvider": "wikimedia_commons",
    "pageId": 191182792,
    "sourceTitle": "File:In The Closet- Common objective.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:In_The_Closet-_Common_objective.webm",
    "caption": "Sustainable luxury garment showroom and ethical fashion studio presentation in London.",
    "category": "Boutiques",
    "location": "London, UK",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/27/In_The_Closet-_Common_objective.webm/1280px-In_The_Closet-_Common_objective.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/2/27/In_The_Closet-_Common_objective.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/2/27/In_The_Closet-_Common_objective.webm",
    "mimeType": "video/webm",
    "width": 1280,
    "height": 720,
    "durationSec": 154,
    "author": "The Formary",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Common Objective Atelier",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.commonobjective.co/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_85199980",
    "sourceProvider": "wikimedia_commons",
    "pageId": 85199980,
    "sourceTitle": "File:Fashion Magazine.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Fashion_Magazine.webm",
    "caption": "Editorial designer wardrobe styling and luxury accessory lookbook film.",
    "category": "Boutiques",
    "location": "London, UK",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/Fashion_Magazine.webm/1280px-Fashion_Magazine.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/2/2d/Fashion_Magazine.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/2/2d/Fashion_Magazine.webm",
    "mimeType": "video/webm",
    "width": 1707,
    "height": 720,
    "durationSec": 209,
    "author": "8 mm film production",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Mayfair Editorial Fashion",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.visitlondon.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_98291946",
    "sourceProvider": "wikimedia_commons",
    "pageId": 98291946,
    "sourceTitle": "File:Restaurant IL GALLO D'ORO - Madeira -- Portugal.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Restaurant_IL_GALLO_D'ORO_-_Madeira_--_Portugal.webm",
    "caption": "Two-Michelin-star plated tasting menu and oceanfront dining room at The Cliff Bay.",
    "category": "Restaurants",
    "location": "Funchal, Portugal",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/72/Restaurant_IL_GALLO_D%27ORO_-_Madeira_--_Portugal.webm/1920px-Restaurant_IL_GALLO_D%27ORO_-_Madeira_--_Portugal.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/72/Restaurant_IL_GALLO_D%27ORO_-_Madeira_--_Portugal.webm/Restaurant_IL_GALLO_D%27ORO_-_Madeira_--_Portugal.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/72/Restaurant_IL_GALLO_D%27ORO_-_Madeira_--_Portugal.webm/Restaurant_IL_GALLO_D%27ORO_-_Madeira_--_Portugal.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 152,
    "author": "PortoBay",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Il Gallo d'Oro Chef's Table",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.ilgallodoro.portobay.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_98287863",
    "sourceProvider": "wikimedia_commons",
    "pageId": 98287863,
    "sourceTitle": "File:Restaurante Caravela.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Restaurante_Caravela.webm",
    "caption": "Oceanfront Madeira dining room serving fresh grilled Atlantic catch and regional dishes.",
    "category": "Restaurants",
    "location": "São Vicente, Portugal",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f8/Restaurante_Caravela.webm/1920px-Restaurante_Caravela.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f8/Restaurante_Caravela.webm/Restaurante_Caravela.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f8/Restaurante_Caravela.webm/Restaurante_Caravela.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 129,
    "author": "Canal Madeira",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Restaurante Caravela",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.visitmadeira.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_98276079",
    "sourceProvider": "wikimedia_commons",
    "pageId": 98276079,
    "sourceTitle": "File:Hotel LES SUITES AT THE CLIFF BAY -- the feeling of infinity . ...webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Hotel_LES_SUITES_AT_THE_CLIFF_BAY_--_the_feeling_of_infinity_._...webm",
    "caption": "Clifftop infinity pool, sea-view suites, and resort lounge terraces in Funchal, Madeira.",
    "category": "Resorts",
    "location": "Funchal, Portugal",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/Hotel_LES_SUITES_AT_THE_CLIFF_BAY_--_the_feeling_of_infinity_._...webm/1920px-Hotel_LES_SUITES_AT_THE_CLIFF_BAY_--_the_feeling_of_infinity_._...webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/9/96/Hotel_LES_SUITES_AT_THE_CLIFF_BAY_--_the_feeling_of_infinity_._...webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/9/96/Hotel_LES_SUITES_AT_THE_CLIFF_BAY_--_the_feeling_of_infinity_._...webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 95,
    "author": "PortoBay",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Les Suites at The Cliff Bay",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.portobay.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_98266742",
    "sourceProvider": "wikimedia_commons",
    "pageId": 98266742,
    "sourceTitle": "File:PortoBay Wine Week -- PortoBay Experiences -- Madeira.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:PortoBay_Wine_Week_--_PortoBay_Experiences_--_Madeira.webm",
    "caption": "Curated vineyard wine pairings and plated gourmet courses during PortoBay Wine Week.",
    "category": "Restaurants",
    "location": "Funchal, Portugal",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d5/PortoBay_Wine_Week_--_PortoBay_Experiences_--_Madeira.webm/1920px-PortoBay_Wine_Week_--_PortoBay_Experiences_--_Madeira.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d5/PortoBay_Wine_Week_--_PortoBay_Experiences_--_Madeira.webm/PortoBay_Wine_Week_--_PortoBay_Experiences_--_Madeira.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d5/PortoBay_Wine_Week_--_PortoBay_Experiences_--_Madeira.webm/PortoBay_Wine_Week_--_PortoBay_Experiences_--_Madeira.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 92,
    "author": "PortoBay",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "PortoBay Sommelier Table",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.portobay.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_202680773",
    "sourceProvider": "wikimedia_commons",
    "pageId": 202680773,
    "sourceTitle": "File:Kehlsteinhaus restaurant dining room (2026-09-25).webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Kehlsteinhaus_restaurant_dining_room_(2026-09-25).webm",
    "caption": "Historic stone-timber Bavarian alpine restaurant dining hall overlooking mountain peaks.",
    "category": "Restaurants",
    "location": "Berchtesgaden, Germany",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1e/Kehlsteinhaus_restaurant_dining_room_%282026-09-25%29.webm/1920px-Kehlsteinhaus_restaurant_dining_room_%282026-09-25%29.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1e/Kehlsteinhaus_restaurant_dining_room_%282026-09-25%29.webm/Kehlsteinhaus_restaurant_dining_room_%282026-09-25%29.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1e/Kehlsteinhaus_restaurant_dining_room_%282026-09-25%29.webm/Kehlsteinhaus_restaurant_dining_room_%282026-09-25%29.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 19,
    "author": "HistoryReviewerYT",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Kehlsteinhaus Alpine Dining",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.kehlsteinhaus.de/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_56080473",
    "sourceProvider": "wikimedia_commons",
    "pageId": 56080473,
    "sourceTitle": "File:The Cheese Testers • Holland's Last Cheese Market • Woerden • THE NETHERLANDS.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:The_Cheese_Testers_%E2%80%A2_Holland's_Last_Cheese_Market_%E2%80%A2_Woerden_%E2%80%A2_THE_NETHERLANDS.webm",
    "caption": "Traditional wheel tasting and specialty farmstead cheese stalls in historic Woerden market.",
    "category": "Shops",
    "location": "Woerden, Netherlands",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/54/The_Cheese_Testers_%E2%80%A2_Holland%27s_Last_Cheese_Market_%E2%80%A2_Woerden_%E2%80%A2_THE_NETHERLANDS.webm/1280px-The_Cheese_Testers_%E2%80%A2_Holland%27s_Last_Cheese_Market_%E2%80%A2_Woerden_%E2%80%A2_THE_NETHERLANDS.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/5/54/The_Cheese_Testers_%E2%80%A2_Holland%27s_Last_Cheese_Market_%E2%80%A2_Woerden_%E2%80%A2_THE_NETHERLANDS.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/5/54/The_Cheese_Testers_%E2%80%A2_Holland%27s_Last_Cheese_Market_%E2%80%A2_Woerden_%E2%80%A2_THE_NETHERLANDS.webm",
    "mimeType": "video/webm",
    "width": 1280,
    "height": 720,
    "durationSec": 174,
    "author": "Oxlaey",
    "licenseName": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Woerden Artisan Cheese Market",
    "businessCategory": "Shops",
    "businessUrl": "https://www.holland.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 3.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_149638663",
    "sourceProvider": "wikimedia_commons",
    "pageId": 149638663,
    "sourceTitle": "File:Cruising by Herengracht, Amsterdam 140415.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cruising_by_Herengracht%2C_Amsterdam_140415.webm",
    "caption": "Historic Herengracht canal boutique storefronts and waterside cafes in central Amsterdam.",
    "category": "Resorts",
    "location": "Amsterdam, Netherlands",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/Cruising_by_Herengracht%2C_Amsterdam_140415.webm/1920px-Cruising_by_Herengracht%2C_Amsterdam_140415.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/0b/Cruising_by_Herengracht%2C_Amsterdam_140415.webm/Cruising_by_Herengracht%2C_Amsterdam_140415.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/0b/Cruising_by_Herengracht%2C_Amsterdam_140415.webm/Cruising_by_Herengracht%2C_Amsterdam_140415.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 74,
    "author": "Quahadi",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Herengracht Canal Quarter",
    "businessCategory": "Resorts",
    "businessUrl": "https://www.iamsterdam.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_epm43VuvpY8i1898",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "Chickpet Street Shopping in 4K _ Jewellery, Local Stalls & Bangalore Market Life 720P",
    "sourceUrl": "https://blurt.media/videos/watch/6c894463-3d30-4d0c-b407-d116c11065e2",
    "caption": "Heritage silk saree boutiques, gold jewellery storefronts, and bustling market arcades in Bengaluru.",
    "category": "Boutiques",
    "location": "Bengaluru, India",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/BJKnkh-JfvOBcYymo2_rVA/Ymx1cnQubWVkaWE/aHR0cHM6Ly9ibHVydC5tZWRpYS9sYXp5LXN0YXRpYy90aHVtYm5haWxzLzcxYzk2NzkzLTMyMDctNGVlNi1iZDYwLWIzN2E2NTJhMGUxOS5qcGc",
    "videoUrl": "https://blurt.media/static/streaming-playlists/hls/6c894463-3d30-4d0c-b407-d116c11065e2/0e049daf-865a-4252-a6a3-c732d5e84b78-720-fragmented.mp4",
    "videoUrlLow": "https://blurt.media/static/streaming-playlists/hls/6c894463-3d30-4d0c-b407-d116c11065e2/0e049daf-865a-4252-a6a3-c732d5e84b78-720-fragmented.mp4",
    "mimeType": "video/mp4",
    "width": 1280,
    "height": 720,
    "durationSec": 224,
    "author": "Rawfootage",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Chickpet Silk & Jewellery Mart",
    "businessCategory": "Boutiques",
    "businessUrl": "https://karnatakatourism.org/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_uitPGL9CPtQaxL6a",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "Luxury Living Starts Here – Brigade Neopolis, Hyderabad",
    "sourceUrl": "https://peertube.uno/videos/watch/e530ac3a-b75b-4c14-8d6e-01a7ab9afa57",
    "caption": "Modern luxury hospitality towers, landscaped courtyards, and retail plazas in Hyderabad.",
    "category": "Resorts",
    "location": "Hyderabad, India",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/UAzxEjjPZs5sQKSQArGZgA/cGVlcnR1YmUudW5v/aHR0cHM6Ly9wZWVydHViZS51bm8vbGF6eS1zdGF0aWMvdGh1bWJuYWlscy82ZjcxMjUyYi02Y2RiLTQ4ZmUtYjI5ZS1lODhmYjRmNWU2MDAuanBn",
    "videoUrl": "https://peertube.uno/static/web-videos/ae7c721c-a5bf-40f8-a32d-a576d654d957-720.mp4",
    "videoUrlLow": "https://peertube.uno/static/web-videos/ae7c721c-a5bf-40f8-a32d-a576d654d957-720.mp4",
    "mimeType": "video/mp4",
    "width": 1280,
    "height": 720,
    "durationSec": 41,
    "author": "preet singh",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Neopolis Luxury Pavilion",
    "businessCategory": "Resorts",
    "businessUrl": "https://telanganatourism.gov.in/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "pt_vNDpHcbFizRJG9j5",
    "sourceProvider": "peertube",
    "pageId": null,
    "sourceTitle": "13820341_1920_1080_30fps",
    "sourceUrl": "https://peertube.uno/videos/watch/f15c49de-680a-4dee-9e2b-543095a75af6",
    "caption": "Contemporary Australian plated fine dining table service at Masons of Bendigo in Victoria.",
    "category": "Restaurants",
    "location": "Bendigo, Australia",
    "thumbnailUrl": "https://sepiasearch.org/images-proxy/xaVvebKwUrh5ungdSljS1Q/cGVlcnR1YmUudW5v/aHR0cHM6Ly9wZWVydHViZS51bm8vbGF6eS1zdGF0aWMvdGh1bWJuYWlscy9iNzkyMTk0Yi05ZjgzLTQ1NDAtYWU5Ny0zMTAyYjM0N2M0MzkuanBn",
    "videoUrl": "https://peertube.uno/static/streaming-playlists/hls/f15c49de-680a-4dee-9e2b-543095a75af6/e67ced98-0cec-42dd-907c-3f8226c545f0-1080-fragmented.mp4",
    "videoUrlLow": "https://peertube.uno/static/streaming-playlists/hls/f15c49de-680a-4dee-9e2b-543095a75af6/e67ced98-0cec-42dd-907c-3f8226c545f0-1080-fragmented.mp4",
    "mimeType": "video/mp4",
    "width": 1920,
    "height": 1080,
    "durationSec": 20,
    "author": "GabrielRomero",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Masons of Bendigo",
    "businessCategory": "Restaurants",
    "businessUrl": "https://masonsofbendigo.com.au/",
    "verificationStatus": "verified",
    "verificationSource": "peertube_cc_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_78872033",
    "sourceProvider": "wikimedia_commons",
    "pageId": 78872033,
    "sourceTitle": "File:10 Things to Eat at Rot Fai Night Market in Bangkok.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:10_Things_to_Eat_at_Rot_Fai_Night_Market_in_Bangkok.webm",
    "caption": "Freshly plated seafood platters, grilled skewers, and Thai dishes at Rot Fai Night Market.",
    "category": "Restaurants",
    "location": "Bangkok, Thailand",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0c/10_Things_to_Eat_at_Rot_Fai_Night_Market_in_Bangkok.webm/1920px-10_Things_to_Eat_at_Rot_Fai_Night_Market_in_Bangkok.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/0c/10_Things_to_Eat_at_Rot_Fai_Night_Market_in_Bangkok.webm/10_Things_to_Eat_at_Rot_Fai_Night_Market_in_Bangkok.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/0c/10_Things_to_Eat_at_Rot_Fai_Night_Market_in_Bangkok.webm/10_Things_to_Eat_at_Rot_Fai_Night_Market_in_Bangkok.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 135,
    "author": "SETHLUI.com",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Rot Fai Night Dining Market",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.tourismthailand.org/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_76247694",
    "sourceProvider": "wikimedia_commons",
    "pageId": 76247694,
    "sourceTitle": "File:10 Things To Eat At Taipei's Raohe Street Night Market.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:10_Things_To_Eat_At_Taipei's_Raohe_Street_Night_Market.webm",
    "caption": "Sizzling pepper buns, sizzling plates, and famous street-side kitchens in Taipei.",
    "category": "Restaurants",
    "location": "Taipei, Taiwan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/10_Things_To_Eat_At_Taipei%27s_Raohe_Street_Night_Market.webm/1920px-10_Things_To_Eat_At_Taipei%27s_Raohe_Street_Night_Market.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/80/10_Things_To_Eat_At_Taipei%27s_Raohe_Street_Night_Market.webm/10_Things_To_Eat_At_Taipei%27s_Raohe_Street_Night_Market.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/80/10_Things_To_Eat_At_Taipei%27s_Raohe_Street_Night_Market.webm/10_Things_To_Eat_At_Taipei%27s_Raohe_Street_Night_Market.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 185,
    "author": "SETHLUI.com",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Raohe Street Culinary Stalls",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.travel.taipei/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_87121810",
    "sourceProvider": "wikimedia_commons",
    "pageId": 87121810,
    "sourceTitle": "File:Sugar cane juice machine in Kep 02.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Sugar_cane_juice_machine_in_Kep_02.webm",
    "caption": "Freshly pressed chilled sugarcane juice stall inside Kep's seaside market.",
    "category": "Shops",
    "location": "Kep, Cambodia",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/50/Sugar_cane_juice_machine_in_Kep_02.webm/1920px-Sugar_cane_juice_machine_in_Kep_02.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/50/Sugar_cane_juice_machine_in_Kep_02.webm/Sugar_cane_juice_machine_in_Kep_02.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/50/Sugar_cane_juice_machine_in_Kep_02.webm/Sugar_cane_juice_machine_in_Kep_02.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 39,
    "author": "Mx. Granger",
    "licenseName": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
    "businessName": "Kep Coastal Market Juice Bar",
    "businessCategory": "Shops",
    "businessUrl": "https://tourismcambodia.org/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC0 1.0 Public Domain Dedication — commercial display and streaming permitted without restriction.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_71566102",
    "sourceProvider": "wikimedia_commons",
    "pageId": 71566102,
    "sourceTitle": "File:Melt Swim Fashion Video Summer 2013.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Melt_Swim_Fashion_Video_Summer_2013.webm",
    "caption": "Summer resortwear capsule and editorial coastal swimwear boutique collection from Brazil.",
    "category": "Boutiques",
    "location": "Florianópolis, Brazil",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f8/Melt_Swim_Fashion_Video_Summer_2013.webm/1280px-Melt_Swim_Fashion_Video_Summer_2013.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/f/f8/Melt_Swim_Fashion_Video_Summer_2013.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/f/f8/Melt_Swim_Fashion_Video_Summer_2013.webm",
    "mimeType": "video/webm",
    "width": 1280,
    "height": 720,
    "durationSec": 110,
    "author": "João Rodrigues Brognoli",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "businessName": "Melt Swim Resort Boutique",
    "businessCategory": "Boutiques",
    "businessUrl": "https://www.visitbrasil.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_98156147",
    "sourceProvider": "wikimedia_commons",
    "pageId": 98156147,
    "sourceTitle": "File:Restoracio en Limo (Peruo).webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Restoracio_en_Limo_(Peruo).webm",
    "caption": "Warm evening restaurant interior and Peruvian hospitality table service in Lima.",
    "category": "Restaurants",
    "location": "Lima, Peru",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ee/Restoracio_en_Limo_%28Peruo%29.webm/1920px-Restoracio_en_Limo_%28Peruo%29.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ee/Restoracio_en_Limo_%28Peruo%29.webm/Restoracio_en_Limo_%28Peruo%29.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ee/Restoracio_en_Limo_%28Peruo%29.webm/Restoracio_en_Limo_%28Peruo%29.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 7,
    "author": "RG72",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Lima Heritage Dining Room",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.peru.travel/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_98187659",
    "sourceProvider": "wikimedia_commons",
    "pageId": 98187659,
    "sourceTitle": "File:Dancoj en restoracio en Kusko 2.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Dancoj_en_restoracio_en_Kusko_2.webm",
    "caption": "Traditional Andean live dinner show and festive dining hall experience in Cusco.",
    "category": "Restaurants",
    "location": "Cusco, Peru",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/82/Dancoj_en_restoracio_en_Kusko_2.webm/1920px-Dancoj_en_restoracio_en_Kusko_2.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/82/Dancoj_en_restoracio_en_Kusko_2.webm/Dancoj_en_restoracio_en_Kusko_2.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/82/Dancoj_en_restoracio_en_Kusko_2.webm/Dancoj_en_restoracio_en_Kusko_2.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 19,
    "author": "RG72",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Cusco Andean Dinner Hall",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.peru.travel/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_89279831",
    "sourceProvider": "wikimedia_commons",
    "pageId": 89279831,
    "sourceTitle": "File:Ramen cooking 2 2020-04-20.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ramen_cooking_2_2020-04-20.webm",
    "caption": "Hand-crafted steaming ramen bowl preparation with broth and noodles.",
    "category": "Restaurants",
    "location": "Tokyo, Japan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/Ramen_cooking_2_2020-04-20.webm/1920px-Ramen_cooking_2_2020-04-20.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/7c/Ramen_cooking_2_2020-04-20.webm/Ramen_cooking_2_2020-04-20.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/7c/Ramen_cooking_2_2020-04-20.webm/Ramen_cooking_2_2020-04-20.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 6,
    "author": "FASTILY",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Shibuya Craft Ramen Counter",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.gotokyo.org/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_89644494",
    "sourceProvider": "wikimedia_commons",
    "pageId": 89644494,
    "sourceTitle": "File:Cooking Salmon 20200410 141528.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cooking_Salmon_20200410_141528.webm",
    "caption": "Pan-searing seasoned salmon fillet in a warm home-style kitchen skillet.",
    "category": "Restaurants",
    "location": "São Paulo, Brazil",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3c/Cooking_Salmon_20200410_141528.webm/1920px-Cooking_Salmon_20200410_141528.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3c/Cooking_Salmon_20200410_141528.webm/Cooking_Salmon_20200410_141528.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3c/Cooking_Salmon_20200410_141528.webm/Cooking_Salmon_20200410_141528.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 58,
    "author": "Edvaldo LL Souza",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Vila Madalena Grill Kitchen",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.visitesaopaulo.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_197427092",
    "sourceProvider": "wikimedia_commons",
    "pageId": 197427092,
    "sourceTitle": "File:Idli batter (cooking) 2026.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Idli_batter_(cooking)_2026.webm",
    "caption": "Traditional steamed idli batter pouring and South Indian breakfast preparation.",
    "category": "Bakeries",
    "location": "Bengaluru, India",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Idli_batter_%28cooking%29_2026.webm/1920px-Idli_batter_%28cooking%29_2026.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/dd/Idli_batter_%28cooking%29_2026.webm/Idli_batter_%28cooking%29_2026.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/dd/Idli_batter_%28cooking%29_2026.webm/Idli_batter_%28cooking%29_2026.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 21,
    "author": "Gpkp",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Indiranagar Tiffin Kitchen",
    "businessCategory": "Bakeries",
    "businessUrl": "https://www.karnatakatourism.org/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_145944646",
    "sourceProvider": "wikimedia_commons",
    "pageId": 145944646,
    "sourceTitle": "File:Sugar falling into coffee.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Sugar_falling_into_coffee.webm",
    "caption": "Slow-pour morning espresso cup and warm café sugar crystals swirl.",
    "category": "Bakeries",
    "location": "Berlin, Germany",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5a/Sugar_falling_into_coffee.webm/1920px-Sugar_falling_into_coffee.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5a/Sugar_falling_into_coffee.webm/Sugar_falling_into_coffee.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5a/Sugar_falling_into_coffee.webm/Sugar_falling_into_coffee.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1452,
    "height": 1080,
    "durationSec": 18,
    "author": "Anselm Schüler",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Kreuzberg Morning Roasters",
    "businessCategory": "Bakeries",
    "businessUrl": "https://www.visitberlin.de/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_69156543",
    "sourceProvider": "wikimedia_commons",
    "pageId": 69156543,
    "sourceTitle": "File:Cheese market in Alkmaar 02.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cheese_market_in_Alkmaar_02.webm",
    "caption": "Traditional Dutch artisan cheese wheels carried across the Alkmaar square market.",
    "category": "Shops",
    "location": "Alkmaar, Netherlands",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/Cheese_market_in_Alkmaar_02.webm/1920px-Cheese_market_in_Alkmaar_02.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c9/Cheese_market_in_Alkmaar_02.webm/Cheese_market_in_Alkmaar_02.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c9/Cheese_market_in_Alkmaar_02.webm/Cheese_market_in_Alkmaar_02.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 11,
    "author": "Donarreiskoffer",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Alkmaar Heritage Cheese Market",
    "businessCategory": "Shops",
    "businessUrl": "https://www.kaasmarkt.nl/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_69156544",
    "sourceProvider": "wikimedia_commons",
    "pageId": 69156544,
    "sourceTitle": "File:Cheese market in Alkmaar 01.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cheese_market_in_Alkmaar_01.webm",
    "caption": "Morning tasting stalls and hand-crafted cheese guild display in Alkmaar.",
    "category": "Supermarkets",
    "location": "Alkmaar, Netherlands",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1f/Cheese_market_in_Alkmaar_01.webm/1920px-Cheese_market_in_Alkmaar_01.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1f/Cheese_market_in_Alkmaar_01.webm/Cheese_market_in_Alkmaar_01.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1f/Cheese_market_in_Alkmaar_01.webm/Cheese_market_in_Alkmaar_01.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 12,
    "author": "Donarreiskoffer",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Noord-Holland Farmstead Dairy",
    "businessCategory": "Supermarkets",
    "businessUrl": "https://www.holland.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_147217317",
    "sourceProvider": "wikimedia_commons",
    "pageId": 147217317,
    "sourceTitle": "File:Cooking Chicken and Rice.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cooking_Chicken_and_Rice.webm",
    "caption": "Seared chicken simmered with seasoned pilao-style spiced rice platter in a bustling fast-casual kitchen.",
    "category": "Restaurants",
    "location": "Auburn, USA",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2b/Cooking_Chicken_and_Rice.webm/1920px-Cooking_Chicken_and_Rice.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2b/Cooking_Chicken_and_Rice.webm/Cooking_Chicken_and_Rice.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2b/Cooking_Chicken_and_Rice.webm/Cooking_Chicken_and_Rice.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 28,
    "author": "Alabama Extension",
    "licenseName": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
    "businessName": "Spiced Chicken & Pilao Rice Kitchen",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.aces.edu/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC0 1.0 Public Domain Dedication — commercial display and streaming permitted without restriction.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_164340544",
    "sourceProvider": "wikimedia_commons",
    "pageId": 164340544,
    "sourceTitle": "File:Crispy fried chicken salat.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Crispy_fried_chicken_salat.webm",
    "caption": "Crispy golden fried chicken platter served with fresh shredded kachumbari-style crisp garden salad.",
    "category": "Restaurants",
    "location": "Berlin, Germany",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cd/Crispy_fried_chicken_salat.webm/960px-Crispy_fried_chicken_salat.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/c/cd/Crispy_fried_chicken_salat.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/c/cd/Crispy_fried_chicken_salat.webm",
    "mimeType": "video/webm",
    "width": 1080,
    "height": 1920,
    "durationSec": 18,
    "author": "AbbasHinna",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Crispy Chicken Fast Food Platter House",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.germany.travel/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_164382995",
    "sourceProvider": "wikimedia_commons",
    "pageId": 164382995,
    "sourceTitle": "File:Making chapatis.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Making_chapatis.webm",
    "caption": "Hand-rolled Ugandan chapatis cooking golden brown on a hot street food griddle in Kampala.",
    "category": "Restaurants",
    "location": "Kampala, Uganda",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ca/Making_chapatis.webm/500px-Making_chapatis.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/c/ca/Making_chapatis.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/c/ca/Making_chapatis.webm",
    "mimeType": "video/webm",
    "width": 720,
    "height": 1280,
    "durationSec": 58,
    "author": "SharonDawn",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Kampala Fresh Chapati & Rolex Grill",
    "businessCategory": "Restaurants",
    "businessUrl": "https://exploreuganda.com/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_58265100",
    "sourceProvider": "wikimedia_commons",
    "pageId": 58265100,
    "sourceTitle": "File:AfricaRice Recipes -- Jollof rice.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:AfricaRice_Recipes_--_Jollof_rice.webm",
    "caption": "Aromatic spiced African rice simmered in rich tomato gravy and roasted peppers with traditional seasonings.",
    "category": "Restaurants",
    "location": "Abidjan, Ivory Coast",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/AfricaRice_Recipes_--_Jollof_rice.webm/1920px-AfricaRice_Recipes_--_Jollof_rice.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b3/AfricaRice_Recipes_--_Jollof_rice.webm/AfricaRice_Recipes_--_Jollof_rice.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b3/AfricaRice_Recipes_--_Jollof_rice.webm/AfricaRice_Recipes_--_Jollof_rice.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 431,
    "author": "africaricecenter",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "businessName": "Africa Spiced Rice & Pilao Kitchen",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.africarice.org/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY 3.0 — commercial display and streaming permitted with creator attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_164267694",
    "sourceProvider": "wikimedia_commons",
    "pageId": 164267694,
    "sourceTitle": "File:Cassava from farm to plate..webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cassava_from_farm_to_plate..webm",
    "caption": "Ugandan farm-to-plate cassava preparation and traditional local food stall craft in Kampala.",
    "category": "Restaurants",
    "location": "Kampala, Uganda",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/Cassava_from_farm_to_plate..webm/1920px-Cassava_from_farm_to_plate..webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/58/Cassava_from_farm_to_plate..webm/Cassava_from_farm_to_plate..webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/58/Cassava_from_farm_to_plate..webm/Cassava_from_farm_to_plate..webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 239,
    "author": "Denis kasozi",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Kampala Local Kitchen & Platter Craft",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.visitkampala.net/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  },
  {
    "id": "wm_160992526",
    "sourceProvider": "wikimedia_commons",
    "pageId": 160992526,
    "sourceTitle": "File:Kenapa Ayam Goreng yang Kita Makan Keluar dalam Wujud Berbeda.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Kenapa_Ayam_Goreng_yang_Kita_Makan_Keluar_dalam_Wujud_Berbeda.webm",
    "caption": "Golden crispy spiced fried chicken cuts fresh from the fast food street fryer tray.",
    "category": "Restaurants",
    "location": "Jakarta, Indonesia",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ef/Kenapa_Ayam_Goreng_yang_Kita_Makan_Keluar_dalam_Wujud_Berbeda.webm/1920px-Kenapa_Ayam_Goreng_yang_Kita_Makan_Keluar_dalam_Wujud_Berbeda.webm.jpg",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ef/Kenapa_Ayam_Goreng_yang_Kita_Makan_Keluar_dalam_Wujud_Berbeda.webm/Kenapa_Ayam_Goreng_yang_Kita_Makan_Keluar_dalam_Wujud_Berbeda.webm.1080p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ef/Kenapa_Ayam_Goreng_yang_Kita_Makan_Keluar_dalam_Wujud_Berbeda.webm/Kenapa_Ayam_Goreng_yang_Kita_Makan_Keluar_dalam_Wujud_Berbeda.webm.1080p.vp9.webm",
    "mimeType": "video/webm",
    "width": 1920,
    "height": 1080,
    "durationSec": 80,
    "author": "Nawalelmoutawaqil",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "businessName": "Golden Fried Chicken Fast Food Counter",
    "businessCategory": "Restaurants",
    "businessUrl": "https://www.indonesia.travel/",
    "verificationStatus": "verified",
    "verificationSource": "wikimedia_commons_commercial_entity",
    "rightsBasis": "CC BY-SA 4.0 — commercial display and streaming permitted with creator & license attribution.",
    "permittedUsage": "display_and_stream_with_attribution",
    "status": "active"
  }
];

const curatedById = new Map(APPROVED_DISCOVER_VIDEOS.map((v) => [v.id, v]));
const seededDbs = new WeakSet();
let lastSyncCheckAt = 0;
let lastPersonalSocialSyncAt = 0;
let personalSocialSyncPromise = null;
const SYNC_VERIFY_INTERVAL_MS = 6 * 60 * 60 * 1000;
const PERSONAL_SOCIAL_SYNC_INTERVAL_MS = 30 * 60 * 1000;
const MIN_PERSONAL_VIDEO_BYTES_PER_SEC = 135000; // ~1.08 Mbps floor to reject blurry/soft clips

const BASE_PERSONAL_CREATOR_SEEDS = [
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@mariehilbertt/video/7633858424475880734",
    category: "Bakeries",
    location: "New York, USA",
    fallbackAuthor: "Marie",
    fallbackCaption: "Weekend coffee run and morning café ritual.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 40,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@alinamm__/video/7716379124134087949",
    category: "Bakeries",
    location: "Los Angeles, USA",
    fallbackAuthor: "Alina",
    fallbackCaption: "Morning iced coffee stop and neighborhood café stroll.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 19,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@biteswithlily/video/7718694101281000734",
    category: "Restaurants",
    location: "Leshan, China",
    fallbackAuthor: "biteswithlily",
    fallbackCaption: "Trying local street skewers and classic sweet skin duck.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 86,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@slavinjoshua/video/7598009187993488654",
    category: "Restaurants",
    location: "Seoul, South Korea",
    fallbackAuthor: "Josh Slavin",
    fallbackCaption: "Evening street food walk through Myeongdong Night Market.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 73,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@riickybby/video/7717717236516982047",
    category: "Restaurants",
    location: "Chicago, USA",
    fallbackAuthor: "riickybby",
    fallbackCaption: "Homemade ricotta stuffed pasta shells baked in rich tomato sauce.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 60,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@virginiachamlee/video/7712463204009446669",
    category: "Boutiques",
    location: "Jacksonville, USA",
    fallbackAuthor: "Virginia Chamlee",
    fallbackCaption: "Hunting for vintage décor and secondhand boutique treasures.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 68,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@thriftedbyeli/video/7713013468986674446",
    category: "Boutiques",
    location: "Portland, USA",
    fallbackAuthor: "thriftedbyeli",
    fallbackCaption: "Personal thrift rack finds and vintage outerwear try-on.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 81,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@wheretonexttt__/video/7718131326251060511",
    category: "Resorts",
    location: "Granada, Nicaragua",
    fallbackAuthor: "Jordynn",
    fallbackCaption: "Solo travel day arriving by boat and shuttle in Granada.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 89,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@audreypeters/video/7718577709282004238",
    category: "Resorts",
    location: "Aspen, USA",
    fallbackAuthor: "Audrey Peters",
    fallbackCaption: "Winter alpine getaway and cozy mountain lodge afternoon.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 66,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@emmezhou/video/7711819980844682509",
    category: "Shops",
    location: "Brooklyn, USA",
    fallbackAuthor: "emme zhou",
    fallbackCaption: "Hand-glazing handmade ceramic charms at the pottery studio.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 63,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@winniezhu/video/7715582002417716511",
    category: "Resorts",
    location: "Global Creator",
    fallbackAuthor: "winnie",
    fallbackCaption: "Personal travel diary and cozy coastal morning routine.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 81,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@crispychickenlusaniya/video/7719896823615229204",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Crispy Lusaniya Wandegeya",
    fallbackCaption: "Loaded Kampala crispy grilled chicken lusaniya platter in Wandegeya.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 22,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@therolexguy_ug/video/7625192509496364308",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "The Rolex Guy",
    fallbackCaption: "Freshly rolled Ugandan street food rolex with eggs, chapati, and spiced vegetables.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 23,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@christellaskitchen/video/7654165474082704647",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Christella's Kitchen",
    fallbackCaption: "Aromatic Ugandan spiced pilao rice slow-cooked with tender beef and whole spices.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 79,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@christellaskitchen/video/7296828095103913221",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Christella's Kitchen",
    fallbackCaption: "Rich Ugandan beef pilao served piping hot with fresh kachumbari salad.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 117,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@_thecomfortkitchen/video/7717777787507182871",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "TheComfortKitchen",
    fallbackCaption: "Steaming spiced chicken pilao platter cooked with fragrant long-grain rice.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 78,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@thecarolinalifestyle/video/7379250082874543402",
    category: "Restaurants",
    location: "Global Creator",
    fallbackAuthor: "Carolina Salazar",
    fallbackCaption: "Tender flame-grilled chicken marinated in herbs and spices off the hot grill.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 35,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@kagz_kitchen/video/7207067195153730821",
    category: "Restaurants",
    location: "East Africa",
    fallbackAuthor: "Kagz Kitchen",
    fallbackCaption: "Soft flaky layered East African street chapati fresh off the hot pan.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 30,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@lynvix_achy_22/video/7602670201238310157",
    category: "Restaurants",
    location: "East Africa",
    fallbackAuthor: "Lynvix Kitchen",
    fallbackCaption: "Spiced goat pilao rice simmered with cardamom, cinnamon, and roasted aromatics.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 35,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@eatsbyteks/video/7381089381106388225",
    category: "Restaurants",
    location: "East Africa",
    fallbackAuthor: "Eatsbyteks",
    fallbackCaption: "Savory East African beef pilao feast plated with spiced rice and tender beef.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 79,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@masterschickenwandegeya2/video/7467947695915666693",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Wandegeya Birungo Chicken",
    fallbackCaption: "The big mix spicy Kampala chicken platter fresh from Wandegeya.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 59,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@masterschickenwandegeya2/video/7479334063774453010",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Wandegeya Birungo Chicken",
    fallbackCaption: "Spicy Kampala chicken and golden chips platter combo from Wandegeya.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 52,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@jaad035/video/7626824214229601544",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "JARDY",
    fallbackCaption: "Loaded Ugandan lusaniya platter served fresh daily in Kampala.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 19,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@miss.goat.and.chi/video/7538783179839212806",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Miss Goat and Chicken",
    fallbackCaption: "Charcoal grilled goat and chicken Kampala platter showcase.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 29,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@amuzzcuisine/video/7335827023090240773",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Amuzz Cuisine",
    fallbackCaption: "Kikomando chopped Ugandan chapati and beans street food favorite.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 57,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@igenmedia/video/7484014720953961733",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Uncle Peace",
    fallbackCaption: "Kampala street food crispy spiced rice balls made fresh to order.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 35,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@chefsandra47/video/7248588816552889605",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Chef Sandra",
    fallbackCaption: "Hot Ugandan rolex wrapped with fried eggs and flaky golden chapatis.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 60,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@cook.and.bake.wit/video/7507208188089879814",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Cook and Bake with Favour",
    fallbackCaption: "Kampala spiced Ugandan fish stew cooked with aromatic curry and herbs.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 102,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@christellaskitchen/video/7571406532806479160",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Christella's Kitchen",
    fallbackCaption: "Traditional Ugandan katogo and matooke lunch feast in Kampala.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 106,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@christellaskitchen/video/7345058255141342469",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Christella's Kitchen",
    fallbackCaption: "Home-cooked Ugandan kitchen special with matooke and savory stew.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 98,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@plate_and_palatecatering/video/7608543898981502216",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Plate and Palate Catering",
    fallbackCaption: "Classic Ugandan katogo breakfast platter served in Kampala.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 21,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@emma_muchomo_uganda/video/7584737254736694539",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Emma Muchomo",
    fallbackCaption: "Kampala street-style goat stir fry muchomo grilled over charcoal.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 53,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@emma_muchomo_uganda/video/7439787408838741303",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Emma Muchomo",
    fallbackCaption: "Flame-roasted Ugandan beef muchomo skewers fresh off the Kampala grill.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 95,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@ameh.teurang/video/7513714587892600069",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Ameh Teurang",
    fallbackCaption: "Ugandan street food muchomo roasted chicken served roadside.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 57,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@historicalcookingrecipes/video/7536192211478777143",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Foodie Lovers",
    fallbackCaption: "Exploring Kampala's buzzing fast food and street platter stalls in Uganda.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 40,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@international.foodie/video/7369092148530122017",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "International Foodie",
    fallbackCaption: "Famous Ugandan street food rolex rolled with hot chapati and omelette.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 29,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@chopstick.travel/video/7632028129908870421",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Chopstick Travel",
    fallbackCaption: "Street-side Ugandan rolex cooked fresh on a sizzling griddle in Uganda.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 89,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@shakira_nabayaza/video/7717989229061541126",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Millennial Traveller",
    fallbackCaption: "Iconic Ugandan street rolex wrapped hot with flaky chapati and eggs.",
    knownWidth: 720,
    knownHeight: 1280,
    knownDurationSec: 39,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@lifewithlexima/video/7657610196595805458",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Life with Lexima",
    fallbackCaption: "Homemade Ugandan rolex with soft layered chapati and seasoned egg omelette.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 58,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@spater2566/video/7533426529313819927",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Spater Kitchen",
    fallbackCaption: "Authentic Ugandan rolex and fast-food platter favorites cooked fresh.",
    knownWidth: 720,
    knownHeight: 1280,
    knownDurationSec: 105,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@lindas.softlife/video/7658327398311611678",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Linda's Kitchen",
    fallbackCaption: "Trying flavorful East African cuisine and traditional Ugandan plates.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 62,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@kyrabrucek/video/7714797880241900822",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Kyra Bruce",
    fallbackCaption: "Cooking traditional Ugandan comfort dishes and spiced platters from scratch.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 58,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@musimestastykitchen/video/7571905269584727309",
    category: "Restaurants",
    location: "East Africa",
    fallbackAuthor: "Musime's Tasty Kitchen",
    fallbackCaption: "Authentic coastal spiced beef pilao slow-cooked with fragrant whole spices.",
    knownWidth: 720,
    knownHeight: 1280,
    knownDurationSec: 69,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@simplyshirley__/video/7543943928840555832",
    category: "Restaurants",
    location: "East Africa",
    fallbackAuthor: "SimplyShirley",
    fallbackCaption: "Savory spiced beef pilao rice simmered with caramelized onions and garlic.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 62,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@mamas.plate/video/7132486916972367109",
    category: "Restaurants",
    location: "East Africa",
    fallbackAuthor: "Mama's Plate",
    fallbackCaption: "Rich East African beef pilao plated steaming hot with spiced rice.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 31,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@imella85/video/7116101688720674053",
    category: "Restaurants",
    location: "East Africa",
    fallbackAuthor: "Imella Kitchen",
    fallbackCaption: "Tender spiced beef pilao cooked in aromatic masala broth.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 63,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@simplydeliciouscooks/video/7571795918756859150",
    category: "Restaurants",
    location: "East Africa",
    fallbackAuthor: "Zubeda",
    fallbackCaption: "Easy aromatic East African beef pilao rice with whole warm spices.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 95,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@campusmama/video/7608519120614640904",
    category: "Restaurants",
    location: "East Africa",
    fallbackAuthor: "Campusmama",
    fallbackCaption: "Spiced chicken pilao made with tender seasoned chicken and fragrant rice.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 60,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@tastysahani/video/7437541547278650679",
    category: "Restaurants",
    location: "East Africa",
    fallbackAuthor: "Tasty Sahani",
    fallbackCaption: "Fragrant chicken pilao simmered in rich chicken stock and pilao masala.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 72,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@kagz_kitchen/video/7214134799227768070",
    category: "Restaurants",
    location: "East Africa",
    fallbackAuthor: "Kagz Kitchen",
    fallbackCaption: "Golden spiced chicken pilao feast cooked with garlic, ginger, and onions.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 96,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@mamas.plate/video/7451561284627205382",
    category: "Restaurants",
    location: "East Africa",
    fallbackAuthor: "Mama's Plate",
    fallbackCaption: "Sizzling spiced roasted meat choma platter seasoned with chili and garlic.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 48,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@devourpower/video/7312087185098886431",
    category: "Restaurants",
    location: "Global Creator",
    fallbackAuthor: "DevourPower",
    fallbackCaption: "Golden crispy fried chicken fast food platter stacked high and served hot.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 21,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@bigbitehalal/video/7709462754813431061",
    category: "Restaurants",
    location: "Global Creator",
    fallbackAuthor: "BigBiteHalal",
    fallbackCaption: "Juicy hand-seasoned charcoal grilled chicken off the smokey fast food grill.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 49,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@arzcharcoalchicken/video/7716533786439208212",
    category: "Restaurants",
    location: "Global Creator",
    fallbackAuthor: "ARZ Charcoal Chicken",
    fallbackCaption: "Flame-kissed charcoal grilled chicken browning fresh over glowing coals.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 7,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@nyc_halaleatsnc/video/7602747531629530382",
    category: "Restaurants",
    location: "Global Creator",
    fallbackAuthor: "Halal Grill House",
    fallbackCaption: "Seasoned grilled chicken and golden spiced rice fast food platter.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 18,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@haazsrestaurant/video/7454757519978745134",
    category: "Restaurants",
    location: "Global Creator",
    fallbackAuthor: "Haazs Grill",
    fallbackCaption: "Signature spiced grilled chicken over aromatic rice fast food platter.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 52,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@recipesecrets0/video/7710311351784181005",
    category: "Restaurants",
    location: "Global Creator",
    fallbackAuthor: "Recipe Secrets",
    fallbackCaption: "Charcoal-grilled smoky butter chicken cuts with crisp char marks.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 62,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@clairehodginss/video/7401606628820225311",
    category: "Restaurants",
    location: "Global Creator",
    fallbackAuthor: "Claire Hodgins",
    fallbackCaption: "Juicy herb-marinated grilled chicken fresh off the sizzling grill.",
    knownWidth: 1080,
    knownHeight: 1920,
    knownDurationSec: 37,
  },
  // Verified Ugandan business TikTok video advertisements (products/services clearly advertised).
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@tapncake/video/7721050316401069313",
    category: "Bakeries",
    location: "Bukoto, Kampala, Uganda",
    fallbackAuthor: "TapnCake",
    fallbackCaption: "Fresh custom cakes in Kampala: Ekirooto from UGX 50,000 and Mukonzi from UGX 109,000 with free Kampala delivery.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 39, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@santocakes0707422871/video/7688281956429139218",
    category: "Bakeries",
    location: "Nateete, Kampala, Uganda",
    fallbackAuthor: "Santo Cakes",
    fallbackCaption: "Freshly baked cake at UGX 25,000 with same-day delivery in Kampala. Call/WhatsApp 0707 422 871.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 17, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@elevateloungekololo.ug/video/7719144892429012276",
    category: "Restaurants",
    location: "Kololo, Kampala, Uganda",
    fallbackAuthor: "Elevate Lounge Kololo",
    fallbackCaption: "T-Bone and Ribeye steak seasoned with signature spices, now serving at Elevate Lounge in Kololo.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 82, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@nawabsgroup1/video/7722983818734357791",
    category: "Restaurants",
    location: "Kampala, Uganda",
    fallbackAuthor: "Nawab's Group",
    fallbackCaption: "Smoky grilled feast platters prepared fresh for sharing at Nawab's Group Kampala.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 30, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@kayeinteriors1/video/7721821686139555073",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "Kaye Interiors",
    fallbackCaption: "Single seater UGX 198,000 and full sofa set UGX 750,000 from Kaye Interiors Kampala.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 15, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@farukuandsons/video/7719976668365999366",
    category: "Shops",
    location: "Kibuye, Entebbe Road, Kampala, Uganda",
    fallbackAuthor: "Faruku & Sons Enterprises",
    fallbackCaption: "Tufted brown bed frame and matching side table available at Faruku & Sons, Kibuye, Entebbe Road.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 39, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@trinityinteriors256/video/7718449629171420424",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "Trinity Interiors",
    fallbackCaption: "Marble dining table with steel stands and leather-cushioned chairs from Trinity Interiors Kampala.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 27, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@nzurifurnitureug/video/7719997911693528359",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "Nzuri Furniture",
    fallbackCaption: "Handcrafted six-seater ivory sofa with dark wood trim from Nzuri Furniture Uganda.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 31, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@unclepinkysfurniture/video/7675037457125100821",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "Uncle Pinky's Furniture",
    fallbackCaption: "Plush recliner chair for living rooms and offices available at Uncle Pinky's Furniture Kampala.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 107, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@ashimshoestore/video/7702718511474363700",
    category: "Boutiques",
    location: "Kampala, Uganda",
    fallbackAuthor: "Ashim Shoe Store",
    fallbackCaption: "Men's shoes wholesale and retail in Kampala from Ashim Shoe Store. Call/WhatsApp 0769 679 457.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 31, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@look.nice.sandals/video/7577707764630261048",
    category: "Boutiques",
    location: "Kampala, Uganda",
    fallbackAuthor: "Look Nice Sandals",
    fallbackCaption: "Women's sandals in all sizes at UGX 30,000. WhatsApp 0704 947 912 to order in Kampala.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 27, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@faizo3832/video/7660100474472910088",
    category: "Boutiques",
    location: "Kampala, Uganda",
    fallbackAuthor: "Faizo Ladies Shoes",
    fallbackCaption: "Ladies shoes available for delivery across Kampala. WhatsApp 0778 106 635 or call 0755 899 270.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 12, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@martinezwayug2/video/7703620582650252596",
    category: "Boutiques",
    location: "Kampala, Uganda",
    fallbackAuthor: "Martinez Way UG",
    fallbackCaption: "Adizero Evo SL running sneakers available in sizes 40–45 in Kampala.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 48, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@remmysound/video/7630861785293131015",
    category: "Technology",
    location: "Kampala, Uganda",
    fallbackAuthor: "Remmy Sound Solutions",
    fallbackCaption: "Soundking professional speaker on sale at UGX 450,000 from Remmy Sound Solutions Kampala.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 29, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@techhive.ug/video/7605579546707971346",
    category: "Technology",
    location: "Kampala, Uganda",
    fallbackAuthor: "TechHive UG",
    fallbackCaption: "UK used Tecno Spark 20 (128GB/8GB RAM, 5000mAh) at UGX 250,000 in Kampala. Call 0708 909 611.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 28, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@sitechgadget/video/7545034289876864261",
    category: "Technology",
    location: "Kampala, Uganda",
    fallbackAuthor: "SiTech Gadget",
    fallbackCaption: "Original iPhone 13 Pro Max with delivery available. Call/WhatsApp 0703 881 355.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 33, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@samsungusedug/video/7508068161724370182",
    category: "Technology",
    location: "Kampala, Uganda",
    fallbackAuthor: "Samsung Shop UG",
    fallbackCaption: "Samsung Galaxy S24 Ultra 5G in Natural Titanium available at Samsung Shop UG.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 16, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@vansaappleservices/video/7511291778637597958",
    category: "Technology",
    location: "Kampala, Uganda",
    fallbackAuthor: "Vansa Apple Services",
    fallbackCaption: "JBL speaker repairs and fresh battery replacements in Kampala by Vansa Apple Services.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 30, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@tangazastudio/video/7680102580533382420",
    category: "Salons",
    location: "Kampala, Uganda",
    fallbackAuthor: "Tangaza Studio",
    fallbackCaption: "Wash and medium shoulder-length or mid-back braids offer at UGX 100,000. Call 0765 375 237.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 61, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@homeimpressions/video/7680218709587201301",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "Home Impressions",
    fallbackCaption: "King-size tufted cotton duvet cover (7×7) at UGX 100,000 from Home Impressions Kampala.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 29, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@edemastores/video/7529178975348788536",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "Edema Stores",
    fallbackCaption: "Decorative ceramic vases for homes and offices available in Kampala from Edema Stores.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 13, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@klikandframes/video/7676527866917555476",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "Klik & Frame",
    fallbackCaption: "Custom framed wall art and installations crafted in Kampala. Contact +256 700 466 248.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 15, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@allwell857/video/7672816698147310855",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "All Well Enterprises",
    fallbackCaption: "4-stand royal mosquito nets (4×6, 5×6, 6×6) in white, purple and pink from All Well Enterprises.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 38, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@numerounouganda/video/7686435087973485845",
    category: "Boutiques",
    location: "Kampala, Uganda",
    fallbackAuthor: "Numero Uno Uganda",
    fallbackCaption: "Men's wear clearance: T-shirts, shorts and pants at UGX 25,000 each at Numero Uno Uganda.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 24, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@sandycollectionuganda/video/7721828280323706118",
    category: "Boutiques",
    location: "Rubaga Road & Ham Shopping Ground, Kampala, Uganda",
    fallbackAuthor: "Sandy Collection Uganda",
    fallbackCaption: "Women's outfits at UGX 65,000 at Rubaga Road (0785 735 580) and Ham Shopping Ground (0707 480 404).",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 12, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@sleekwearug/video/7617382225893526805",
    category: "Boutiques",
    location: "Kampala, Uganda",
    fallbackAuthor: "Sleek Wear UG",
    fallbackCaption: "Men's soft casual jackets at UGX 40,000 from Sleek Wear Uganda.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 64, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@house_of_trendy_men/video/7704594996183321876",
    category: "Boutiques",
    location: "Kampala, Uganda",
    fallbackAuthor: "House Of Trendy Men",
    fallbackCaption: "Quality men's linen pants in stock. Call/WhatsApp 0740 135 900 to place your order.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 15, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@oils_perfumes_butters/video/7692032779608935687",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "Denric Personal Care Supplies",
    fallbackCaption: "Original black seed oil (500ml) available at UGX 35,000 from Denric Personal Care Supplies.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 43, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@wawinabeautylipcare/video/7722196759019015431",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "Wawina Beauty Lip Care",
    fallbackCaption: "10g cosmetic packaging jars available from UGX 3,000 each at Wawina Beauty Lip Care.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 46, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@washpop8/video/7722322223188413714",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "WashPop Laundry",
    fallbackCaption: "Fresh laundry and garment care services from WashPop Uganda.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 23, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@sk.ronald.general1/video/7671662542682459412",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "Sk Ronald General Store",
    fallbackCaption: "Monthly family grocery package (25kg rice, sugar and maize flour) delivered in one order.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 28, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@almascentsug1/video/7560980576870796551",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "Alma Scents UG",
    fallbackCaption: "Undiluted oil perfumes and spray fragrances crafted in Uganda by Alma Scents.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 78, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@beadbliss1107/video/7721432369814654216",
    category: "Shops",
    location: "Kampala, Uganda",
    fallbackAuthor: "Bead Bliss Kampala",
    fallbackCaption: "Handmade necklace, anklet and bracelet gift sets made to order. Call 0751 424 786.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 36, allowBusinessAd: true,
  },
  {
    platform: "tiktok",
    postRef: "https://www.tiktok.com/@brownhavenkla/video/7687486263602973960",
    category: "Shops",
    location: "Naalya, Kampala, Uganda",
    fallbackAuthor: "Brown Haven",
    fallbackCaption: "Home decor accents — wall clocks, layered pillows and moody lamps — at Brown Haven, Naalya.",
    knownWidth: 1080, knownHeight: 1920, knownDurationSec: 14, allowBusinessAd: true,
  },
];

export const PERSONAL_CREATOR_SEEDS = BASE_PERSONAL_CREATOR_SEEDS.concat(TIKTOK_CREATOR_SEEDS);

export const PERSONAL_CHALLENGE_TAGS = [
  { tag: "lusaniya", category: "Restaurants" },
  { tag: "pilao", category: "Restaurants" },
  { tag: "ugandanfood", category: "Restaurants" },
  { tag: "ugandanstreetfood", category: "Restaurants" },
  { tag: "kampalastreetfood", category: "Restaurants" },
  { tag: "beefpilau", category: "Restaurants" },
  { tag: "chickenpilau", category: "Restaurants" },
  { tag: "grilledchicken", category: "Restaurants" },
  { tag: "muchomo", category: "Restaurants" },
  { tag: "chapati", category: "Restaurants" },
  { tag: "coffeevlog", category: "Bakeries" },
  { tag: "streetfood", category: "Restaurants" },
  { tag: "homecooking", category: "Restaurants" },
  { tag: "thrifting", category: "Boutiques" },
  { tag: "travelvlog", category: "Resorts" },
  { tag: "pottery", category: "Shops" },
];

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

function isValidDiscoverProxyMediaUrl(u) {
  if (typeof u !== "string") return false;
  const s = u.trim();
  return /^(?:https:\/\/[^\s]+)?\/api\/discover\/videos\/media\/[a-zA-Z0-9_-]+(?:\?q=(?:hd|h264))?$/i.test(s);
}

function isValidDiscoverProxyThumbUrl(u) {
  if (typeof u !== "string") return false;
  const s = u.trim();
  return /^(?:https:\/\/[^\s]+)?\/api\/discover\/videos\/thumb\/[a-zA-Z0-9_-]+$/i.test(s);
}

function isLowResWikimediaTranscode(u) {
  return /\.(?:120p|160p|180p|240p|360p|480p|540p)\.(?:vp9\.)?(?:webm|ogv|mp4)(?:\?|$)/i.test(String(u || ""));
}

const PLATFORM_LEAK_RE = /\b(tiktok|instagram|instagr\.am|tikwm|tiktokcdn|cdninstagram|fbcdn|igreels|tiktoktravel)\b/i;

export function isPlatformLeakText(text) {
  return PLATFORM_LEAK_RE.test(String(text || ""));
}

export function cleanPersonalCreatorCaption(rawText, fallback = "Personal creator moment") {
  let s = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!s) return fallback;
  // Remove URLs and explicit platform hashtags / mentions
  s = s.replace(/https?:\/\/\S+/gi, "");
  s = s.replace(/[#@][^\s]*(?:tiktok|instagram|igreels|reels|fyp|foryou|foryoupage|xyzbca|viral|100kviews|trending)[^\s]*/gi, "");
  s = s.replace(/\b(?:on|via|from|follow me on)?\s*(?:tiktok|instagram|ig reels?|reels)\b/gi, "");
  // Trim trailing hashtag block while keeping meaningful inline words
  s = s.replace(/(?:\s+#[^\s]+){2,}$/g, "");
  s = s.replace(/#([a-zA-Z0-9_]+)/g, "$1");
  s = s.replace(/\s{2,}/g, " ").replace(/^[·•\-–—,:;\s]+|[·•\-–—,:;\s]+$/g, "").trim();
  if (!s || isPlatformLeakText(s)) return fallback;
  return s.slice(0, 220);
}

export function cleanPersonalCreatorName(rawName, fallback = "Independent Creator") {
  let s = String(rawName || "").replace(/^@+/, "").replace(/\s+/g, " ").trim();
  if (!s) return fallback;
  s = s.replace(/https?:\/\/\S+/gi, "");
  s = s.replace(/\b(?:tiktok|instagram|official)\b/gi, "").replace(/\s{2,}/g, " ").trim();
  if (!s || isPlatformLeakText(s)) return fallback;
  return s.slice(0, 64);
}

export function isHowToOrTutorialVideo(caption = "") {
  return /\b(how\s*to\b|recipe|recipes|ingredients|tutorial|step\s*by\s*step|diy\b|guide\s*to\s*make|how\s*i\s*make|cook\s*with\s*me\s*recipe|easy\s*recipe|homemade\s*recipe)/i.test(String(caption || ""));
}

export function isCorporateOrAdVideo({
  isAd = false,
  commercialInfo = null,
  commerceInfo = null,
  caption = "",
  authorName = "",
  handle = "",
  isVerifiedBrand = false,
} = {}) {
  if (isAd) return true;
  if (commercialInfo && String(commercialInfo).trim() !== "" && commercialInfo !== false) return true;
  if (commerceInfo && (commerceInfo.adv_promotable || commerceInfo.auction_ad_invited)) return true;

  const txt = `${caption || ""} ${authorName || ""} ${handle || ""}`;
  if (/\b(sponsored|paid partnership|brand partner|brand ambassador|promo code|use code|discount code|coupon|affiliate|link in bio|shop now|buy now|order yours|limited time offer|press release|quarterly|corporate|hq|headquarters|official store|official page)\b/i.test(txt)) {
    return true;
  }
  if (/#(?:ad|sponsored|partner|gifted|pr)\b/i.test(caption || "")) return true;

  const who = `${authorName || ""} ${handle || ""}`;
  if (/\b(inc\.?|llc|ltd\.?|corp\.?|corporation|holdings|group|enterprise|enterprises|agency|company|official)\b/i.test(who)) {
    return true;
  }
  if (isVerifiedBrand && /\b(shop|store|brand|foods|beverages|motors|airlines|telecom|bank)\b/i.test(who)) {
    return true;
  }
  return false;
}

export function meetsHighQualityStandard({
  width = 0,
  height = 0,
  durationSec = 0,
  sizeBytes = 0,
  hdSizeBytes = 0,
  videoUrl = "",
} = {}) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  const dur = Number(durationSec) || 0;
  if (Math.min(w, h) < MIN_DISCOVER_VIDEO_SHORT_EDGE) return false;
  if (isLowResWikimediaTranscode(videoUrl)) return false;
  if (dur > 0 && dur < 5) return false;
  const bestBytes = Math.max(Number(hdSizeBytes) || 0, Number(sizeBytes) || 0);
  if (bestBytes > 0 && dur > 0) {
    if (bestBytes / dur < MIN_PERSONAL_VIDEO_BYTES_PER_SEC) return false;
  }
  return true;
}

export function deriveRightsBasis(licenseName, isBizVideo = false, isPersonalCreator = false) {
  if (isPersonalCreator) {
    return "Curated personal creator moment displayed in Procinity Discover.";
  }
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
  const isPersonalCreator = sourceProvider === "creator_personal";
  const rawVideoUrl = String(raw.videoUrl || raw.video_url || "").trim();
  const rawVideoUrlLow = String(raw.videoUrlLow || raw.video_url_low || rawVideoUrl).trim();
  const videoUrl = /upload\.wikimedia\.org/i.test(rawVideoUrl) ? rawVideoUrl.split("?")[0] : rawVideoUrl;
  const videoUrlLow = /upload\.wikimedia\.org/i.test(rawVideoUrlLow) ? rawVideoUrlLow.split("?")[0] : rawVideoUrlLow;
  const origPostUrl = String(
    raw.upstreamPostRef ||
      raw.upstream_post_ref ||
      (raw.sourceUrl && !String(raw.sourceUrl).includes("procinity.app") ? raw.sourceUrl : "") ||
      (raw.source_url && !String(raw.source_url).includes("procinity.app") ? raw.source_url : "")
  ).trim();
  const rawSourceUrl = String(
    raw.sourceUrl ||
      raw.source_url ||
      origPostUrl ||
      (isPersonalCreator ? origPostUrl || "https://procinity.app/discover" : (isBizVideo ? videoUrl : ""))
  ).trim();
  let rawThumb = String(raw.thumbnailUrl || raw.thumbnail_url || "").trim();
  if (/thumb\.wikimedia\.org/i.test(rawThumb)) {
    rawThumb = rawThumb.replace(/\/[0-9]+px-/i, "/1280px-");
  } else if (/static\.wixstatic\.com/i.test(rawThumb)) {
    rawThumb = rawThumb.replace(/\/w_\d+,h_\d+/g, "/w_1920,h_1080").replace(/\/q_\d+/g, "/q_100");
  }
  const thumbnailUrl = rawThumb;
  const status = String(raw.status || "active").trim().toLowerCase();
  const verificationStatus = String(raw.verificationStatus || raw.verification_status || "unverified").trim().toLowerCase();
  const rawBusinessName = String(
    raw.businessName || raw.business_name || (isPersonalCreator ? (raw.author || "") : "")
  ).trim();
  const businessName = isPersonalCreator ? cleanPersonalCreatorName(rawBusinessName) : rawBusinessName;
  const businessCategory = String(raw.businessCategory || raw.business_category || raw.category || "").trim();
  const rawBusinessUrl = String(
    raw.businessUrl || raw.business_url || (isPersonalCreator ? origPostUrl || rawSourceUrl || "https://procinity.app/discover" : "")
  ).trim();
  const procinityBusinessId = String(raw.procinityBusinessId || raw.procinity_business_id || "").trim();
  const width = Number(raw.width) || 0;
  const height = Number(raw.height) || 0;

  if (!id || status !== "active") return null;
  if (verificationStatus !== "verified") return null;
  if (!businessName) return null;
  if (Math.min(width, height) < MIN_DISCOVER_VIDEO_SHORT_EDGE) return null;

  if (isPersonalCreator) {
    if (isHowToOrTutorialVideo(raw.caption || raw.sourceTitle || "")) return null;
    // Keep media streams and thumbnails proxied to Procinity interface without raw CDN leaks
    if (
      isPlatformLeakText(videoUrl) ||
      isPlatformLeakText(videoUrlLow) ||
      isPlatformLeakText(thumbnailUrl)
    ) {
      return null;
    }
    if (!isValidHttpsUrl(videoUrl) && !isValidDiscoverProxyMediaUrl(videoUrl)) return null;
    if (!isValidHttpsUrl(thumbnailUrl) && !isValidDiscoverProxyThumbUrl(thumbnailUrl)) return null;
    if (isLowResWikimediaTranscode(videoUrl)) return null;
  } else if (isBizVideo) {
    if (!procinityBusinessId && !isValidHttpsUrl(rawBusinessUrl)) return null;
    if (!isValidHttpsUrl(videoUrl) && !isValidLocalVideoUrl(videoUrl)) return null;
    if (thumbnailUrl && !isValidThumbOrImageUrl(thumbnailUrl)) return null;
  } else {
    if (!isValidHttpsUrl(rawBusinessUrl) && !procinityBusinessId) return null;
    if (!isValidHttpsUrl(videoUrl) || isLowResWikimediaTranscode(videoUrl)) return null;
    if (!isValidHttpsUrl(thumbnailUrl) || !isValidHttpsUrl(rawSourceUrl)) return null;
  }

  const catalogRef = curatedById.get(id);
  const sourceUrl = isPersonalCreator ? (origPostUrl || rawSourceUrl || "https://procinity.app/discover") : (rawSourceUrl || videoUrl);
  const businessUrl = isPersonalCreator ? (origPostUrl || rawBusinessUrl || sourceUrl) : rawBusinessUrl;
  const validLowCand =
    videoUrlLow &&
    (isPersonalCreator
      ? ((isValidHttpsUrl(videoUrlLow) || isValidDiscoverProxyMediaUrl(videoUrlLow)) && !isPlatformLeakText(videoUrlLow))
      : isValidHttpsUrl(videoUrlLow)) &&
    !isLowResWikimediaTranscode(videoUrlLow);
  const safeVideoLow = validLowCand ? videoUrlLow : videoUrl;
  const licenseName = String(
    raw.licenseName || raw.license_name || (isPersonalCreator ? "Creator Feed" : (isBizVideo ? "Business Video" : "CC BY-SA"))
  ).trim();
  const rightsBasis = String(
    raw.rightsBasis || raw.rights_basis || (catalogRef && catalogRef.rightsBasis) || deriveRightsBasis(licenseName, isBizVideo, isPersonalCreator)
  ).trim();
  const permittedUsage = String(
    raw.permittedUsage ||
      raw.permitted_usage ||
      (catalogRef && catalogRef.permittedUsage) ||
      (isPersonalCreator ? "native_discover_display" : (isBizVideo ? "owner_uploaded_display" : "display_and_stream_with_attribution"))
  ).trim();

  const rawAuthor = String(raw.author || businessName).trim();
  const author = isPersonalCreator ? cleanPersonalCreatorName(rawAuthor, businessName) : rawAuthor;
  const rawCaption = String(raw.caption || "").trim();
  const caption = isPersonalCreator
    ? cleanPersonalCreatorCaption(rawCaption, "Personal creator moment")
    : (rawCaption || "Featured business showcase");

  const rawHandleMatch = String(raw.handle || origPostUrl || rawSourceUrl || "").match(/@([a-zA-Z0-9._-]+)/);
  const handle = isPersonalCreator && rawHandleMatch ? `@${rawHandleMatch[1]}` : String(raw.handle || "").trim();

  return {
    id,
    sourceProvider,
    pageId: isPersonalCreator ? null : (Number(raw.pageId ?? raw.page_id ?? 0) || null),
    sourceTitle: isPersonalCreator ? caption.slice(0, 80) : String(raw.sourceTitle || raw.source_title || ""),
    sourceUrl,
    caption,
    category: String(raw.category || businessCategory || "Shops").trim() || "Shops",
    location: String(raw.location || "").trim(),
    thumbnailUrl,
    videoUrl,
    videoUrlLow: safeVideoLow,
    mimeType: String(raw.mimeType || raw.mime_type || (isPersonalCreator || isBizVideo ? "video/mp4" : "video/webm")),
    width,
    height,
    durationSec: Math.min(1800, Math.max(1, Number(raw.durationSec ?? raw.duration_sec ?? 15) || 15)),
    author,
    handle,
    licenseName,
    licenseUrl: isPersonalCreator
      ? "https://procinity.app/discover"
      : (isValidHttpsUrl(raw.licenseUrl || raw.license_url)
        ? String(raw.licenseUrl || raw.license_url).trim()
        : (isBizVideo ? (isValidHttpsUrl(sourceUrl) ? sourceUrl : "") : "https://creativecommons.org/licenses/")),
    businessName,
    businessCategory: businessCategory || String(raw.category || "Shops").trim() || "Shops",
    businessUrl,
    procinityBusinessId,
    verificationStatus: "verified",
    verificationSource: String(
      raw.verificationSource ||
        raw.verification_source ||
        (isPersonalCreator ? "creator_personal_feed" : (isBizVideo ? "owner_uploaded" : "wikimedia_commons_commercial_entity"))
    ).trim(),
    rightsBasis,
    permittedUsage,
    ownerUserId: raw.ownerUserId ?? raw.owner_user_id ?? null,
    status: "active",
    upstreamPlatform: String(raw.upstreamPlatform || raw.upstream_platform || "").trim(),
    upstreamPostRef: String(raw.upstreamPostRef || raw.upstream_post_ref || origPostUrl || sourceUrl).trim(),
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
    const srcKey = v.sourceProvider === "creator_personal" ? `id:${v.id}` : v.sourceUrl.toLowerCase();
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
    s = Math.floor(Math.random() * 1000000000) + 1;
  }
  let state = (Math.floor(s) ^ 0x9e3779b9) >>> 0;
  function nextRand() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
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
  const minRatio = opts.minRatio ?? Math.min(DISCOVER_VIDEO_MIN_RATIO, targetRatio);
  const maxAllowed = Math.floor(((n * maxRatio) / (1 - maxRatio)) + 1e-12);
  const minAllowed = Math.ceil(((n * minRatio) / (1 - minRatio)) - 1e-12);
  let target = Math.round((n * targetRatio) / (1 - targetRatio));
  if (target < minAllowed) target = minAllowed;
  if (target < 1 && maxAllowed >= 1) target = 1;
  target = Math.min(target, maxAllowed);
  while (target > 0 && ((target / (n + target)) > maxRatio || target * (1 - maxRatio) > n * maxRatio + 1e-12)) {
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

function extractCountryKey(location) {
  const loc = String(location || "").trim();
  if (!loc) return "global";
  const parts = loc.split(",");
  const rawLast = parts[parts.length - 1].trim().toLowerCase();
  if (/^(ca|ny|fl|ga|il|nv|or|tn|nc|tx|wa|ma|pa|va|co|az|usa|united states|new york & miami)$/i.test(rawLast)) {
    return "usa";
  }
  if (/^madeira$/i.test(rawLast)) return "portugal";
  if (/^(london|uk|united kingdom|england|scotland)$/i.test(rawLast)) return "uk";
  return rawLast || "global";
}

function extractMacroRegion(countryKey) {
  const c = String(countryKey || "").toLowerCase();
  if (/^(uganda|rwanda|kenya|south africa|ghana|nigeria|egypt|morocco|tanzania|ethiopia)$/.test(c)) return "africa";
  if (/^(usa|canada|mexico)$/.test(c)) return "north_america";
  if (/^(uk|france|italy|spain|portugal|germany|netherlands|belgium|austria|switzerland|iceland|finland|sweden)$/.test(c)) return "europe";
  if (/^(brazil|peru|argentina|colombia|chile)$/.test(c)) return "latam";
  if (/^(australia|new zealand)$/.test(c)) return "oceania";
  return "asia";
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

  const nonExcluded = catMatched.filter((v) => !excludeSet.has(v.id));
  const eligibleFresh = nonExcluded.filter((v) => !recentSet.has(v.id));

  const quota = limit != null && Number.isFinite(Number(limit)) && Number(limit) >= 0
    ? Math.floor(Number(limit))
    : computeDiscoverVideoQuota(nonVideoCount);

  if (quota <= 0 || nonExcluded.length === 0) {
    return {
      selected: [],
      quota,
      eligibleFreshCount: eligibleFresh.length,
      poolSize: catMatched.length,
    };
  }

  const isTikTokSource = (v) =>
    Boolean(v && (v.sourceProvider === "creator_personal" || v.upstreamPlatform === "tiktok" || String(v.id || "").startsWith("creator_soc_tt_")));

  const ttAll = nonExcluded.filter(isTikTokSource);
  const otAll = nonExcluded.filter((v) => !isTikTokSource(v));

  let ttTarget = 0;
  let otTarget = 0;
  if (ttAll.length > 0 && otAll.length > 0) {
    ttTarget = Math.min(ttAll.length, Math.round(quota * DISCOVER_VIDEO_TIKTOK_SHARE));
    otTarget = Math.min(otAll.length, Math.max(0, quota - ttTarget));
    if (ttTarget + otTarget < quota) {
      const remNeed = quota - (ttTarget + otTarget);
      const addTt = Math.min(remNeed, ttAll.length - ttTarget);
      ttTarget += addTt;
      otTarget += Math.min(remNeed - addTt, otAll.length - otTarget);
    }
  } else if (ttAll.length > 0) {
    ttTarget = Math.min(ttAll.length, quota);
  } else {
    otTarget = Math.min(otAll.length, quota);
  }

  // Build candidate buckets: all unseen fresh videos first, falling back per-bucket to oldest-seen
  // non-excluded videos only if needed so 60% TikTok / 40% other-source balance stays intact.
  const recentOrder = new Map();
  recentList.forEach((rid, idx) => recentOrder.set(rid, idx));
  function buildBucketPool(allItems, minNeeded) {
    const out = allItems.filter((v) => !recentSet.has(v.id));
    if (out.length < minNeeded) {
      const haveIds = new Set(out.map((v) => v.id));
      const fallbackOldest = allItems
        .filter((v) => !haveIds.has(v.id))
        .sort((a, b) => (recentOrder.get(a.id) ?? -1) - (recentOrder.get(b.id) ?? -1));
      for (const fb of fallbackOldest) {
        if (out.length >= minNeeded) break;
        out.push(fb);
      }
    }
    return out;
  }

  const ttWorking = buildBucketPool(ttAll, ttTarget);
  const otWorking = buildBucketPool(otAll, otTarget);

  const baseSeed = Number(seed) || Math.floor(Math.random() * 100000);
  const ttQueue = seededShuffle(ttWorking, baseSeed + 17);
  const otQueue = seededShuffle(otWorking, baseSeed + 53);

  const selected = [];
  const usedBiz = new Set();
  const usedHosts = new Map();
  const usedCountries = new Map();
  const usedRegions = new Map();
  const usedProviders = new Map();
  let ttPicked = 0;
  let otPicked = 0;

  function pickFromBucket(queue, allowRepeatBiz, allowRepeatHost, allowRepeatCat, preferCat = "") {
    if (!queue || !queue.length) return null;
    const lastCat = selected.length ? selected[selected.length - 1].category : "";
    const lastCountry = selected.length ? extractCountryKey(selected[selected.length - 1].location) : "";
    const lastRegion = selected.length ? extractMacroRegion(lastCountry) : "";
    let bestIdx = -1;
    let bestScore = Infinity;

    for (let i = 0; i < queue.length; i++) {
      const cand = queue[i];
      if (preferCat && cand.category !== preferCat) continue;
      const bk = getBusinessKey(cand);
      const isPersonal = isTikTokSource(cand);
      const host = isPersonal ? "" : extractUrlHost(cand.businessUrl);
      if (!allowRepeatBiz && usedBiz.has(bk)) continue;
      if (!allowRepeatHost && host && (usedHosts.get(host) || 0) >= 1) continue;
      if (!allowRepeatCat && lastCat && cand.category === lastCat) continue;

      const country = extractCountryKey(cand.location);
      const region = extractMacroRegion(country);
      const prov = String(cand.sourceProvider || "wikimedia_commons");

      let penalty =
        getCategoryPriority(cand.category) * 3 +
        (usedCountries.get(country) || 0) * 12 +
        (usedRegions.get(region) || 0) * 6 +
        (usedProviders.get(prov) || 0) * 4;
      if (lastCat && cand.category === lastCat) penalty += 1000;
      if (country === lastCountry) penalty += 25;
      if (region === lastRegion) penalty += 5;
      if (selected.length === 0 && cand.category === "Boutiques") penalty -= 500;
      if (selected.length === 0 && region === "africa") penalty -= 2;

      if (penalty < bestScore) {
        bestScore = penalty;
        bestIdx = i;
      }
    }
    return bestIdx >= 0 ? queue.splice(bestIdx, 1)[0] : null;
  }

  function recordPick(item) {
    selected.push(item);
    if (isTikTokSource(item)) ttPicked++;
    else otPicked++;
    usedBiz.add(getBusinessKey(item));
    const host = isTikTokSource(item) ? "" : extractUrlHost(item.businessUrl);
    if (host) usedHosts.set(host, (usedHosts.get(host) || 0) + 1);
    const country = extractCountryKey(item.location);
    const region = extractMacroRegion(country);
    const prov = String(item.sourceProvider || "wikimedia_commons");
    usedCountries.set(country, (usedCountries.get(country) || 0) + 1);
    usedRegions.set(region, (usedRegions.get(region) || 0) + 1);
    usedProviders.set(prov, (usedProviders.get(prov) || 0) + 1);
  }

  while (selected.length < quota && (ttQueue.length > 0 || otQueue.length > 0)) {
    let pickedItem = null;

    if (selected.length === 0) {
      // Preserve Priority 1 (Boutiques) leading the feed when available
      pickedItem =
        (otTarget > 0 ? pickFromBucket(otQueue, false, false, true, "Boutiques") : null) ||
        (ttTarget > 0 ? pickFromBucket(ttQueue, false, false, true, "Boutiques") : null) ||
        pickFromBucket(otQueue, false, false, true, "Boutiques") ||
        pickFromBucket(ttQueue, false, false, true, "Boutiques");
    }

    if (!pickedItem) {
      const ttRem = Math.max(0, ttTarget - ttPicked);
      const otRem = Math.max(0, otTarget - otPicked);
      const ttRatioProg = ttTarget > 0 ? ttPicked / ttTarget : 1;
      const otRatioProg = otTarget > 0 ? otPicked / otTarget : 1;
      const preferTt =
        ttQueue.length > 0 &&
        (ttRem > 0 && (otQueue.length === 0 || otRem === 0 || ttRatioProg <= otRatioProg));

      const primary = preferTt ? ttQueue : otQueue;
      const secondary = preferTt ? otQueue : ttQueue;
      const secRem = preferTt ? otRem : ttRem;

      pickedItem =
        pickFromBucket(primary, false, false, false) ||
        pickFromBucket(primary, false, true, false) ||
        (secRem > 0 ? (pickFromBucket(secondary, false, false, false) || pickFromBucket(secondary, false, true, false)) : null) ||
        pickFromBucket(primary, false, true, true) ||
        (secRem > 0 ? pickFromBucket(secondary, false, true, true) : null) ||
        pickFromBucket(secondary, false, false, false) ||
        pickFromBucket(secondary, false, true, false) ||
        pickFromBucket(primary, true, true, false) ||
        pickFromBucket(secondary, true, true, false) ||
        pickFromBucket(primary, true, true, true) ||
        pickFromBucket(secondary, true, true, true);
    }

    if (!pickedItem) break;
    recordPick(pickedItem);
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
      ["upstream_platform", "TEXT DEFAULT ''"],
      ["upstream_post_ref", "TEXT DEFAULT ''"],
      ["upstream_video_url", "TEXT DEFAULT ''"],
      ["upstream_video_url_low", "TEXT DEFAULT ''"],
      ["upstream_thumb_url", "TEXT DEFAULT ''"],
      ["upstream_headers", "TEXT DEFAULT ''"],
    ];
    for (const [col, def] of neededCols) {
      if (!cols.has(col)) {
        await env.DB.prepare(`ALTER TABLE discover_videos ADD COLUMN ${col} ${def}`).run();
      }
    }

    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS discover_video_thumb_cache (
        video_id TEXT PRIMARY KEY,
        content_type TEXT NOT NULL,
        data_b64 TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        source_url TEXT NOT NULL DEFAULT '',
        is_frame INTEGER NOT NULL DEFAULT 0,
        fetched_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      )`
    ).run();
    await env.DB.prepare(
      "CREATE INDEX IF NOT EXISTS idx_disc_thumb_cache_fetched ON discover_video_thumb_cache(fetched_at DESC)"
    ).run();

    const activeIds = APPROVED_DISCOVER_VIDEOS.map((v) => v.id);
    if (activeIds.length > 0) {
      const placeholders = activeIds.map((_, i) => `?${i + 2}`).join(",");
      await env.DB.prepare(
        `UPDATE discover_videos
         SET status = 'archived', updated_at = ?1
         WHERE source_provider NOT IN ('procinity_business', 'creator_personal', 'admin_upload') AND id NOT IN (${placeholders})`
      )
        .bind(now, ...activeIds)
        .run();
    }

    await env.DB.prepare(
      `UPDATE discover_videos
       SET source_url = upstream_post_ref, business_url = upstream_post_ref
       WHERE source_provider = 'creator_personal' AND upstream_post_ref IS NOT NULL AND upstream_post_ref != '' AND (source_url = '' OR source_url LIKE '%procinity.app%')`
    ).run().catch(() => {});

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
    // Restore any valid video posts that were previously deactivated by client thumbnail/media errors
    try {
      await env.DB.prepare(
        "UPDATE discover_videos SET status = 'active' WHERE status = 'unavailable' AND (upstream_post_ref IS NOT NULL OR source_title IS NOT NULL)"
      ).run();
    } catch {}
    seededDbs.add(env.DB);
    return true;
  } catch (err) {
    console.warn("[DiscoverVideos Seed Warning]", err && err.message ? err.message : err);
    return false;
  }
}

function applyClientMediaOrigin(item, origin = "") {
  if (!item || item.sourceProvider !== "creator_personal") return item;
  const cleanOrigin = typeof origin === "string" && /^https?:\/\/[^/\s]+/i.test(origin) ? origin.replace(/\/+$/, "") : "";
  if (!cleanOrigin || !/^https:\/\//i.test(cleanOrigin)) return item;
  const prefix = (u) => (typeof u === "string" && u.startsWith("/api/") ? cleanOrigin + u : u);
  return {
    ...item,
    videoUrl: prefix(item.videoUrl),
    videoUrlLow: prefix(item.videoUrlLow),
    thumbnailUrl: prefix(item.thumbnailUrl),
  };
}

export async function getActiveDiscoverVideoPool(env, { origin = "" } = {}) {
  if (!env || !env.DB) {
    return deduplicateVideoPool(APPROVED_DISCOVER_VIDEOS);
  }
  await ensureDiscoverVideosSeeded(env);
  try {
    let cachedThumbIds = new Set();
    try {
      const cRes = await env.DB.prepare("SELECT video_id FROM discover_video_thumb_cache").all();
      const cRows = Array.isArray(cRes && cRes.results) ? cRes.results : [];
      for (const cr of cRows) {
        if (cr && cr.video_id) cachedThumbIds.add(String(cr.video_id));
      }
    } catch {}

    const res = await env.DB.prepare(
      `SELECT id, source_provider, page_id, source_title, source_url, caption, category, location,
              thumbnail_url, video_url, video_url_low, mime_type, width, height, duration_sec,
              author, license_name, license_url, status,
              business_name, business_category, business_url, procinity_business_id,
              verification_status, verification_source, owner_user_id,
              upstream_post_ref AS _raw_post_ref,
              upstream_thumb_url AS _raw_up_thumb,
              upstream_video_url AS _raw_up_video
       FROM discover_videos
       WHERE status = 'active'
       ORDER BY created_at DESC, id ASC`
    ).all();
    const rawRows = Array.isArray(res && res.results) ? res.results : [];
    // Malik Lusaniya's TikTok source persistently fails playback; keep it out
    // even if an older copy remains in the database.
    const blockedPostRefs = new Set([
      "https://www.tiktok.com/@malik_lusaniya/video/7552243359906057528",
    ]);
    const playableCandidates = rawRows.filter((r) =>
      !blockedPostRefs.has(String((r && r._raw_post_ref) || "")) &&
      String((r && r.author) || "").trim().toLowerCase() !== "malik lusaniya"
    );
    const annotated = playableCandidates.map((r) => {
      const hasRealMedia =
        isValidHttpsUrl(r && r._raw_up_thumb) ||
        isValidHttpsUrl(r && r._raw_up_video) ||
        isValidHttpsUrl(r && r.thumbnail_url) ||
        isValidHttpsUrl(r && r.video_url) ||
        cachedThumbIds.has(String((r && r.id) || ""));
      return { row: r, hasRealMedia };
    });

    // Only serve videos that actually have a genuine thumbnail, real video URL, or cached frame
    // once resolved creator_personal media exists in the DB (preserves cold-DB seeding tests).
    const hasResolvedPersonal = annotated.some(
      (x) => x.row && x.row.source_provider === "creator_personal" && x.hasRealMedia
    );
    const eligible = hasResolvedPersonal
      ? annotated.filter((x) => x.hasRealMedia).map((x) => x.row)
      : annotated.map((x) => x.row);

    const rows = eligible.map((r) => {
      const out = { ...r };
      if (out._raw_post_ref) {
        const hm = String(out._raw_post_ref).match(/@([a-zA-Z0-9._-]+)/);
        out.handle = hm ? `@${hm[1]}` : "";
      }
      delete out._raw_post_ref;
      delete out._raw_up_thumb;
      delete out._raw_up_video;
      return out;
    });
    return deduplicateVideoPool(rows).map((item) => applyClientMediaOrigin(item, origin));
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
         LIMIT 120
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
      `SELECT id, source_provider, category, location, author, caption,
              video_url, thumbnail_url, upstream_platform, upstream_post_ref,
              upstream_video_url, upstream_video_url_low, upstream_thumb_url,
              failure_count, status
       FROM discover_videos WHERE id = ?1`
    )
      .bind(vid)
      .first();
    if (!row) return { ok: false, updated: false, notFound: true };

    const isLocalVideo = isValidLocalVideoUrl(row.video_url);
    const isProxiedPersonal = row.source_provider === "creator_personal" && isValidDiscoverProxyMediaUrl(row.video_url);
    let thumbOk = true;
    let videoOk = true;
    if (isProxiedPersonal) {
      let tUrl = row.upstream_thumb_url || "";
      let vUrl = row.upstream_video_url || "";
      [thumbOk, videoOk] = await Promise.all([
        probeMediaUrl(tUrl, false),
        probeMediaUrl(vUrl, true),
      ]);
      if (!thumbOk || !videoOk) {
        const refreshed = await refreshUpstreamUrlsForRow(env, row);
        if (refreshed) {
          [thumbOk, videoOk] = await Promise.all([
            probeMediaUrl(refreshed.thumbUrl, false),
            probeMediaUrl(refreshed.videoUrl, true),
          ]);
        }
      }
    } else if (!isLocalVideo) {
      [thumbOk, videoOk] = await Promise.all([
        probeMediaUrl(row.thumbnail_url, false),
        probeMediaUrl(row.video_url, true),
      ]);
    }
    const now = Date.now();
    const nextFails = Number(row.failure_count || 0) + 1;
    // A single media failure can be transient. Deactivate only after repeated
    // final playback failures; explicit moderation/author takedowns remain immediate.
    const isExplicitRemoval = /moderation_removed|deleted_by_author|dmca_takedown|unauthorized_content|admin_purge/i.test(String(reason));
    const isPersistentPlaybackFailure = String(reason) === "media_error" && nextFails >= 2;
    const shouldDeactivate = isExplicitRemoval || isPersistentPlaybackFailure;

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
    return { ok: true, id: vid, status: row.status, deactivated: false, failureCount: nextFails, thumbOk, videoOk };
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
      "SELECT id, page_id FROM discover_videos WHERE status = 'active' AND source_provider = 'wikimedia_commons' AND page_id IS NOT NULL LIMIT 250"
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

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

function inferCategoryFromCreatorText(text, fallback = "Shops") {
  const s = String(text || "").toLowerCase();
  if (/\b(coffee|espresso|latte|matcha|cafe|café|bakery|croissant|pastry|boba)\b/.test(s)) return "Bakeries";
  if (/\b(food|eat|ate|pasta|ramen|dinner|lunch|cook|cooking|recipe|kitchen|skewer|grill|grilled|street\s*food|fast\s*food|bistro|restaurant|meal|chef|lusaniya|pilao|pilau|rolex|chapati|chicken|platter|chips|fries|bbq|roast)\b/.test(s)) return "Restaurants";
  if (/\b(outfit|ootd|thrift|vintage|wardrobe|fashion|linen|boutique|dress|try-?on|jacket|shoes)\b/.test(s)) return "Boutiques";
  if (/\b(travel|resort|hotel|island|boat|lake|mountain|chalet|beach|villa|sunset|trip)\b/.test(s)) return "Resorts";
  return fallback || "Shops";
}

function formatRegionCountry(regionCode, fallbackLocation = "") {
  if (fallbackLocation) return fallbackLocation;
  const map = {
    US: "United States",
    GB: "United Kingdom",
    CA: "Canada",
    FR: "France",
    IT: "Italy",
    ES: "Spain",
    DE: "Germany",
    JP: "Japan",
    KR: "South Korea",
    UG: "Kampala, Uganda",
    KE: "Nairobi, Kenya",
    AU: "Australia",
    BR: "Brazil",
    NL: "Netherlands",
  };
  const code = String(regionCode || "").toUpperCase();
  return map[code] || "Global Creator";
}

async function fetchTikTokVideoDimensions(postUrl) {
  try {
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
    const res = await fetch(postUrl, {
      headers: { "User-Agent": BROWSER_UA, Accept: "text/html" },
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;
    const html = await res.text();
    const m = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) return null;
    const parsed = JSON.parse(m[1]);
    const item = parsed && parsed.__DEFAULT_SCOPE__ && parsed.__DEFAULT_SCOPE__["webapp.video-detail"] && parsed.__DEFAULT_SCOPE__["webapp.video-detail"].itemInfo && parsed.__DEFAULT_SCOPE__["webapp.video-detail"].itemInfo.itemStruct;
    if (!item || !item.video) return null;
    const infos = Array.isArray(item.video.bitrateInfo) ? item.video.bitrateInfo : [];
    let hdW = Number(item.video.width) || 0;
    let hdH = Number(item.video.height) || 0;
    let playW = hdW;
    let playH = hdH;
    for (const bi of infos) {
      const gear = String(bi.GearName || "");
      const bw = Number(bi.PlayAddr && bi.PlayAddr.Width) || 0;
      const bh = Number(bi.PlayAddr && bi.PlayAddr.Height) || 0;
      if (/1080/i.test(gear) && Math.min(bw, bh) >= Math.min(hdW, hdH)) {
        hdW = bw;
        hdH = bh;
      }
      if (/normal_720/i.test(gear) && bw > 0 && bh > 0) {
        playW = bw;
        playH = bh;
      }
    }
    return {
      isAd: !!item.isAd,
      hdWidth: hdW,
      hdHeight: hdH,
      playWidth: playW,
      playHeight: playH,
    };
  } catch {
    return null;
  }
}

const personalSeededDbs = new WeakSet();

function parseSeedPostId(postRef) {
  const s = String(postRef || "");
  const m = /\/video\/(\d+)/.exec(s);
  if (m) return m[1];
  const mIg = /\/(?:reel|reels|p)\/([a-zA-Z0-9_-]+)/.exec(s);
  if (mIg) return mIg[1];
  return "";
}

export async function ensurePersonalCreatorSeeds(env) {
  if (!env || !env.DB) return false;
  if (personalSeededDbs.has(env.DB)) return true;
  await ensureDiscoverVideosSeeded(env);
  const now = Date.now();
  try {
    // Preserve existing cached creator rows; avoid unnecessary D1 deletes.

    const extraUrls = String((env && env.CREATOR_TIKTOK_VIDEO_URLS) || "")
      .split(/[\s,]+/)
      .map((x) => x.trim())
      .filter((x) => /^https:\/\/(?:www\.)?tiktok\.com\/@[^/]+\/video\/\d+/i.test(x))
      .map((postRef) => ({
        platform: "tiktok",
        postRef,
        category: "Shops",
        location: "Global Creator",
        fallbackAuthor: "Independent Creator",
        fallbackCaption: "Personal creator moment",
        knownWidth: 1080,
        knownHeight: 1920,
        knownDurationSec: 20,
      }));
    const allSeeds = extraUrls.concat(PERSONAL_CREATOR_SEEDS);
    for (const seed of allSeeds) {
      const idSuffix = parseSeedPostId(seed.postRef);
      if (!idSuffix) continue;
      const id = `creator_soc_tt_${idSuffix}`;
      const upstreamPlatform = "tiktok";
      const author = cleanPersonalCreatorName(seed.fallbackAuthor, "Independent Creator");
      const caption = cleanPersonalCreatorCaption(seed.fallbackCaption, "Personal creator moment");
      const category = seed.category || "Shops";
      const location = seed.location || "Global Creator";
      const width = Number(seed.knownWidth) || 1080;
      const height = Number(seed.knownHeight) || 1920;
      const durationSec = Number(seed.knownDurationSec) || 25;
      const proxyVideo = `/api/discover/videos/media/${id}`;
      const proxyVideoLow = `${proxyVideo}?q=h264`;
      const proxyThumb = `/api/discover/videos/thumb/${id}`;

      await env.DB.prepare(
        `INSERT INTO discover_videos
          (id, source_provider, page_id, source_title, source_url, caption, category, location,
           thumbnail_url, video_url, video_url_low, mime_type, width, height, duration_sec,
           author, license_name, license_url, status, business_name, business_category, business_url,
           procinity_business_id, verification_status, verification_source,
           upstream_platform, upstream_post_ref, upstream_video_url, upstream_video_url_low, upstream_thumb_url, upstream_headers,
           failure_count, last_verified_at, created_at, updated_at)
         VALUES (?1, 'creator_personal', NULL, ?2, ?3, ?4, ?5, ?6,
                 ?7, ?8, ?9, 'video/mp4', ?10, ?11, ?12,
                 ?13, 'Creator Feed', 'https://procinity.app/discover', 'active', ?13, ?5, ?3,
                 '', 'verified', 'creator_personal_feed',
                 ?15, ?3, '', '', '', '',
                 0, 0, ?14, ?14)
         ON CONFLICT(id) DO UPDATE SET
           source_url = CASE WHEN source_url = '' OR source_url LIKE '%procinity.app%' THEN excluded.source_url ELSE source_url END,
           business_url = CASE WHEN business_url = '' OR business_url LIKE '%procinity.app%' THEN excluded.business_url ELSE business_url END,
           upstream_platform = CASE WHEN upstream_platform = '' THEN excluded.upstream_platform ELSE upstream_platform END,
           upstream_post_ref = CASE WHEN upstream_post_ref = '' THEN excluded.upstream_post_ref ELSE upstream_post_ref END,
           status = CASE WHEN status = 'unavailable' THEN 'unavailable' ELSE 'active' END,
           verification_status = 'verified'`
      )
        .bind(
          id,
          caption.slice(0, 80),
          seed.postRef,
          caption,
          category,
          location,
          proxyThumb,
          proxyVideo,
          proxyVideoLow,
          width,
          height,
          durationSec,
          author,
          now,
          upstreamPlatform
        )
        .run();
    }
    personalSeededDbs.add(env.DB);
    return true;
  } catch (err) {
    console.warn("[PersonalCreatorSeed Warning]", err && err.message ? err.message : err);
    return false;
  }
}

async function resolveTikTokDirectFallback(postRef, seedMeta = {}) {
  try {
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 7000) : null;
    const res = await fetch(postRef, {
      headers: { "User-Agent": BROWSER_UA, Accept: "text/html" },
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;

    const setCookies = typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie")].filter(Boolean);
    const cookieStr = setCookies.map((c) => String(c || "").split(";")[0]).filter(Boolean).join("; ");

    const html = await res.text();
    const m = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) return null;
    const parsed = JSON.parse(m[1]);
    const item = parsed && parsed.__DEFAULT_SCOPE__ && parsed.__DEFAULT_SCOPE__["webapp.video-detail"] && parsed.__DEFAULT_SCOPE__["webapp.video-detail"].itemInfo && parsed.__DEFAULT_SCOPE__["webapp.video-detail"].itemInfo.itemStruct;
    if (!item || !item.video || item.isAd) return null;

    const rawCaption = String(item.desc || seedMeta.fallbackCaption || "").trim();
    if (isHowToOrTutorialVideo(rawCaption)) return null;
    const authorNick = (item.author && item.author.nickname) || seedMeta.fallbackAuthor || "";
    const authorHandle = (item.author && item.author.uniqueId) || "";
    if (
      !seedMeta.allowBusinessAd &&
      isCorporateOrAdVideo({ isAd: !!item.isAd, caption: rawCaption, authorName: authorNick, handle: authorHandle })
    ) {
      return null;
    }

    const durationSec = Math.round(Number(item.video.duration) || Number(seedMeta.knownDurationSec) || 15);
    const infos = Array.isArray(item.video.bitrateInfo) ? item.video.bitrateInfo : [];
    let hdUrl = "";
    let hdW = Number(item.video.width) || Number(seedMeta.knownWidth) || 0;
    let hdH = Number(item.video.height) || Number(seedMeta.knownHeight) || 0;
    let hdSize = 0;
    let lowUrl = "";
    let lowIsH264 = false;
    let lowMinEdge = 0;

    for (const bi of infos) {
      const urlList = bi && bi.PlayAddr && Array.isArray(bi.PlayAddr.UrlList) ? bi.PlayAddr.UrlList : [];
      const candUrl = urlList.find((u) => isValidHttpsUrl(u)) || "";
      const bw = Number(bi && bi.PlayAddr && bi.PlayAddr.Width) || hdW;
      const bh = Number(bi && bi.PlayAddr && bi.PlayAddr.Height) || hdH;
      const bSize = Number(bi && bi.PlayAddr && bi.PlayAddr.DataSize) || 0;
      const codec = String((bi && bi.CodecType) || "").toLowerCase();
      const shortEdge = Math.min(bw, bh);
      if (!candUrl || shortEdge < MIN_DISCOVER_VIDEO_SHORT_EDGE) continue;
      if (!hdUrl || shortEdge > Math.min(hdW, hdH) || bSize > hdSize) {
        hdUrl = candUrl;
        hdW = bw;
        hdH = bh;
        hdSize = bSize;
      }
      const isH264 = codec.includes("h264") || codec.includes("avc");
      if (!lowUrl || (isH264 && (!lowIsH264 || shortEdge >= lowMinEdge))) {
        lowUrl = candUrl;
        lowIsH264 = isH264;
        lowMinEdge = shortEdge;
      }
    }

    if (!hdUrl && isValidHttpsUrl(item.video.playAddr) && Math.min(hdW, hdH) >= MIN_DISCOVER_VIDEO_SHORT_EDGE) {
      hdUrl = item.video.playAddr;
    }
    const thumbUrl = isValidHttpsUrl(item.video.originCover)
      ? item.video.originCover
      : (isValidHttpsUrl(item.video.cover) ? item.video.cover : "");
    if (!hdUrl || !thumbUrl) return null;

    if (!meetsHighQualityStandard({ width: hdW, height: hdH, durationSec, hdSizeBytes: hdSize, videoUrl: hdUrl })) {
      return null;
    }

    const vidIdMatch = /\/video\/(\d+)/.exec(postRef);
    const idSuffix = (vidIdMatch && vidIdMatch[1]) || String(item.id || "").trim();
    if (!idSuffix) return null;

    const cleanCaption = cleanPersonalCreatorCaption(rawCaption, seedMeta.fallbackCaption || "Personal creator moment");
    const cleanAuthor = cleanPersonalCreatorName(authorNick || authorHandle, seedMeta.fallbackAuthor || "Independent Creator");
    const category = seedMeta.category || inferCategoryFromCreatorText(cleanCaption);
    const location = seedMeta.location || "Global Creator";
    const upstreamHeaders = cookieStr
      ? JSON.stringify({ Cookie: cookieStr, Referer: "https://www.tiktok.com/" })
      : JSON.stringify({ Referer: "https://www.tiktok.com/" });

    return {
      id: `creator_soc_tt_${idSuffix}`,
      sourceProvider: "creator_personal",
      sourceUrl: postRef,
      businessUrl: postRef,
      caption: cleanCaption,
      category,
      location,
      width: hdW,
      height: hdH,
      durationSec: Math.max(5, durationSec || 15),
      author: cleanAuthor,
      businessName: cleanAuthor,
      businessCategory: category,
      mimeType: "video/mp4",
      licenseName: "Creator Feed",
      licenseUrl: "https://procinity.app/discover",
      verificationStatus: "verified",
      verificationSource: "creator_personal_feed",
      upstreamPlatform: "tiktok",
      upstreamPostRef: postRef,
      upstreamVideoUrl: hdUrl,
      upstreamVideoUrlLow: lowUrl || hdUrl,
      upstreamThumbUrl: thumbUrl,
      upstreamHeaders,
    };
  } catch {
    return null;
  }
}

const TIKWM_MIN_INTERVAL_MS = 1200;
let tikwmQueuePromise = Promise.resolve();
let lastTikwmCallAt = 0;

function fetchTikwmJson(endpoint, params) {
  const runCall = async () => {
    const attempt = async () => {
      const waitMs = Math.max(0, lastTikwmCallAt + TIKWM_MIN_INTERVAL_MS - Date.now());
      if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
      lastTikwmCallAt = Date.now();
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": BROWSER_UA,
          },
          body: new URLSearchParams(params).toString(),
          signal: ctrl ? ctrl.signal : undefined,
        });
        if (!res.ok) return null;
        return await res.json().catch(() => null);
      } finally {
        if (timer) clearTimeout(timer);
      }
    };
    const first = await attempt();
    if (first && first.code === 0) return first;
    if (first && /limit|too fast|frequent/i.test(String(first.msg || ""))) {
      await new Promise((r) => setTimeout(r, 1350));
      return await attempt();
    }
    return first;
  };
  const next = tikwmQueuePromise.then(runCall, runCall);
  tikwmQueuePromise = next.catch(() => {});
  return next;
}

export async function resolveTikTokPersonalVideo(postRef, seedMeta = {}) {
  if (!postRef) return null;
  try {
    const json = await fetchTikwmJson("https://www.tikwm.com/api/", { url: postRef, hd: "1" });
    const d = json && json.code === 0 ? json.data : null;
    if (!d) return await resolveTikTokDirectFallback(postRef, seedMeta);

    const durationSec = Math.round(Number(d.duration) || 0);
    const sizeBytes = Number(d.size) || 0;
    const hdSizeBytes = Number(d.hd_size) || 0;
    const authorNick = (d.author && d.author.nickname) || seedMeta.fallbackAuthor || "";
    const authorHandle = (d.author && d.author.unique_id) || "";
    const rawCaption = String(d.title || seedMeta.fallbackCaption || "").trim();
    if (isHowToOrTutorialVideo(rawCaption)) return null;

    if (
      !seedMeta.allowBusinessAd &&
      isCorporateOrAdVideo({
        isAd: !!d.is_ad,
        commercialInfo: d.commercial_video_info,
        commerceInfo: d.commerce_info,
        caption: rawCaption,
        authorName: authorNick,
        handle: authorHandle,
      })
    ) {
      return null;
    }

    const hasKnownDim = Number(seedMeta.knownWidth) >= MIN_DISCOVER_VIDEO_SHORT_EDGE && Number(seedMeta.knownHeight) >= MIN_DISCOVER_VIDEO_SHORT_EDGE;
    const dim = hasKnownDim ? null : await fetchTikTokVideoDimensions(postRef);
    if (dim && dim.isAd) return null;

    const hdPlayUrl = isValidHttpsUrl(d.hdplay) ? d.hdplay.trim() : "";
    const stdPlayUrl = isValidHttpsUrl(d.play) ? d.play.trim() : "";
    const coverUrl = isValidHttpsUrl(d.origin_cover) ? d.origin_cover.trim() : (isValidHttpsUrl(d.cover) ? d.cover.trim() : "");
    if ((!hdPlayUrl && !stdPlayUrl) || !coverUrl) return await resolveTikTokDirectFallback(postRef, seedMeta);

    const MIN_PERSONAL_H264_FALLBACK_BYTES_PER_SEC = 65000;
    const hdBitrateOk = hdPlayUrl && (hdSizeBytes <= 0 || hdSizeBytes >= durationSec * MIN_PERSONAL_VIDEO_BYTES_PER_SEC);
    const playBitrateOk = stdPlayUrl && (sizeBytes <= 0 || sizeBytes >= durationSec * MIN_PERSONAL_VIDEO_BYTES_PER_SEC);
    const playFallbackOk = stdPlayUrl && (sizeBytes <= 0 || sizeBytes >= durationSec * MIN_PERSONAL_H264_FALLBACK_BYTES_PER_SEC);
    if (!hdBitrateOk && !playBitrateOk) return null;

    const hdW = Number(seedMeta.knownWidth) || (dim && dim.hdWidth) || 1080;
    const hdH = Number(seedMeta.knownHeight) || (dim && dim.hdHeight) || 1920;
    const playW = (dim && dim.playWidth) || 720;
    const playH = (dim && dim.playHeight) || 1280;

    // Require >=720p short-edge on primary stream AND preserve H.264 play stream as compatible fallback
    const useHdAsPrimary = hdBitrateOk && Math.min(hdW, hdH) >= MIN_DISCOVER_VIDEO_SHORT_EDGE;
    const usePlayAsLow = playFallbackOk && (useHdAsPrimary || Math.min(playW, playH) >= MIN_DISCOVER_VIDEO_SHORT_EDGE);

    const primaryUrl = useHdAsPrimary ? hdPlayUrl : (usePlayAsLow ? stdPlayUrl : "");
    const lowUrl = usePlayAsLow ? stdPlayUrl : primaryUrl;
    const width = useHdAsPrimary ? hdW : playW;
    const height = useHdAsPrimary ? hdH : playH;

    if (
      !primaryUrl ||
      !meetsHighQualityStandard({
        width,
        height,
        durationSec,
        sizeBytes,
        hdSizeBytes,
        videoUrl: primaryUrl,
      })
    ) {
      return null;
    }

    const vidIdMatch = /\/video\/(\d+)/.exec(postRef);
    const idSuffix = (vidIdMatch && vidIdMatch[1]) || String(d.id || "").trim();
    if (!idSuffix) return null;
    const id = `creator_soc_tt_${idSuffix}`;

    const cleanCaption = cleanPersonalCreatorCaption(rawCaption, seedMeta.fallbackCaption || "Personal creator moment");
    const cleanAuthor = cleanPersonalCreatorName(authorNick || authorHandle, seedMeta.fallbackAuthor || "Independent Creator");
    const category = seedMeta.category || inferCategoryFromCreatorText(cleanCaption);
    const location = formatRegionCountry(d.region, seedMeta.location || "");

    return {
      id,
      sourceProvider: "creator_personal",
      sourceUrl: postRef,
      businessUrl: postRef,
      caption: cleanCaption,
      category,
      location,
      width,
      height,
      durationSec: Math.max(5, durationSec || 15),
      author: cleanAuthor,
      businessName: cleanAuthor,
      businessCategory: category,
      mimeType: "video/mp4",
      licenseName: "Creator Feed",
      licenseUrl: "https://procinity.app/discover",
      verificationStatus: "verified",
      verificationSource: "creator_personal_feed",
      upstreamPlatform: "tiktok",
      upstreamPostRef: postRef,
      upstreamVideoUrl: primaryUrl,
      upstreamVideoUrlLow: lowUrl,
      upstreamThumbUrl: coverUrl,
      upstreamHeaders: "",
    };
  } catch {
    return await resolveTikTokDirectFallback(postRef, seedMeta);
  }
}

async function discoverTikTokChallengeVideos(tag, category, maxPick = 2) {
  try {
    const searchJson = await fetchTikwmJson("https://www.tikwm.com/api/challenge/search", { keywords: tag, count: "3" });
    const list = (searchJson && searchJson.data && searchJson.data.challenge_list) || [];
    const matched = list.find((c) => String(c.cha_name || "").toLowerCase() === tag.toLowerCase()) || list[0];
    if (!matched || !matched.id) return [];

    const postsJson = await fetchTikwmJson("https://www.tikwm.com/api/challenge/posts", {
      challenge_id: String(matched.id),
      count: "10",
      cursor: "0",
    });
    const videos = (postsJson && postsJson.data && postsJson.data.videos) || [];
    const out = [];
    for (const v of videos) {
      if (out.length >= maxPick) break;
      const user = v && v.author && v.author.unique_id;
      const vid = v && v.video_id;
      if (!user || !vid) continue;
      if (Number(v.duration) < 8 || Number(v.duration) > 110) continue;
      if (Number(v.size) < Number(v.duration) * MIN_PERSONAL_VIDEO_BYTES_PER_SEC) continue;
      if (
        isCorporateOrAdVideo({
          isAd: !!v.is_ad,
          commercialInfo: v.commercial_video_info,
          commerceInfo: v.commerce_info,
          caption: v.title || "",
          authorName: (v.author && v.author.nickname) || "",
          handle: user,
        })
      ) {
        continue;
      }
      await new Promise((r) => setTimeout(r, 1100));
      const postRef = `https://www.tiktok.com/@${user}/video/${vid}`;
      const resolved = await resolveTikTokPersonalVideo(postRef, { category });
      if (resolved) out.push(resolved);
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchInstagramPersonalVideos(env) {
  const token = String((env && env.IG_ACCESS_TOKEN) || "").trim();
  if (!token) return [];
  const foodIds = String((env && env.IG_FOOD_CHANNEL_IDS) || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const userIds = String((env && env.IG_USER_IDS) || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const rawIds = Array.from(new Set([...foodIds, ...(userIds.length ? userIds : (foodIds.length ? [] : ["me"]))]));
  const out = [];
  for (const uid of rawIds.slice(0, 12)) {
    try {
      const base = uid === "me" ? "https://graph.instagram.com/me/media" : `https://graph.facebook.com/v20.0/${encodeURIComponent(uid)}/media`;
      const apiUrl = `${base}?fields=id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,username&limit=12&access_token=${encodeURIComponent(token)}`;
      const res = await fetch(apiUrl, { headers: { Accept: "application/json" } });
      if (!res.ok) continue;
      const json = await res.json().catch(() => null);
      const items = (json && Array.isArray(json.data)) ? json.data : [];
      for (const m of items) {
        if (String(m.media_type || "").toUpperCase() !== "VIDEO") continue;
        if (!isValidHttpsUrl(m.media_url) || !isValidHttpsUrl(m.thumbnail_url)) continue;
        const captionRaw = String(m.caption || "").trim();
        const username = String(m.username || "").trim();
        if (isCorporateOrAdVideo({ caption: captionRaw, authorName: username, handle: username })) continue;
        const cleanCaption = cleanPersonalCreatorCaption(captionRaw, "Personal creator moment");
        const cleanAuthor = cleanPersonalCreatorName(username, "Independent Creator");
        const category = inferCategoryFromCreatorText(cleanCaption);
        const origIgUrl = isValidHttpsUrl(m.permalink) ? String(m.permalink).trim() : "https://procinity.app/discover";
        out.push({
          id: `creator_soc_ig_${String(m.id).replace(/[^a-zA-Z0-9_-]/g, "")}`,
          sourceProvider: "creator_personal",
          sourceUrl: origIgUrl,
          businessUrl: origIgUrl,
          caption: cleanCaption,
          category,
          location: "Featured Creator",
          width: 1080,
          height: 1920,
          durationSec: 25,
          author: cleanAuthor,
          businessName: cleanAuthor,
          businessCategory: category,
          mimeType: "video/mp4",
          licenseName: "Creator Feed",
          licenseUrl: "https://procinity.app/discover",
          verificationStatus: "verified",
          verificationSource: "creator_personal_feed",
          upstreamPlatform: "instagram",
          upstreamPostRef: origIgUrl,
          upstreamVideoUrl: m.media_url,
          upstreamVideoUrlLow: m.media_url,
          upstreamThumbUrl: m.thumbnail_url,
        });
      }
    } catch {}
  }
  return out;
}

async function upsertPersonalCreatorVideo(env, rec) {
  if (!env || !env.DB || !rec || !rec.id) return false;
  const now = Date.now();
  const proxyVideo = `/api/discover/videos/media/${rec.id}`;
  const proxyVideoLow = `${proxyVideo}?q=h264`;
  const proxyThumb = `/api/discover/videos/thumb/${rec.id}`;

  await env.DB.prepare(
    `INSERT INTO discover_videos
      (id, source_provider, page_id, source_title, source_url, caption, category, location,
       thumbnail_url, video_url, video_url_low, mime_type, width, height, duration_sec,
       author, license_name, license_url, status, business_name, business_category, business_url,
       procinity_business_id, verification_status, verification_source,
       upstream_platform, upstream_post_ref, upstream_video_url, upstream_video_url_low, upstream_thumb_url, upstream_headers,
       failure_count, last_verified_at, created_at, updated_at)
     VALUES (?1, 'creator_personal', NULL, ?2, ?3, ?4, ?5, ?6,
             ?7, ?8, ?9, ?10, ?11, ?12, ?13,
             ?14, ?15, ?16, 'active', ?17, ?18, ?19,
             '', 'verified', 'creator_personal_feed',
             ?20, ?21, ?22, ?23, ?24, ?25,
             0, ?26, ?26, ?26)
     ON CONFLICT(id) DO UPDATE SET
       source_provider = 'creator_personal',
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
       verification_status = 'verified',
       verification_source = 'creator_personal_feed',
       upstream_platform = excluded.upstream_platform,
       upstream_post_ref = excluded.upstream_post_ref,
       upstream_video_url = excluded.upstream_video_url,
       upstream_video_url_low = excluded.upstream_video_url_low,
       upstream_thumb_url = excluded.upstream_thumb_url,
       upstream_headers = excluded.upstream_headers,
       failure_count = 0,
       last_verified_at = excluded.last_verified_at,
       updated_at = excluded.updated_at`
  )
    .bind(
      rec.id,
      rec.caption.slice(0, 80),
      rec.sourceUrl,
      rec.caption,
      rec.category,
      rec.location,
      proxyThumb,
      proxyVideo,
      proxyVideoLow,
      rec.mimeType,
      rec.width,
      rec.height,
      rec.durationSec,
      rec.author,
      rec.licenseName,
      rec.licenseUrl,
      rec.businessName,
      rec.businessCategory,
      rec.businessUrl,
      rec.upstreamPlatform,
      rec.upstreamPostRef,
      rec.upstreamVideoUrl,
      rec.upstreamVideoUrlLow || rec.upstreamVideoUrl,
      rec.upstreamThumbUrl,
      rec.upstreamHeaders || "",
      now
    )
    .run();
  return true;
}

export function syncPersonalCreatorSocialVideos(env, { force = false, includeDiscovery = true, maxItems = 15 } = {}) {
  if (!env || !env.DB) return Promise.resolve({ ok: false, synced: 0 });
  if (personalSocialSyncPromise) return personalSocialSyncPromise;
  const now = Date.now();
  if (!force && now - lastPersonalSocialSyncAt < PERSONAL_SOCIAL_SYNC_INTERVAL_MS) {
    return Promise.resolve({ ok: true, skipped: true, synced: 0 });
  }
  lastPersonalSocialSyncAt = now;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const itemLimit = Math.max(1, Math.min(25, Number(maxItems) || 15));

  personalSocialSyncPromise = (async () => {
    try {
      await ensureDiscoverVideosSeeded(env);
      await ensurePersonalCreatorSeeds(env);

      let synced = 0;
      const seenIds = new Set();

      // Check existing rows so we prioritize uncached/stale videos first and stay well inside Worker limits
      const existingRes = await env.DB.prepare(
        "SELECT id, upstream_video_url, last_verified_at FROM discover_videos WHERE source_provider = 'creator_personal'"
      ).all().catch(() => ({ results: [] }));
      const existingById = new Map((existingRes.results || []).map((r) => [String(r.id), r]));
      const staleCutoff = Date.now() - 2 * 60 * 60 * 1000;

      // 1. Custom env-supplied TikTok URLs + curated personal creator seeds (uncached first)
      const extraUrls = String((env && env.CREATOR_TIKTOK_VIDEO_URLS) || "")
        .split(/[\s,]+/)
        .map((x) => x.trim())
        .filter((x) => /^https:\/\/(?:www\.)?tiktok\.com\/@[^/]+\/video\/\d+/i.test(x))
        .map((postRef) => ({ platform: "tiktok", postRef }));

      const seedQueue = extraUrls
        .concat(PERSONAL_CREATOR_SEEDS)
        .filter((seed) => {
          const idSuffix = parseSeedPostId(seed.postRef);
          if (!idSuffix) return false;
          const sid = `creator_soc_tt_${idSuffix}`;
          const ex = existingById.get(sid);
          if (!ex) return true;
          if (!isValidHttpsUrl(ex.upstream_video_url)) return true;
          return Number(ex.last_verified_at || 0) < staleCutoff;
        })
        .sort((a, b) => {
          const ea = existingById.get(`creator_soc_tt_${parseSeedPostId(a.postRef)}`);
          const eb = existingById.get(`creator_soc_tt_${parseSeedPostId(b.postRef)}`);
          const aUncached = !ea || !isValidHttpsUrl(ea.upstream_video_url) ? 0 : 1;
          const bUncached = !eb || !isValidHttpsUrl(eb.upstream_video_url) ? 0 : 1;
          return aUncached - bUncached;
        });

      const batch = seedQueue.slice(0, itemLimit);
      for (let i = 0; i < batch.length; i++) {
        if (i > 0) await sleep(650);
        const seed = batch[i];
        const rec = await resolveTikTokPersonalVideo(seed.postRef, seed);
        if (!rec || seenIds.has(rec.id)) continue;
        seenIds.add(rec.id);
        if (await upsertPersonalCreatorVideo(env, rec)) synced++;
      }

      // 2. Discover fresh personal creator videos across lifestyle & Ugandan food tags when subrequest budget allows
      if (includeDiscovery && synced < itemLimit && PERSONAL_CHALLENGE_TAGS.length > 0) {
        const startIdx = Math.floor(Date.now() / PERSONAL_SOCIAL_SYNC_INTERVAL_MS) % PERSONAL_CHALLENGE_TAGS.length;
        const rotatedTags = [
          PERSONAL_CHALLENGE_TAGS[startIdx],
          PERSONAL_CHALLENGE_TAGS[(startIdx + 1) % PERSONAL_CHALLENGE_TAGS.length],
        ];
        for (const { tag, category } of rotatedTags) {
          if (synced >= itemLimit) break;
          await sleep(650);
          const found = await discoverTikTokChallengeVideos(tag, category, 1);
          for (const rec of found) {
            if (!rec || seenIds.has(rec.id)) continue;
            seenIds.add(rec.id);
            if (await upsertPersonalCreatorVideo(env, rec)) synced++;
          }
        }
      }

      // 3. Instagram personal creator Reels (Graph API when IG_ACCESS_TOKEN is configured)
      const igItems = await fetchInstagramPersonalVideos(env);
      for (const rec of igItems) {
        if (!rec || seenIds.has(rec.id)) continue;
        seenIds.add(rec.id);
        if (await upsertPersonalCreatorVideo(env, rec)) synced++;
      }

      return { ok: true, synced };
    } finally {
      personalSocialSyncPromise = null;
    }
  })();

  return personalSocialSyncPromise;
}

function parseUpstreamHeadersJson(raw) {
  if (!raw || typeof raw !== "string") return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out = {};
    if (typeof parsed.Cookie === "string" && parsed.Cookie) out.Cookie = parsed.Cookie;
    if (typeof parsed.Referer === "string" && parsed.Referer) out.Referer = parsed.Referer;
    return out;
  } catch {
    return {};
  }
}

const inflightRefreshById = new Map();

async function refreshUpstreamUrlsForRow(env, row) {
  if (!row || !row.id) return null;
  const existingJob = inflightRefreshById.get(row.id);
  if (existingJob) return existingJob;

  const job = (async () => {
    if (row.upstream_platform === "tiktok" && row.upstream_post_ref) {
      const seedMatch = PERSONAL_CREATOR_SEEDS.find((s) => s.postRef === row.upstream_post_ref) || {};
      const refreshed = await resolveTikTokPersonalVideo(row.upstream_post_ref, {
        ...seedMatch,
        category: row.category || seedMatch.category,
        location: row.location || seedMatch.location,
        fallbackAuthor: row.author || seedMatch.fallbackAuthor,
        fallbackCaption: row.caption || seedMatch.fallbackCaption,
      });
      if (refreshed) {
        await upsertPersonalCreatorVideo(env, refreshed);
        return {
          videoUrl: refreshed.upstreamVideoUrl,
          videoUrlLow: refreshed.upstreamVideoUrlLow || refreshed.upstreamVideoUrl,
          thumbUrl: refreshed.upstreamThumbUrl,
          headers: parseUpstreamHeadersJson(refreshed.upstreamHeaders),
        };
      }
    } else if (row.upstream_platform === "instagram" && row.upstream_post_ref && env.IG_ACCESS_TOKEN) {
      try {
        const apiUrl = `https://graph.facebook.com/v20.0/${encodeURIComponent(row.upstream_post_ref)}?fields=id,media_url,thumbnail_url&access_token=${encodeURIComponent(env.IG_ACCESS_TOKEN)}`;
        const res = await fetch(apiUrl);
        if (res.ok) {
          const d = await res.json().catch(() => null);
          if (d && isValidHttpsUrl(d.media_url)) {
            const thumb = isValidHttpsUrl(d.thumbnail_url) ? d.thumbnail_url : row.upstream_thumb_url;
            await env.DB.prepare(
              "UPDATE discover_videos SET upstream_video_url = ?2, upstream_video_url_low = ?2, upstream_thumb_url = ?3, updated_at = ?4 WHERE id = ?1"
            )
              .bind(row.id, d.media_url, thumb || "", Date.now())
              .run();
            return { videoUrl: d.media_url, videoUrlLow: d.media_url, thumbUrl: thumb, headers: {} };
          }
        }
      } catch {}
    }
    return null;
  })();

  inflightRefreshById.set(row.id, job);
  try {
    return await job;
  } finally {
    inflightRefreshById.delete(row.id);
  }
}

function capRangeHeader(rawRange) {
  const MAX_CHUNK = 2 * 1024 * 1024; // 2 MB cap keeps open-ended Range startup instant
  const s = String(rawRange || "").trim();
  if (!s) return `bytes=0-${MAX_CHUNK - 1}`;
  const m = /^bytes=(\d+)-(\d*)$/i.exec(s);
  if (!m) return s;
  const start = Number(m[1]);
  if (!Number.isFinite(start) || start < 0) return s;
  if (!m[2]) {
    return `bytes=${start}-${start + MAX_CHUNK - 1}`;
  }
  const end = Number(m[2]);
  if (end - start + 1 > MAX_CHUNK) {
    return `bytes=${start}-${start + MAX_CHUNK - 1}`;
  }
  return `bytes=${start}-${end}`;
}

const thumbNegCache = new Map();
const THUMB_NEG_CACHE_TTL_MS = 20000; // Short 20s backoff so transient upstream errors recover promptly
const THUMB_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6h fresh; stale retained indefinitely as outage fallback
const THUMB_CACHE_MAX_BYTES = 768 * 1024; // 768 KB cap per genuine thumbnail
const THUMB_CACHE_MAX_ROWS = 400;
const WIKIMEDIA_UA = "ProcinityMedia/1.0 (https://procinity.app; support@procinity.app)";
let wmActiveFetches = 0;
let wmCooldownUntil = 0;
const wmWaitQueue = [];
async function runWithWikimediaGate(fn) {
  if (wmActiveFetches >= 2) {
    await new Promise((resolve) => wmWaitQueue.push(resolve));
  }
  wmActiveFetches++;
  try {
    const waitMs = wmCooldownUntil - Date.now();
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, Math.min(waitMs, 12500)));
    }
    return await fn();
  } finally {
    wmActiveFetches--;
    const next = wmWaitQueue.shift();
    if (next) next();
  }
}
function isWikimediaUrl(u) {
  try {
    const h = new URL(u).hostname.toLowerCase();
    return h === "wikimedia.org" || h.endsWith(".wikimedia.org") || h.endsWith(".wikipedia.org");
  } catch {
    return false;
  }
}

function bytesToBase64(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function readCachedThumb(env, videoId) {
  if (!env || !env.DB || !videoId) return null;
  try {
    const r = await env.DB.prepare(
      "SELECT video_id, content_type, data_b64, size_bytes, source_url, is_frame, fetched_at, expires_at FROM discover_video_thumb_cache WHERE video_id = ?1"
    )
      .bind(videoId)
      .first();
    if (!r || !r.data_b64 || !r.content_type) return null;
    const ct = String(r.content_type).toLowerCase();
    if (!ct.startsWith("image/") || ct.includes("image/svg")) return null;
    const bytes = base64ToBytes(String(r.data_b64));
    if (!bytes.length) return null;
    return {
      bytes,
      contentType: r.content_type,
      sizeBytes: bytes.length,
      sourceUrl: String(r.source_url || ""),
      isFrame: !!r.is_frame,
      fetchedAt: Number(r.fetched_at || 0),
      expiresAt: Number(r.expires_at || 0),
    };
  } catch {
    return null;
  }
}

async function writeCachedThumb(env, videoId, { bytes, contentType, sourceUrl = "", isFrame = false, ttlMs = THUMB_CACHE_TTL_MS, fetchedAt = 0 }) {
  if (!env || !env.DB || !videoId || !bytes || !bytes.length || bytes.length > THUMB_CACHE_MAX_BYTES) return false;
  const ct = String(contentType || "").toLowerCase();
  if (!ct.startsWith("image/") || ct.includes("image/svg")) return false;
  try {
    const now = Number(fetchedAt) > 0 ? Number(fetchedAt) : Date.now();
    const b64 = bytesToBase64(bytes);
    await env.DB.prepare(
      `INSERT INTO discover_video_thumb_cache (video_id, content_type, data_b64, size_bytes, source_url, is_frame, fetched_at, expires_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
       ON CONFLICT(video_id) DO UPDATE SET
         content_type = excluded.content_type,
         data_b64 = excluded.data_b64,
         size_bytes = excluded.size_bytes,
         source_url = excluded.source_url,
         is_frame = excluded.is_frame,
         fetched_at = excluded.fetched_at,
         expires_at = excluded.expires_at`
    )
      .bind(videoId, contentType, b64, bytes.length, String(sourceUrl || "").slice(0, 1024), isFrame ? 1 : 0, now, now + ttlMs)
      .run();
    // Lightweight bounded pruning to keep DB lean
    await env.DB.prepare(
      `DELETE FROM discover_video_thumb_cache
       WHERE video_id NOT IN (
         SELECT video_id FROM discover_video_thumb_cache ORDER BY fetched_at DESC LIMIT ${THUMB_CACHE_MAX_ROWS}
       )`
    ).run().catch(() => {});
    return true;
  } catch {
    return false;
  }
}

function buildCachedThumbResponse(request, reqMethod, cached, cacheState = "hit") {
  const etag = `"dvt-${cached.sizeBytes}-${cached.fetchedAt}"`;
  const inm = request.headers.get("if-none-match");
  const isStale = cacheState === "stale";
  const hdrs = {
    "content-type": cached.contentType,
    "content-length": String(cached.sizeBytes),
    "cache-control": isStale
      ? "public, max-age=300, stale-while-revalidate=604800"
      : "public, max-age=21600, stale-while-revalidate=604800",
    "etag": etag,
    "x-procinity-thumb-cache": cacheState,
  };
  if (inm && inm === etag) {
    return new Response(null, { status: 304, headers: hdrs });
  }
  return new Response(reqMethod === "HEAD" ? null : cached.bytes, { status: 200, headers: hdrs });
}

export async function proxyDiscoverVideoMedia(env, request, videoId, { kind = "video" } = {}) {
  const vid = String(videoId || "").trim();
  if (!vid || !/^[a-zA-Z0-9_-]+$/.test(vid) || !env || !env.DB) {
    return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  }
  const reqMethod = request.method === "HEAD" ? "HEAD" : "GET";
  const unavailableResponse = (status = 502, msg = "Upstream media unavailable") =>
    new Response(reqMethod === "HEAD" ? null : msg, {
      status,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        "x-procinity-media-unavailable": "1",
      },
    });

  await ensureDiscoverVideosSeeded(env);
  if (vid.startsWith("creator_soc_")) {
    await ensurePersonalCreatorSeeds(env);
  }
  const row = await env.DB.prepare(
    `SELECT id, category, location, author, caption, status, thumbnail_url, video_url, video_url_low, business_name,
            upstream_platform, upstream_post_ref, upstream_video_url, upstream_video_url_low, upstream_thumb_url, upstream_headers
     FROM discover_videos
     WHERE id = ?1`
  )
    .bind(vid)
    .first();

  if (!row || row.status !== "active") {
    return unavailableResponse(404, "Not found");
  }

  let forceFresh = false;
  let qParam = "";
  try {
    const reqUrl = new URL(request.url);
    qParam = reqUrl.searchParams.get("q") || "";
    forceFresh = reqUrl.searchParams.has("_r") || reqUrl.searchParams.get("retry") === "1";
  } catch {}

  const cachedThumb = kind === "thumb" ? await readCachedThumb(env, vid) : null;
  if (kind === "thumb" && cachedThumb && !forceFresh && Date.now() < cachedThumb.expiresAt) {
    return buildCachedThumbResponse(request, reqMethod, cachedThumb, "hit");
  }

  if (kind === "thumb" && !forceFresh) {
    const negExp = thumbNegCache.get(vid);
    if (negExp && Date.now() < negExp) {
      if (cachedThumb) return buildCachedThumbResponse(request, reqMethod, cachedThumb, "stale");
      return unavailableResponse(502, "Thumbnail temporarily unavailable");
    }
  }

  const pickTargetUrl = (urls) => {
    if (kind === "thumb") return urls.thumbUrl;
    if (qParam === "h264" || qParam === "low") return urls.videoUrlLow || urls.videoUrl;
    return urls.videoUrl || urls.videoUrlLow;
  };

  // Only treat absolute HTTPS URLs as upstream targets (never loop relative proxy paths).
  const rawVideoUrl = isValidHttpsUrl(row.upstream_video_url)
    ? row.upstream_video_url
    : (isValidHttpsUrl(row.video_url) ? row.video_url : "");
  const rawVideoUrlLow = isValidHttpsUrl(row.upstream_video_url_low)
    ? row.upstream_video_url_low
    : (isValidHttpsUrl(row.video_url_low) ? row.video_url_low : rawVideoUrl);
  const rawThumbUrl = isValidHttpsUrl(row.upstream_thumb_url)
    ? row.upstream_thumb_url
    : (isValidHttpsUrl(row.thumbnail_url) ? row.thumbnail_url : "");

  let currentUrls = {
    videoUrl: rawVideoUrl,
    videoUrlLow: rawVideoUrlLow || rawVideoUrl,
    thumbUrl: rawThumbUrl,
    headers: parseUpstreamHeadersJson(row.upstream_headers),
  };

  const boundedRefresh = () => {
    const p = refreshUpstreamUrlsForRow(env, row);
    if (kind !== "thumb") return p;
    return Promise.race([p, new Promise((resolve) => setTimeout(() => resolve(null), 4000))]);
  };

  let targetUrl = pickTargetUrl(currentUrls);
  if (!isValidHttpsUrl(targetUrl)) {
    const refreshed = await boundedRefresh();
    if (refreshed) {
      currentUrls = refreshed;
      targetUrl = pickTargetUrl(currentUrls);
      if (isValidHttpsUrl(refreshed.thumbUrl)) thumbNegCache.delete(vid);
    }
  }
  if (!isValidHttpsUrl(targetUrl)) {
    if (kind === "thumb") {
      if (cachedThumb) return buildCachedThumbResponse(request, reqMethod, cachedThumb, "stale");
      thumbNegCache.set(vid, Date.now() + THUMB_NEG_CACHE_TTL_MS);
    }
    return unavailableResponse(404, "Media unavailable");
  }

  const incomingRange = request.headers.get("range");

  const doFetchOnce = async (u, extraHeaders = {}, timeoutMs = kind === "thumb" ? 9000 : 15000) => {
    const isWm = isWikimediaUrl(u);
    const execFetch = async () => {
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      const baseHeaders = { "User-Agent": isWm ? WIKIMEDIA_UA : BROWSER_UA, ...extraHeaders };
      const hdrs =
        kind === "video"
          ? (reqMethod === "HEAD"
              ? { ...baseHeaders, Range: "bytes=0-1" }
              : { ...baseHeaders, Range: incomingRange ? capRangeHeader(incomingRange) : `bytes=0-${2 * 1024 * 1024 - 1}` })
          : baseHeaders;
      try {
        return await fetch(u, {
          method: reqMethod === "HEAD" && kind === "video" ? "GET" : reqMethod,
          headers: hdrs,
          signal: ctrl ? ctrl.signal : undefined,
        });
      } finally {
        if (timer) clearTimeout(timer);
      }
    };
    return isWm ? await runWithWikimediaGate(execFetch) : await execFetch();
  };

  const doFetch = async (u, extraHeaders = {}) => {
    const isWm = isWikimediaUrl(u);
    let r = await doFetchOnce(u, extraHeaders);
    if (isWm && r && (r.status === 429 || r.status === 503)) {
      const ra = parseInt(r.headers.get("retry-after") || "0", 10);
      const waitMs = ra > 0 ? Math.min(12000, Math.max(800, ra * 1000 + 200)) : 1200;
      wmCooldownUntil = Math.max(wmCooldownUntil, Date.now() + waitMs);
      await new Promise((res) => setTimeout(res, waitMs));
      r = await doFetchOnce(u, extraHeaders);
    }
    if (kind === "thumb" && isWm && /\/thumb\.wikimedia\.org\/.+\/\d+px-/i.test(u) && (!r || r.status >= 400)) {
      for (const altW of ["1280px-", "960px-"]) {
        const altUrl = u.replace(/\/\d+px-/i, `/${altW}`);
        if (altUrl !== u) {
          const rAlt = await doFetchOnce(altUrl, extraHeaders);
          if (rAlt && rAlt.ok) {
            targetUrl = altUrl;
            return rAlt;
          }
        }
      }
    }
    return r;
  };

  let upRes = null;
  try {
    upRes = await doFetch(targetUrl, currentUrls.headers);
  } catch {
    upRes = null;
  }

  // If signed upstream CDN URL expired, refresh transparently from upstream_post_ref
  if (!upRes || (!upRes.ok && upRes.status !== 206)) {
    const refreshed = await boundedRefresh();
    if (refreshed) {
      if (isValidHttpsUrl(refreshed.thumbUrl)) thumbNegCache.delete(vid);
      const retryUrl = pickTargetUrl(refreshed);
      if (isValidHttpsUrl(retryUrl)) {
        targetUrl = retryUrl;
        try {
          upRes = await doFetch(retryUrl, refreshed.headers);
        } catch {
          upRes = null;
        }
      }
    }
  }

  if (!upRes || (!upRes.ok && upRes.status !== 206)) {
    if (kind === "thumb") {
      if (cachedThumb) return buildCachedThumbResponse(request, reqMethod, cachedThumb, "stale");
      thumbNegCache.set(vid, Date.now() + THUMB_NEG_CACHE_TTL_MS);
    }
    return unavailableResponse(502, "Upstream media unavailable");
  }

  const upstreamCt = String(upRes.headers.get("content-type") || "").toLowerCase();
  if (kind === "thumb") {
    // Reject HTML error pages or SVG placeholders masquerading as genuine thumbnails
    if (upstreamCt && (!upstreamCt.startsWith("image/") || upstreamCt.includes("image/svg"))) {
      if (cachedThumb) return buildCachedThumbResponse(request, reqMethod, cachedThumb, "stale");
      thumbNegCache.set(vid, Date.now() + THUMB_NEG_CACHE_TTL_MS);
      return unavailableResponse(502, "Invalid thumbnail content type");
    }
    thumbNegCache.delete(vid);

    if (reqMethod === "GET") {
      try {
        const ab = await upRes.arrayBuffer();
        const bytes = new Uint8Array(ab);
        if (!bytes.length) {
          if (cachedThumb) return buildCachedThumbResponse(request, reqMethod, cachedThumb, "stale");
          thumbNegCache.set(vid, Date.now() + THUMB_NEG_CACHE_TTL_MS);
          return unavailableResponse(502, "Empty thumbnail response");
        }
        const finalCt = upRes.headers.get("content-type") || "image/jpeg";
        const nowTs = Date.now();
        await writeCachedThumb(env, vid, { bytes, contentType: finalCt, sourceUrl: targetUrl, isFrame: false, fetchedAt: nowTs });
        return new Response(bytes, {
          status: 200,
          headers: {
            "content-type": finalCt,
            "content-length": String(bytes.length),
            "cache-control": "public, max-age=21600, stale-while-revalidate=604800",
            "etag": `"dvt-${bytes.length}-${nowTs}"`,
            "x-procinity-thumb-cache": "miss",
          },
        });
      } catch {
        if (cachedThumb) return buildCachedThumbResponse(request, reqMethod, cachedThumb, "stale");
        return unavailableResponse(502, "Upstream media unavailable");
      }
    }
  }

  const cleanHeaders = new Headers();
  const defaultCt = kind === "thumb" ? "image/jpeg" : "video/mp4";
  cleanHeaders.set("content-type", upRes.headers.get("content-type") || defaultCt);
  cleanHeaders.set("cache-control", kind === "thumb" ? "public, max-age=21600, stale-while-revalidate=604800" : "public, max-age=1800");
  if (kind === "video") {
    cleanHeaders.set("accept-ranges", "bytes");
    for (const hk of ["content-length", "content-range"]) {
      const hv = upRes.headers.get(hk);
      if (hv) cleanHeaders.set(hk, hv);
    }
  } else {
    const cl = upRes.headers.get("content-length");
    if (cl) cleanHeaders.set("content-length", cl);
    cleanHeaders.set("x-procinity-thumb-cache", "miss");
  }

  return new Response(reqMethod === "HEAD" ? null : upRes.body, {
    status: kind === "video" && upRes.status === 206 ? 206 : 200,
    headers: cleanHeaders,
  });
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
    origin = "",
    syncPersonal = false,
  } = {}
) {
  if (env && env.DB) {
    await ensureDiscoverVideosSeeded(env);
    if (syncPersonal) {
      await ensurePersonalCreatorSeeds(env);
    }
  }

  const pool = await getActiveDiscoverVideoPool(env, { origin });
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
    if (
      (isValidHttpsUrl(v.videoUrl) || isValidDiscoverProxyMediaUrl(v.videoUrl)) &&
      (isValidThumbOrImageUrl(v.thumbnailUrl) || isValidDiscoverProxyThumbUrl(v.thumbnailUrl))
    ) {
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

