// Approved external Discover video pool, rotation, recent-history tracking, and health verification.
// Source: Wikimedia Commons MediaWiki API (CC0, Public domain, CC BY, CC BY-SA with attribution).

export const DEFAULT_RECENT_WINDOW = 28;
export const RECENT_HISTORY_TTL_MS = 6 * 60 * 60 * 1000;
export const DISCOVER_VIDEO_MIN_NON_VIDEO_ITEMS = 7;
export const DISCOVER_VIDEO_TARGET_RATIO = 0.125;
export const DISCOVER_VIDEO_MAX_RATIO = 0.15;

export const APPROVED_DISCOVER_VIDEOS = [
  {
    "id": "wm_25955667",
    "sourceProvider": "wikimedia_commons",
    "pageId": 25955667,
    "sourceTitle": "File:Latte art leaf - 01.ogv",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Latte_art_leaf_-_01.ogv",
    "caption": "Pouring steamed milk into espresso for a delicate rosetta latte art leaf.",
    "category": "Restaurants",
    "location": "Kampala",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/Latte_art_leaf_-_01.ogv/500px-Latte_art_leaf_-_01.ogv.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5d/Latte_art_leaf_-_01.ogv/Latte_art_leaf_-_01.ogv.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5d/Latte_art_leaf_-_01.ogv/Latte_art_leaf_-_01.ogv.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 720,
    "height": 480,
    "durationSec": 14,
    "author": "Anna Frodesiak",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "status": "active"
  },
  {
    "id": "wm_39842285",
    "sourceProvider": "wikimedia_commons",
    "pageId": 39842285,
    "sourceTitle": "File:Morning Espresso Routine - Progress, Results, Observations and Miscellany.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Morning_Espresso_Routine_-_Progress,_Results,_Observations_and_Miscellany.webm",
    "caption": "Dialing in a fresh morning espresso extraction from freshly ground beans.",
    "category": "Restaurants",
    "location": "San Francisco, CA",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/36/Morning_Espresso_Routine_-_Progress%2C_Results%2C_Observations_and_Miscellany.webm/960px-Morning_Espresso_Routine_-_Progress%2C_Results%2C_Observations_and_Miscellany.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/36/Morning_Espresso_Routine_-_Progress%2C_Results%2C_Observations_and_Miscellany.webm/Morning_Espresso_Routine_-_Progress%2C_Results%2C_Observations_and_Miscellany.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/36/Morning_Espresso_Routine_-_Progress%2C_Results%2C_Observations_and_Miscellany.webm/Morning_Espresso_Routine_-_Progress%2C_Results%2C_Observations_and_Miscellany.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 56,
    "author": "Scott Schiller from San Francisco, CA, USA",
    "licenseName": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
    "status": "active"
  },
  {
    "id": "wm_89397343",
    "sourceProvider": "wikimedia_commons",
    "pageId": 89397343,
    "sourceTitle": "File:Making Gogges.ogv",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Making_Gogges.ogv",
    "caption": "Hand-rolling traditional gogges pasta dough by hand on a wooden board.",
    "category": "Restaurants",
    "location": "Greece",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/Making_Gogges.ogv/500px-Making_Gogges.ogv.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/6f/Making_Gogges.ogv/Making_Gogges.ogv.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/6f/Making_Gogges.ogv/Making_Gogges.ogv.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 480,
    "height": 480,
    "durationSec": 43,
    "author": "Skoulikomirmigotripa",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_146799008",
    "sourceProvider": "wikimedia_commons",
    "pageId": 146799008,
    "sourceTitle": "File:Suya Seller in Ikeja Computer Village Lagos.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm",
    "caption": "Suya street grill vendor roasting spiced skewered beef over open flames.",
    "category": "Restaurants",
    "location": "Ikeja, Lagos",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/99/Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm/960px-Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/99/Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm/Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/99/Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm/Suya_Seller_in_Ikeja_Computer_Village_Lagos.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 640,
    "height": 480,
    "durationSec": 42,
    "author": "Ready Street",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_171182298",
    "sourceProvider": "wikimedia_commons",
    "pageId": 171182298,
    "sourceTitle": "File:Trento Pizza cut with scissors.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Trento_Pizza_cut_with_scissors.webm",
    "caption": "Freshly baked blistered wood-fired pizza sliced tableside with kitchen shears.",
    "category": "Restaurants",
    "location": "Trento, Italy",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/27/Trento_Pizza_cut_with_scissors.webm/960px-Trento_Pizza_cut_with_scissors.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/27/Trento_Pizza_cut_with_scissors.webm/Trento_Pizza_cut_with_scissors.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/27/Trento_Pizza_cut_with_scissors.webm/Trento_Pizza_cut_with_scissors.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 22,
    "author": "Thilo Parg",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_42442228",
    "sourceProvider": "wikimedia_commons",
    "pageId": 42442228,
    "sourceTitle": "File:Rye sourdough starter culture rising.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Rye_sourdough_starter_culture_rising.webm",
    "caption": "Time-lapse of active 100% rye sourdough starter rising before bake day.",
    "category": "Bakeries",
    "location": "Artisan Bakery",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/Rye_sourdough_starter_culture_rising.webm/960px-Rye_sourdough_starter_culture_rising.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b3/Rye_sourdough_starter_culture_rising.webm/Rye_sourdough_starter_culture_rising.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b3/Rye_sourdough_starter_culture_rising.webm/Rye_sourdough_starter_culture_rising.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 724,
    "height": 480,
    "durationSec": 30,
    "author": "David M. Jensen (Storkk)",
    "licenseName": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
    "status": "active"
  },
  {
    "id": "wm_91755256",
    "sourceProvider": "wikimedia_commons",
    "pageId": 91755256,
    "sourceTitle": "File:Bakery.ogv",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Bakery.ogv",
    "caption": "Traditional bakery shaping and pulling warm flatbreads straight from the clay oven.",
    "category": "Bakeries",
    "location": "Kabul",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d6/Bakery.ogv/500px-Bakery.ogv.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d6/Bakery.ogv/Bakery.ogv.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d6/Bakery.ogv/Bakery.ogv.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 640,
    "height": 480,
    "durationSec": 8,
    "author": "Виктор Пинчук",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_43258305",
    "sourceProvider": "wikimedia_commons",
    "pageId": 43258305,
    "sourceTitle": "File:Dettifoss waterfall in Vatnajokull National Park, Iceland.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Dettifoss_waterfall_in_Vatnajokull_National_Park,_Iceland.webm",
    "caption": "Thundering cascade at Dettifoss waterfall framed by misty basalt cliffs.",
    "category": "Resorts",
    "location": "Vatnajökull National Park",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/da/Dettifoss_waterfall_in_Vatnajokull_National_Park%2C_Iceland.webm/960px-Dettifoss_waterfall_in_Vatnajokull_National_Park%2C_Iceland.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/da/Dettifoss_waterfall_in_Vatnajokull_National_Park%2C_Iceland.webm/Dettifoss_waterfall_in_Vatnajokull_National_Park%2C_Iceland.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/da/Dettifoss_waterfall_in_Vatnajokull_National_Park%2C_Iceland.webm/Dettifoss_waterfall_in_Vatnajokull_National_Park%2C_Iceland.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 30,
    "author": "Jason Eppink",
    "licenseName": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
    "status": "active"
  },
  {
    "id": "wm_119835884",
    "sourceProvider": "wikimedia_commons",
    "pageId": 119835884,
    "sourceTitle": "File:MURCHISION FALLS On River NILE.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:MURCHISION_FALLS_On_River_NILE.webm",
    "caption": "The powerful Nile surging through Murchison Falls National Park in Uganda.",
    "category": "Resorts",
    "location": "Murchison Falls, Uganda",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/MURCHISION_FALLS_On_River_NILE.webm/960px-MURCHISION_FALLS_On_River_NILE.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/49/MURCHISION_FALLS_On_River_NILE.webm/MURCHISION_FALLS_On_River_NILE.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/49/MURCHISION_FALLS_On_River_NILE.webm/MURCHISION_FALLS_On_River_NILE.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 9,
    "author": "Chapelle musa",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_147345769",
    "sourceProvider": "wikimedia_commons",
    "pageId": 147345769,
    "sourceTitle": "File:Tailor 3.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Tailor_3.webm",
    "caption": "Bespoke tailor measuring and chalk-marking patterned cloth before cutting.",
    "category": "Boutiques",
    "location": "Accra Newtown, Ghana",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/85/Tailor_3.webm/960px-Tailor_3.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/85/Tailor_3.webm/Tailor_3.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/85/Tailor_3.webm/Tailor_3.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 23,
    "author": "daSupremo",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_147345772",
    "sourceProvider": "wikimedia_commons",
    "pageId": 147345772,
    "sourceTitle": "File:Tailor 6.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Tailor_6.webm",
    "caption": "Tailor stitching custom garments on a classic workshop sewing machine.",
    "category": "Boutiques",
    "location": "Accra Newtown, Ghana",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/62/Tailor_6.webm/960px-Tailor_6.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/62/Tailor_6.webm/Tailor_6.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/62/Tailor_6.webm/Tailor_6.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 66,
    "author": "daSupremo",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_18834218",
    "sourceProvider": "wikimedia_commons",
    "pageId": 18834218,
    "sourceTitle": "File:Armenian Ceramics P1130688.ogv",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Armenian_Ceramics_P1130688.ogv",
    "caption": "Hand-painted ceramic bowls and glazed tableware inside an artisan pottery shop.",
    "category": "Shops",
    "location": "Jerusalem",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/Armenian_Ceramics_P1130688.ogv/960px-Armenian_Ceramics_P1130688.ogv.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ad/Armenian_Ceramics_P1130688.ogv/Armenian_Ceramics_P1130688.ogv.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ad/Armenian_Ceramics_P1130688.ogv/Armenian_Ceramics_P1130688.ogv.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 10,
    "author": "Deror Avi",
    "licenseName": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
    "status": "active"
  },
  {
    "id": "wm_105812531",
    "sourceProvider": "wikimedia_commons",
    "pageId": 105812531,
    "sourceTitle": "File:Eltzegintza prozesua.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Eltzegintza_prozesua.webm",
    "caption": "Potter throwing and shaping wet clay vessels on a spinning wheel.",
    "category": "Shops",
    "location": "Basque Country",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5e/Eltzegintza_prozesua.webm/960px-Eltzegintza_prozesua.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5e/Eltzegintza_prozesua.webm/Eltzegintza_prozesua.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5e/Eltzegintza_prozesua.webm/Eltzegintza_prozesua.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 92,
    "author": "Xslsan6",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_147839057",
    "sourceProvider": "wikimedia_commons",
    "pageId": 147839057,
    "sourceTitle": "File:Ceramics Process at Makerere University.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ceramics_Process_at_Makerere_University.webm",
    "caption": "Ceramics students shaping and glazing pottery vessels at Makerere University.",
    "category": "Shops",
    "location": "Makerere University, Kampala",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/69/Ceramics_Process_at_Makerere_University.webm/960px-Ceramics_Process_at_Makerere_University.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/69/Ceramics_Process_at_Makerere_University.webm/Ceramics_Process_at_Makerere_University.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/69/Ceramics_Process_at_Makerere_University.webm/Ceramics_Process_at_Makerere_University.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 42,
    "author": "Fiktube",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_84311102",
    "sourceProvider": "wikimedia_commons",
    "pageId": 84311102,
    "sourceTitle": "File:Slow Motion Salad - Sony FS700.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Slow_Motion_Salad_-_Sony_FS700.webm",
    "caption": "Crisp leafy salad greens tossed with fresh cherry tomatoes in slow motion.",
    "category": "Supermarkets",
    "location": "Fresh Produce",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b5/Slow_Motion_Salad_-_Sony_FS700.webm/960px-Slow_Motion_Salad_-_Sony_FS700.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b5/Slow_Motion_Salad_-_Sony_FS700.webm/Slow_Motion_Salad_-_Sony_FS700.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b5/Slow_Motion_Salad_-_Sony_FS700.webm/Slow_Motion_Salad_-_Sony_FS700.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 68,
    "author": "Jack Whaley",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_113914934",
    "sourceProvider": "wikimedia_commons",
    "pageId": 113914934,
    "sourceTitle": "File:Vegetable Market (Amman).webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vegetable_Market_(Amman).webm",
    "caption": "Vibrant street vegetable market displays stocked with fresh daily harvests.",
    "category": "Supermarkets",
    "location": "Amman, Jordan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/Vegetable_Market_%28Amman%29.webm/500px-Vegetable_Market_%28Amman%29.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/cc/Vegetable_Market_%28Amman%29.webm/Vegetable_Market_%28Amman%29.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/cc/Vegetable_Market_%28Amman%29.webm/Vegetable_Market_%28Amman%29.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 640,
    "height": 480,
    "durationSec": 27,
    "author": "Виктор Пинчук",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_117975258",
    "sourceProvider": "wikimedia_commons",
    "pageId": 117975258,
    "sourceTitle": "File:Нарезка стейка 02.mpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:%D0%9D%D0%B0%D1%80%D0%B5%D0%B7%D0%BA%D0%B0_%D1%81%D1%82%D0%B5%D0%B9%D0%BA%D0%B0_02.mpg",
    "caption": "Butcher trimming and slicing thick prime ribeye steak cuts to order.",
    "category": "Butchers",
    "location": "Butchery",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/73/%D0%9D%D0%B0%D1%80%D0%B5%D0%B7%D0%BA%D0%B0_%D1%81%D1%82%D0%B5%D0%B9%D0%BA%D0%B0_02.mpg/960px-%D0%9D%D0%B0%D1%80%D0%B5%D0%B7%D0%BA%D0%B0_%D1%81%D1%82%D0%B5%D0%B9%D0%BA%D0%B0_02.mpg.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/73/%D0%9D%D0%B0%D1%80%D0%B5%D0%B7%D0%BA%D0%B0_%D1%81%D1%82%D0%B5%D0%B9%D0%BA%D0%B0_02.mpg/%D0%9D%D0%B0%D1%80%D0%B5%D0%B7%D0%BA%D0%B0_%D1%81%D1%82%D0%B5%D0%B9%D0%BA%D0%B0_02.mpg.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/73/%D0%9D%D0%B0%D1%80%D0%B5%D0%B7%D0%BA%D0%B0_%D1%81%D1%82%D0%B5%D0%B9%D0%BA%D0%B0_02.mpg/%D0%9D%D0%B0%D1%80%D0%B5%D0%B7%D0%BA%D0%B0_%D1%81%D1%82%D0%B5%D0%B9%D0%BA%D0%B0_02.mpg.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 37,
    "author": "Pannet",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_107040261",
    "sourceProvider": "wikimedia_commons",
    "pageId": 107040261,
    "sourceTitle": "File:Person 02 haircut 02.ogg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Person_02_haircut_02.ogg",
    "caption": "Barber shaping a clean fade haircut with precision trimmers in studio.",
    "category": "Services",
    "location": "Barbershop",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/Person_02_haircut_02.ogg/960px-Person_02_haircut_02.ogg.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/17/Person_02_haircut_02.ogg/Person_02_haircut_02.ogg.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/17/Person_02_haircut_02.ogg/Person_02_haircut_02.ogg.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 9,
    "author": "Vctrung",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_83498408",
    "sourceProvider": "wikimedia_commons",
    "pageId": 83498408,
    "sourceTitle": "File:Carpentry 03.ogv",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Carpentry_03.ogv",
    "caption": "Carpenter measuring and fitting precision timber joinery in a woodshop.",
    "category": "Services",
    "location": "Carpentry Workshop",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/95/Carpentry_03.ogv/960px-Carpentry_03.ogv.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/95/Carpentry_03.ogv/Carpentry_03.ogv.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/95/Carpentry_03.ogv/Carpentry_03.ogv.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 22,
    "author": "Mostafameraji",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_22527764",
    "sourceProvider": "wikimedia_commons",
    "pageId": 22527764,
    "sourceTitle": "File:Puerto del Rosario - Tefia - La Alcogida - bread baking (oT) 01.ogv",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Puerto_del_Rosario_-_Tefia_-_La_Alcogida_-_bread_baking_(oT)_01.ogv",
    "caption": "Artisan loaves baking slowly inside a traditional wood-fired stone oven.",
    "category": "Bakeries",
    "location": "Tefía, Fuerteventura",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f7/Puerto_del_Rosario_-_Tefia_-_La_Alcogida_-_bread_baking_%28oT%29_01.ogv/960px-Puerto_del_Rosario_-_Tefia_-_La_Alcogida_-_bread_baking_%28oT%29_01.ogv.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f7/Puerto_del_Rosario_-_Tefia_-_La_Alcogida_-_bread_baking_%28oT%29_01.ogv/Puerto_del_Rosario_-_Tefia_-_La_Alcogida_-_bread_baking_%28oT%29_01.ogv.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f7/Puerto_del_Rosario_-_Tefia_-_La_Alcogida_-_bread_baking_%28oT%29_01.ogv/Puerto_del_Rosario_-_Tefia_-_La_Alcogida_-_bread_baking_%28oT%29_01.ogv.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 846,
    "height": 480,
    "durationSec": 11,
    "author": "Frank Vincentz",
    "licenseName": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
    "status": "active"
  },
  {
    "id": "wm_76293741",
    "sourceProvider": "wikimedia_commons",
    "pageId": 76293741,
    "sourceTitle": "File:Grilled entrecote 20190119 2.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Grilled_entrecote_20190119_2.webm",
    "caption": "Thick-cut entrecote steaks searing over open wood-fire embers.",
    "category": "Butchers",
    "location": "Bouches-du-Rhône, France",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dc/Grilled_entrecote_20190119_2.webm/960px-Grilled_entrecote_20190119_2.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/dc/Grilled_entrecote_20190119_2.webm/Grilled_entrecote_20190119_2.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/dc/Grilled_entrecote_20190119_2.webm/Grilled_entrecote_20190119_2.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 61,
    "author": "Georges Seguin (Okki)",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_148206314",
    "sourceProvider": "wikimedia_commons",
    "pageId": 148206314,
    "sourceTitle": "File:Kente weaving 02.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Kente_weaving_02.webm",
    "caption": "Master weaver crafting intricate handwoven Kente cloth strips on a loom.",
    "category": "Boutiques",
    "location": "Volta Region, Ghana",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Kente_weaving_02.webm/960px-Kente_weaving_02.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/89/Kente_weaving_02.webm/Kente_weaving_02.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/89/Kente_weaving_02.webm/Kente_weaving_02.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 33,
    "author": "daSupremo",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_128654726",
    "sourceProvider": "wikimedia_commons",
    "pageId": 128654726,
    "sourceTitle": "File:Customized shoe making in Sweden.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Customized_shoe_making_in_Sweden.webm",
    "caption": "Handmade bespoke leather footwear crafting in an artisan cobbler workshop.",
    "category": "Boutiques",
    "location": "Sweden",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9d/Customized_shoe_making_in_Sweden.webm/960px-Customized_shoe_making_in_Sweden.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/9d/Customized_shoe_making_in_Sweden.webm/Customized_shoe_making_in_Sweden.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/9d/Customized_shoe_making_in_Sweden.webm/Customized_shoe_making_in_Sweden.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 45,
    "author": "Suyash Dwivedi",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_33419160",
    "sourceProvider": "wikimedia_commons",
    "pageId": 33419160,
    "sourceTitle": "File:Uyghur blacksmiths - Yengisar Flickr.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Uyghur_blacksmiths_-_Yengisar_Flickr.webm",
    "caption": "Traditional blacksmiths hammering and tempering hand-forged metalwork.",
    "category": "Shops",
    "location": "Yengisar",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Uyghur_blacksmiths_-_Yengisar_Flickr.webm/500px-Uyghur_blacksmiths_-_Yengisar_Flickr.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/23/Uyghur_blacksmiths_-_Yengisar_Flickr.webm/Uyghur_blacksmiths_-_Yengisar_Flickr.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/23/Uyghur_blacksmiths_-_Yengisar_Flickr.webm/Uyghur_blacksmiths_-_Yengisar_Flickr.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 640,
    "height": 480,
    "durationSec": 17,
    "author": "https://www.flickr.com/photos/taylorandayumi/",
    "licenseName": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
    "status": "active"
  },
  {
    "id": "wm_155206970",
    "sourceProvider": "wikimedia_commons",
    "pageId": 155206970,
    "sourceTitle": "File:Gof a Gweithiwr Metrel Ray Burrell Metal Fabricator and Blacksmith.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Gof_a_Gweithiwr_Metrel_Ray_Burrell_Metal_Fabricator_and_Blacksmith.webm",
    "caption": "Metal fabrication workshop welding custom steel hardware pieces.",
    "category": "Shops",
    "location": "Ceredigion, Wales",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/Gof_a_Gweithiwr_Metrel_Ray_Burrell_Metal_Fabricator_and_Blacksmith.webm/960px-Gof_a_Gweithiwr_Metrel_Ray_Burrell_Metal_Fabricator_and_Blacksmith.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/49/Gof_a_Gweithiwr_Metrel_Ray_Burrell_Metal_Fabricator_and_Blacksmith.webm/Gof_a_Gweithiwr_Metrel_Ray_Burrell_Metal_Fabricator_and_Blacksmith.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/49/Gof_a_Gweithiwr_Metrel_Ray_Burrell_Metal_Fabricator_and_Blacksmith.webm/Gof_a_Gweithiwr_Metrel_Ray_Burrell_Metal_Fabricator_and_Blacksmith.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 18,
    "author": "Rupertmaesglas",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "status": "active"
  },
  {
    "id": "wm_4107153",
    "sourceProvider": "wikimedia_commons",
    "pageId": 4107153,
    "sourceTitle": "File:Dominica-roseau-farmers-market.ogv",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Dominica-roseau-farmers-market.ogv",
    "caption": "Morning open-air farmers market stalls brimming with fresh tropical produce.",
    "category": "Supermarkets",
    "location": "Roseau, Dominica",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/Dominica-roseau-farmers-market.ogv/500px-Dominica-roseau-farmers-market.ogv.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/8e/Dominica-roseau-farmers-market.ogv/Dominica-roseau-farmers-market.ogv.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/8e/Dominica-roseau-farmers-market.ogv/Dominica-roseau-farmers-market.ogv.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 640,
    "height": 480,
    "durationSec": 74,
    "author": "Ian Sewell",
    "licenseName": "CC BY-SA 2.5",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.5",
    "status": "active"
  },
  {
    "id": "wm_163387221",
    "sourceProvider": "wikimedia_commons",
    "pageId": 163387221,
    "sourceTitle": "File:Fresh mango.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Fresh_mango.webm",
    "caption": "Freshly picked ripe orchard mangoes harvested straight from the tree.",
    "category": "Supermarkets",
    "location": "Nigeria",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5f/Fresh_mango.webm/960px-Fresh_mango.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5f/Fresh_mango.webm/Fresh_mango.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5f/Fresh_mango.webm/Fresh_mango.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 12,
    "author": "Attahokah",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_144356810",
    "sourceProvider": "wikimedia_commons",
    "pageId": 144356810,
    "sourceTitle": "File:Nyungu Crater Lake in Rubirizi District in Uganda.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Nyungu_Crater_Lake_in_Rubirizi_District_in_Uganda.webm",
    "caption": "Scenic hillside overlook above tranquil Nyungu Crater Lake in western Uganda.",
    "category": "Resorts",
    "location": "Rubirizi District, Uganda",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/Nyungu_Crater_Lake_in_Rubirizi_District_in_Uganda.webm/960px-Nyungu_Crater_Lake_in_Rubirizi_District_in_Uganda.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3e/Nyungu_Crater_Lake_in_Rubirizi_District_in_Uganda.webm/Nyungu_Crater_Lake_in_Rubirizi_District_in_Uganda.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3e/Nyungu_Crater_Lake_in_Rubirizi_District_in_Uganda.webm/Nyungu_Crater_Lake_in_Rubirizi_District_in_Uganda.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 11,
    "author": "BalukuBrian",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_27242296",
    "sourceProvider": "wikimedia_commons",
    "pageId": 27242296,
    "sourceTitle": "File:Aguada beach, Goa.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Aguada_beach,_Goa.webm",
    "caption": "Warm coastal tide rolling in along the sandy Aguada shoreline.",
    "category": "Resorts",
    "location": "Aguada, Goa",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3c/Aguada_beach%2C_Goa.webm/960px-Aguada_beach%2C_Goa.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3c/Aguada_beach%2C_Goa.webm/Aguada_beach%2C_Goa.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3c/Aguada_beach%2C_Goa.webm/Aguada_beach%2C_Goa.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 55,
    "author": "Subhashish Panigrahi",
    "licenseName": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
    "status": "active"
  },
  {
    "id": "wm_33217029",
    "sourceProvider": "wikimedia_commons",
    "pageId": 33217029,
    "sourceTitle": "File:Paradise — Busua Beach (Video).ogv",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Paradise_%E2%80%94_Busua_Beach_(Video).ogv",
    "caption": "Palm-lined coastal waves rolling across Busua Beach shoreline.",
    "category": "Resorts",
    "location": "Busua Beach, Ghana",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ee/Paradise_%E2%80%94_Busua_Beach_%28Video%29.ogv/960px-Paradise_%E2%80%94_Busua_Beach_%28Video%29.ogv.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ee/Paradise_%E2%80%94_Busua_Beach_%28Video%29.ogv/Paradise_%E2%80%94_Busua_Beach_%28Video%29.ogv.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ee/Paradise_%E2%80%94_Busua_Beach_%28Video%29.ogv/Paradise_%E2%80%94_Busua_Beach_%28Video%29.ogv.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 18,
    "author": "Shawn Zamechek",
    "licenseName": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
    "status": "active"
  },
  {
    "id": "wm_60746363",
    "sourceProvider": "wikimedia_commons",
    "pageId": 60746363,
    "sourceTitle": "File:Japan, Tochigi - lake Chuzenji kayak 2014.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Japan,_Tochigi_-_lake_Chuzenji_kayak_2014.webm",
    "caption": "Early-morning kayaking across calm alpine waters on Lake Chūzenji.",
    "category": "Resorts",
    "location": "Nikkō, Tochigi",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Japan%2C_Tochigi_-_lake_Chuzenji_kayak_2014.webm/960px-Japan%2C_Tochigi_-_lake_Chuzenji_kayak_2014.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d2/Japan%2C_Tochigi_-_lake_Chuzenji_kayak_2014.webm/Japan%2C_Tochigi_-_lake_Chuzenji_kayak_2014.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d2/Japan%2C_Tochigi_-_lake_Chuzenji_kayak_2014.webm/Japan%2C_Tochigi_-_lake_Chuzenji_kayak_2014.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 24,
    "author": "ContributorQ",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "status": "active"
  },
  {
    "id": "wm_32621888",
    "sourceProvider": "wikimedia_commons",
    "pageId": 32621888,
    "sourceTitle": "File:KneadingDough.ogv",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:KneadingDough.ogv",
    "caption": "Hand-kneading and folding fresh elastic bread dough on a floured bench.",
    "category": "Bakeries",
    "location": "Bakery Kitchen",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fd/KneadingDough.ogv/500px-KneadingDough.ogv.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/fd/KneadingDough.ogv/KneadingDough.ogv.240p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/fd/KneadingDough.ogv/KneadingDough.ogv.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 426,
    "height": 240,
    "durationSec": 48,
    "author": "ArielEBarry",
    "licenseName": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
    "status": "active"
  },
  {
    "id": "wm_90419894",
    "sourceProvider": "wikimedia_commons",
    "pageId": 90419894,
    "sourceTitle": "File:Limingantie 5 Oulu 01.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Limingantie_5_Oulu_01.webm",
    "caption": "Express automated car wash tunnel rinsing and brushing vehicles cleanly.",
    "category": "Services",
    "location": "Oulu, Finland",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fb/Limingantie_5_Oulu_01.webm/960px-Limingantie_5_Oulu_01.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/fb/Limingantie_5_Oulu_01.webm/Limingantie_5_Oulu_01.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/fb/Limingantie_5_Oulu_01.webm/Limingantie_5_Oulu_01.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 61,
    "author": "Estormiz",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "status": "active"
  },
  {
    "id": "wm_149876237",
    "sourceProvider": "wikimedia_commons",
    "pageId": 149876237,
    "sourceTitle": "File:Grill box fire 240fps.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Grill_box_fire_240fps.webm",
    "caption": "Glowing hot charcoal embers ready for open-flame grilling.",
    "category": "Butchers",
    "location": "Charcoal Grill",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Grill_box_fire_240fps.webm/960px-Grill_box_fire_240fps.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ae/Grill_box_fire_240fps.webm/Grill_box_fire_240fps.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ae/Grill_box_fire_240fps.webm/Grill_box_fire_240fps.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 11,
    "author": "GolhaMedia",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_20178247",
    "sourceProvider": "wikimedia_commons",
    "pageId": 20178247,
    "sourceTitle": "File:Wok.theora.ogv",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Wok.theora.ogv",
    "caption": "Tossing fresh noodles and vegetables over high flame in a seasoned wok.",
    "category": "Restaurants",
    "location": "Taipei",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e7/Wok.theora.ogv/960px-Wok.theora.ogv.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/e7/Wok.theora.ogv/Wok.theora.ogv.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/e7/Wok.theora.ogv/Wok.theora.ogv.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 13,
    "author": "This video was produced by Ya-Hsuan Huang, Yi Han, Nobuhiro Awata, Irene Herrera",
    "licenseName": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
    "status": "active"
  },
  {
    "id": "wm_82291427",
    "sourceProvider": "wikimedia_commons",
    "pageId": 82291427,
    "sourceTitle": "File:Vidéo de wok (Sunsep, Beynost).webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vid%C3%A9o_de_wok_(Sunsep,_Beynost).webm",
    "caption": "High-heat wok stir-fry cooking in a busy restaurant kitchen.",
    "category": "Restaurants",
    "location": "Beynost, France",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/Vid%C3%A9o_de_wok_%28Sunsep%2C_Beynost%29.webm/960px-Vid%C3%A9o_de_wok_%28Sunsep%2C_Beynost%29.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/15/Vid%C3%A9o_de_wok_%28Sunsep%2C_Beynost%29.webm/Vid%C3%A9o_de_wok_%28Sunsep%2C_Beynost%29.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/15/Vid%C3%A9o_de_wok_%28Sunsep%2C_Beynost%29.webm/Vid%C3%A9o_de_wok_%28Sunsep%2C_Beynost%29.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 16,
    "author": "Benoît Prieur",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "status": "active"
  },
  {
    "id": "wm_149706933",
    "sourceProvider": "wikimedia_commons",
    "pageId": 149706933,
    "sourceTitle": "File:2024-0606 Sushi Masaki Saito clip.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:2024-0606_Sushi_Masaki_Saito_clip.webm",
    "caption": "Omakase sushi chef slicing and shaping fresh nigiri behind the counter.",
    "category": "Restaurants",
    "location": "Toronto, Canada",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/2024-0606_Sushi_Masaki_Saito_clip.webm/960px-2024-0606_Sushi_Masaki_Saito_clip.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c9/2024-0606_Sushi_Masaki_Saito_clip.webm/2024-0606_Sushi_Masaki_Saito_clip.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c9/2024-0606_Sushi_Masaki_Saito_clip.webm/2024-0606_Sushi_Masaki_Saito_clip.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 8,
    "author": "Bobak Ha'Eri",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_157499673",
    "sourceProvider": "wikimedia_commons",
    "pageId": 157499673,
    "sourceTitle": "File:2024-1219 Koya king crab prep.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:2024-1219_Koya_king_crab_prep.webm",
    "caption": "Chef preparing steamed king crab tableside in an upscale dining room.",
    "category": "Restaurants",
    "location": "New York",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/82/2024-1219_Koya_king_crab_prep.webm/960px-2024-1219_Koya_king_crab_prep.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/82/2024-1219_Koya_king_crab_prep.webm/2024-1219_Koya_king_crab_prep.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/82/2024-1219_Koya_king_crab_prep.webm/2024-1219_Koya_king_crab_prep.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 640,
    "height": 480,
    "durationSec": 9,
    "author": "Bobak Ha'Eri",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_158518189",
    "sourceProvider": "wikimedia_commons",
    "pageId": 158518189,
    "sourceTitle": "File:2025-0118 Mujo 10 wagyu supplement.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:2025-0118_Mujo_10_wagyu_supplement.webm",
    "caption": "Fine-dining kitchen searing marbled wagyu beef to serve warm.",
    "category": "Restaurants",
    "location": "New York",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/2025-0118_Mujo_10_wagyu_supplement.webm/960px-2025-0118_Mujo_10_wagyu_supplement.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a7/2025-0118_Mujo_10_wagyu_supplement.webm/2025-0118_Mujo_10_wagyu_supplement.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a7/2025-0118_Mujo_10_wagyu_supplement.webm/2025-0118_Mujo_10_wagyu_supplement.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 12,
    "author": "Bobak Ha'Eri",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_182546344",
    "sourceProvider": "wikimedia_commons",
    "pageId": 182546344,
    "sourceTitle": "File:2026-0120 Hiden sushi making Seijun Okano.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:2026-0120_Hiden_sushi_making_Seijun_Okano.webm",
    "caption": "Master chef hand-pressing delicate Edomae sushi with seasoned rice.",
    "category": "Restaurants",
    "location": "Japan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5b/2026-0120_Hiden_sushi_making_Seijun_Okano.webm/960px-2026-0120_Hiden_sushi_making_Seijun_Okano.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5b/2026-0120_Hiden_sushi_making_Seijun_Okano.webm/2026-0120_Hiden_sushi_making_Seijun_Okano.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5b/2026-0120_Hiden_sushi_making_Seijun_Okano.webm/2026-0120_Hiden_sushi_making_Seijun_Okano.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 25,
    "author": "Bobak Ha'Eri",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_131224562",
    "sourceProvider": "wikimedia_commons",
    "pageId": 131224562,
    "sourceTitle": "File:蠔油蝦球蟹肉伊麵 2019.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:%E8%A0%94%E6%B2%B9%E8%9D%A6%E7%90%83%E8%9F%B9%E8%82%89%E4%BC%8A%E9%BA%B5_2019.webm",
    "caption": "Wok-braised e-fu noodles tossed with plump shrimp and savory crab sauce.",
    "category": "Restaurants",
    "location": "Hong Kong",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/%E8%A0%94%E6%B2%B9%E8%9D%A6%E7%90%83%E8%9F%B9%E8%82%89%E4%BC%8A%E9%BA%B5_2019.webm/960px-%E8%A0%94%E6%B2%B9%E8%9D%A6%E7%90%83%E8%9F%B9%E8%82%89%E4%BC%8A%E9%BA%B5_2019.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/e4/%E8%A0%94%E6%B2%B9%E8%9D%A6%E7%90%83%E8%9F%B9%E8%82%89%E4%BC%8A%E9%BA%B5_2019.webm/%E8%A0%94%E6%B2%B9%E8%9D%A6%E7%90%83%E8%9F%B9%E8%82%89%E4%BC%8A%E9%BA%B5_2019.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/e4/%E8%A0%94%E6%B2%B9%E8%9D%A6%E7%90%83%E8%9F%B9%E8%82%89%E4%BC%8A%E9%BA%B5_2019.webm/%E8%A0%94%E6%B2%B9%E8%9D%A6%E7%90%83%E8%9F%B9%E8%82%89%E4%BC%8A%E9%BA%B5_2019.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 480,
    "height": 480,
    "durationSec": 50,
    "author": "leekumkeekitchen",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_77136104",
    "sourceProvider": "wikimedia_commons",
    "pageId": 77136104,
    "sourceTitle": "File:A lesson in making Chinese hand-pulled noodles (lamian).webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:A_lesson_in_making_Chinese_hand-pulled_noodles_(lamian).webm",
    "caption": "Skilled chef stretching and folding fresh hand-pulled lamian noodles.",
    "category": "Restaurants",
    "location": "Sydney, Australia",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cf/A_lesson_in_making_Chinese_hand-pulled_noodles_%28lamian%29.webm/960px-A_lesson_in_making_Chinese_hand-pulled_noodles_%28lamian%29.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/cf/A_lesson_in_making_Chinese_hand-pulled_noodles_%28lamian%29.webm/A_lesson_in_making_Chinese_hand-pulled_noodles_%28lamian%29.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/cf/A_lesson_in_making_Chinese_hand-pulled_noodles_%28lamian%29.webm/A_lesson_in_making_Chinese_hand-pulled_noodles_%28lamian%29.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 22,
    "author": "I Ate My Way Through",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_115125111",
    "sourceProvider": "wikimedia_commons",
    "pageId": 115125111,
    "sourceTitle": "File:Cutting and prep soba noodles - Tokyo 2019 9 23.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cutting_and_prep_soba_noodles_-_Tokyo_2019_9_23.webm",
    "caption": "Artisan soba maker cutting rolled buckwheat dough into crisp strands.",
    "category": "Restaurants",
    "location": "Tokyo, Japan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/Cutting_and_prep_soba_noodles_-_Tokyo_2019_9_23.webm/960px-Cutting_and_prep_soba_noodles_-_Tokyo_2019_9_23.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/10/Cutting_and_prep_soba_noodles_-_Tokyo_2019_9_23.webm/Cutting_and_prep_soba_noodles_-_Tokyo_2019_9_23.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/10/Cutting_and_prep_soba_noodles_-_Tokyo_2019_9_23.webm/Cutting_and_prep_soba_noodles_-_Tokyo_2019_9_23.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 22,
    "author": "Nesnad",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_143521616",
    "sourceProvider": "wikimedia_commons",
    "pageId": 143521616,
    "sourceTitle": "File:Noodle-harassment 8jo WATANABEhachijo.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Noodle-harassment_8jo_WATANABEhachijo.webm",
    "caption": "Freshly boiled ramen noodles lifted steaming hot from a broth kitchen.",
    "category": "Restaurants",
    "location": "Kyoto, Japan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7b/Noodle-harassment_8jo_WATANABEhachijo.webm/960px-Noodle-harassment_8jo_WATANABEhachijo.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/7b/Noodle-harassment_8jo_WATANABEhachijo.webm/Noodle-harassment_8jo_WATANABEhachijo.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/7b/Noodle-harassment_8jo_WATANABEhachijo.webm/Noodle-harassment_8jo_WATANABEhachijo.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 270,
    "height": 480,
    "durationSec": 8,
    "author": "8joKeaton",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_113892973",
    "sourceProvider": "wikimedia_commons",
    "pageId": 113892973,
    "sourceTitle": "File:Fast food in Seoul.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Fast_food_in_Seoul.webm",
    "caption": "Bustling street food counter serving hot savory snacks in downtown Seoul.",
    "category": "Restaurants",
    "location": "Seoul, South Korea",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Fast_food_in_Seoul.webm/960px-Fast_food_in_Seoul.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c7/Fast_food_in_Seoul.webm/Fast_food_in_Seoul.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c7/Fast_food_in_Seoul.webm/Fast_food_in_Seoul.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 10,
    "author": "Виктор Пинчук",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_163343429",
    "sourceProvider": "wikimedia_commons",
    "pageId": 163343429,
    "sourceTitle": "File:Kenyan food-chapati with beef stew.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Kenyan_food-chapati_with_beef_stew.webm",
    "caption": "Hearty Kenyan slow-simmered beef stew served with flaky warm chapati.",
    "category": "Restaurants",
    "location": "Nairobi, Kenya",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5f/Kenyan_food-chapati_with_beef_stew.webm/960px-Kenyan_food-chapati_with_beef_stew.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5f/Kenyan_food-chapati_with_beef_stew.webm/Kenyan_food-chapati_with_beef_stew.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5f/Kenyan_food-chapati_with_beef_stew.webm/Kenyan_food-chapati_with_beef_stew.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 394,
    "durationSec": 11,
    "author": "Queen Asali",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_163244754",
    "sourceProvider": "wikimedia_commons",
    "pageId": 163244754,
    "sourceTitle": "File:A Kenyan woman cooking chapatis in her home.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:A_Kenyan_woman_cooking_chapatis_in_her_home.webm",
    "caption": "Rolling and griddling golden layered East African chapatis on a hot pan.",
    "category": "Restaurants",
    "location": "Kenya",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/A_Kenyan_woman_cooking_chapatis_in_her_home.webm/960px-A_Kenyan_woman_cooking_chapatis_in_her_home.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/31/A_Kenyan_woman_cooking_chapatis_in_her_home.webm/A_Kenyan_woman_cooking_chapatis_in_her_home.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/31/A_Kenyan_woman_cooking_chapatis_in_her_home.webm/A_Kenyan_woman_cooking_chapatis_in_her_home.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 24,
    "author": "Queen Asali",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_184243639",
    "sourceProvider": "wikimedia_commons",
    "pageId": 184243639,
    "sourceTitle": "File:Roasted yam and Plantain.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Roasted_yam_and_Plantain.webm",
    "caption": "Golden fire-roasted yam slices paired with sweet caramelized plantains.",
    "category": "Restaurants",
    "location": "Nigeria",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/72/Roasted_yam_and_Plantain.webm/960px-Roasted_yam_and_Plantain.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/72/Roasted_yam_and_Plantain.webm/Roasted_yam_and_Plantain.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/72/Roasted_yam_and_Plantain.webm/Roasted_yam_and_Plantain.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 23,
    "author": "Ozims Divine",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_162002383",
    "sourceProvider": "wikimedia_commons",
    "pageId": 162002383,
    "sourceTitle": "File:Food ready 1.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Food_ready_1.webm",
    "caption": "Hot freshly plated West African rice and stew meal ready to serve.",
    "category": "Restaurants",
    "location": "Nigeria",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d3/Food_ready_1.webm/960px-Food_ready_1.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d3/Food_ready_1.webm/Food_ready_1.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d3/Food_ready_1.webm/Food_ready_1.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 8,
    "author": "Muktee1494",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_122770094",
    "sourceProvider": "wikimedia_commons",
    "pageId": 122770094,
    "sourceTitle": "File:Nigerian Plantain Porridge making video 01.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Nigerian_Plantain_Porridge_making_video_01.webm",
    "caption": "Simmering rich spiced plantain porridge in a traditional kitchen pot.",
    "category": "Restaurants",
    "location": "Nigeria",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/Nigerian_Plantain_Porridge_making_video_01.webm/960px-Nigerian_Plantain_Porridge_making_video_01.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/07/Nigerian_Plantain_Porridge_making_video_01.webm/Nigerian_Plantain_Porridge_making_video_01.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/07/Nigerian_Plantain_Porridge_making_video_01.webm/Nigerian_Plantain_Porridge_making_video_01.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 44,
    "author": "Psalmbusy",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_152943041",
    "sourceProvider": "wikimedia_commons",
    "pageId": 152943041,
    "sourceTitle": "File:El Grito celebration in Sonoma, California - Sarah Stierch 04.jpg.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:El_Grito_celebration_in_Sonoma,_California_-_Sarah_Stierch_04.jpg.webm",
    "caption": "Vibrant plaza festival stalls grilling tacos and fresh Mexican fare.",
    "category": "Restaurants",
    "location": "Sonoma, California",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f5/El_Grito_celebration_in_Sonoma%2C_California_-_Sarah_Stierch_04.jpg.webm/960px-El_Grito_celebration_in_Sonoma%2C_California_-_Sarah_Stierch_04.jpg.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f5/El_Grito_celebration_in_Sonoma%2C_California_-_Sarah_Stierch_04.jpg.webm/El_Grito_celebration_in_Sonoma%2C_California_-_Sarah_Stierch_04.jpg.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f5/El_Grito_celebration_in_Sonoma%2C_California_-_Sarah_Stierch_04.jpg.webm/El_Grito_celebration_in_Sonoma%2C_California_-_Sarah_Stierch_04.jpg.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 270,
    "height": 480,
    "durationSec": 14,
    "author": "Missvain",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "status": "active"
  },
  {
    "id": "wm_182966161",
    "sourceProvider": "wikimedia_commons",
    "pageId": 182966161,
    "sourceTitle": "File:Matcha latte whisking.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Matcha_latte_whisking.webm",
    "caption": "Ceremonial bamboo whisking of vibrant green matcha for creamy café lattes.",
    "category": "Restaurants",
    "location": "Specialty Café",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b2/Matcha_latte_whisking.webm/960px-Matcha_latte_whisking.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b2/Matcha_latte_whisking.webm/Matcha_latte_whisking.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b2/Matcha_latte_whisking.webm/Matcha_latte_whisking.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 80,
    "author": "Based5290",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_161900708",
    "sourceProvider": "wikimedia_commons",
    "pageId": 161900708,
    "sourceTitle": "File:How Nomads prepare Moroccan tea.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:How_Nomads_prepare_Moroccan_tea.webm",
    "caption": "Traditional Moroccan mint tea brewed high and poured into glass tumblers.",
    "category": "Restaurants",
    "location": "Merzouga, Morocco",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/59/How_Nomads_prepare_Moroccan_tea.webm/960px-How_Nomads_prepare_Moroccan_tea.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/59/How_Nomads_prepare_Moroccan_tea.webm/How_Nomads_prepare_Moroccan_tea.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/59/How_Nomads_prepare_Moroccan_tea.webm/How_Nomads_prepare_Moroccan_tea.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 51,
    "author": "مصطفى ملو",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_145140553",
    "sourceProvider": "wikimedia_commons",
    "pageId": 145140553,
    "sourceTitle": "File:Roggensauerteig geht im Gärkörbchen (Zeitrafferaufnahme).webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Roggensauerteig_geht_im_G%C3%A4rk%C3%B6rbchen_(Zeitrafferaufnahme).webm",
    "caption": "Time-lapse of crusty rye sourdough rising inside a woven banneton basket.",
    "category": "Bakeries",
    "location": "Artisan Bakery",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/Roggensauerteig_geht_im_G%C3%A4rk%C3%B6rbchen_%28Zeitrafferaufnahme%29.webm/960px-Roggensauerteig_geht_im_G%C3%A4rk%C3%B6rbchen_%28Zeitrafferaufnahme%29.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/07/Roggensauerteig_geht_im_G%C3%A4rk%C3%B6rbchen_%28Zeitrafferaufnahme%29.webm/Roggensauerteig_geht_im_G%C3%A4rk%C3%B6rbchen_%28Zeitrafferaufnahme%29.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/07/Roggensauerteig_geht_im_G%C3%A4rk%C3%B6rbchen_%28Zeitrafferaufnahme%29.webm/Roggensauerteig_geht_im_G%C3%A4rk%C3%B6rbchen_%28Zeitrafferaufnahme%29.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 8,
    "author": "Maximilian Schönherr",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_106286319",
    "sourceProvider": "wikimedia_commons",
    "pageId": 106286319,
    "sourceTitle": "File:SKY PIE STUDIO - Easy as Pie.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:SKY_PIE_STUDIO_-_Easy_as_Pie.webm",
    "caption": "Hand-crimping golden flaky pastry crust for freshly baked fruit pies.",
    "category": "Bakeries",
    "location": "Pastry Kitchen",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0d/SKY_PIE_STUDIO_-_Easy_as_Pie.webm/960px-SKY_PIE_STUDIO_-_Easy_as_Pie.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/0d/SKY_PIE_STUDIO_-_Easy_as_Pie.webm/SKY_PIE_STUDIO_-_Easy_as_Pie.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/0d/SKY_PIE_STUDIO_-_Easy_as_Pie.webm/SKY_PIE_STUDIO_-_Easy_as_Pie.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 23,
    "author": "SKY PIE STUDIO",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_99699864",
    "sourceProvider": "wikimedia_commons",
    "pageId": 99699864,
    "sourceTitle": "File:Chocolate Fountain -Tokyo- 2016 11 11 .webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Chocolate_Fountain_-Tokyo-_2016_11_11_.webm",
    "caption": "Cascading melted dark chocolate fountain at a Tokyo dessert parlor.",
    "category": "Bakeries",
    "location": "Tokyo, Japan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Chocolate_Fountain_-Tokyo-_2016_11_11_.webm/960px-Chocolate_Fountain_-Tokyo-_2016_11_11_.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a7/Chocolate_Fountain_-Tokyo-_2016_11_11_.webm/Chocolate_Fountain_-Tokyo-_2016_11_11_.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a7/Chocolate_Fountain_-Tokyo-_2016_11_11_.webm/Chocolate_Fountain_-Tokyo-_2016_11_11_.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 11,
    "author": "Nesnad",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "status": "active"
  },
  {
    "id": "wm_32458692",
    "sourceProvider": "wikimedia_commons",
    "pageId": 32458692,
    "sourceTitle": "File:Cheesecake-how to.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cheesecake-how_to.webm",
    "caption": "Baking velvety cream cheesecake from smooth batter to chilled dessert.",
    "category": "Bakeries",
    "location": "Bakery & Patisserie",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1b/Cheesecake-how_to.webm/960px-Cheesecake-how_to.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1b/Cheesecake-how_to.webm/Cheesecake-how_to.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1b/Cheesecake-how_to.webm/Cheesecake-how_to.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 43,
    "author": "Xiaweiyang",
    "licenseName": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
    "status": "active"
  },
  {
    "id": "wm_163369065",
    "sourceProvider": "wikimedia_commons",
    "pageId": 163369065,
    "sourceTitle": "File:Fresh Salad 🥗 Video.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Fresh_Salad_%F0%9F%A5%97_Video.webm",
    "caption": "Crisp chopped garden greens and colorful fresh salad ingredients ready to toss.",
    "category": "Supermarkets",
    "location": "Fresh Produce",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d1/Fresh_Salad_%F0%9F%A5%97_Video.webm/960px-Fresh_Salad_%F0%9F%A5%97_Video.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d1/Fresh_Salad_%F0%9F%A5%97_Video.webm/Fresh_Salad_%F0%9F%A5%97_Video.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d1/Fresh_Salad_%F0%9F%A5%97_Video.webm/Fresh_Salad_%F0%9F%A5%97_Video.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 9,
    "author": "Muktee1494",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_143677526",
    "sourceProvider": "wikimedia_commons",
    "pageId": 143677526,
    "sourceTitle": "File:Fruit Stand - Kitasenju Tokyo - 2018 1 21.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm",
    "caption": "Neighborhood fruit stand stacked with bright citrus and seasonal harvests.",
    "category": "Supermarkets",
    "location": "Kitasenju, Tokyo",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm/960px-Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ae/Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm/Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ae/Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm/Fruit_Stand_-_Kitasenju_Tokyo_-_2018_1_21.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 21,
    "author": "Nesnad",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_50493237",
    "sourceProvider": "wikimedia_commons",
    "pageId": 50493237,
    "sourceTitle": "File:Stalls inside the Tsukiji fish market, Tokyo, Japan.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Stalls_inside_the_Tsukiji_fish_market,_Tokyo,_Japan.webm",
    "caption": "Bustling morning fish market stalls displaying iced daily seafood catches.",
    "category": "Supermarkets",
    "location": "Tokyo, Japan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/Stalls_inside_the_Tsukiji_fish_market%2C_Tokyo%2C_Japan.webm/960px-Stalls_inside_the_Tsukiji_fish_market%2C_Tokyo%2C_Japan.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/bf/Stalls_inside_the_Tsukiji_fish_market%2C_Tokyo%2C_Japan.webm/Stalls_inside_the_Tsukiji_fish_market%2C_Tokyo%2C_Japan.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/bf/Stalls_inside_the_Tsukiji_fish_market%2C_Tokyo%2C_Japan.webm/Stalls_inside_the_Tsukiji_fish_market%2C_Tokyo%2C_Japan.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 10,
    "author": "WorldContributor",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_147577708",
    "sourceProvider": "wikimedia_commons",
    "pageId": 147577708,
    "sourceTitle": "File:Special descaling techniques for a uniquely scaled fish.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Special_descaling_techniques_for_a_uniquely_scaled_fish.webm",
    "caption": "Fishmonger cleanly preparing and descaling fresh market fish fillets.",
    "category": "Butchers",
    "location": "Seafood Butcher",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ed/Special_descaling_techniques_for_a_uniquely_scaled_fish.webm/960px-Special_descaling_techniques_for_a_uniquely_scaled_fish.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ed/Special_descaling_techniques_for_a_uniquely_scaled_fish.webm/Special_descaling_techniques_for_a_uniquely_scaled_fish.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/ed/Special_descaling_techniques_for_a_uniquely_scaled_fish.webm/Special_descaling_techniques_for_a_uniquely_scaled_fish.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 270,
    "height": 480,
    "durationSec": 20,
    "author": "Explora20",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "status": "active"
  },
  {
    "id": "wm_170062983",
    "sourceProvider": "wikimedia_commons",
    "pageId": 170062983,
    "sourceTitle": "File:007 Silverback Mountain gorilla eating at Bwindi Impenetrable Forest National Park Video by Giles Laurent.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:007_Silverback_Mountain_gorilla_eating_at_Bwindi_Impenetrable_Forest_National_Park_Video_by_Giles_Laurent.webm",
    "caption": "Wild silverback mountain gorilla foraging inside misty Bwindi rainforest.",
    "category": "Resorts",
    "location": "Bwindi National Park, Uganda",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5f/007_Silverback_Mountain_gorilla_eating_at_Bwindi_Impenetrable_Forest_National_Park_Video_by_Giles_Laurent.webm/960px-007_Silverback_Mountain_gorilla_eating_at_Bwindi_Impenetrable_Forest_National_Park_Video_by_Giles_Laurent.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5f/007_Silverback_Mountain_gorilla_eating_at_Bwindi_Impenetrable_Forest_National_Park_Video_by_Giles_Laurent.webm/007_Silverback_Mountain_gorilla_eating_at_Bwindi_Impenetrable_Forest_National_Park_Video_by_Giles_Laurent.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5f/007_Silverback_Mountain_gorilla_eating_at_Bwindi_Impenetrable_Forest_National_Park_Video_by_Giles_Laurent.webm/007_Silverback_Mountain_gorilla_eating_at_Bwindi_Impenetrable_Forest_National_Park_Video_by_Giles_Laurent.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 14,
    "author": "Giles Laurent",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_156066905",
    "sourceProvider": "wikimedia_commons",
    "pageId": 156066905,
    "sourceTitle": "File:Kikorongo Equator line point in Uganda 3.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Kikorongo_Equator_line_point_in_Uganda_3.webm",
    "caption": "Scenic highland crater vista along the Equator monument trail in western Uganda.",
    "category": "Resorts",
    "location": "Kikorongo, Uganda",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2e/Kikorongo_Equator_line_point_in_Uganda_3.webm/500px-Kikorongo_Equator_line_point_in_Uganda_3.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2e/Kikorongo_Equator_line_point_in_Uganda_3.webm/Kikorongo_Equator_line_point_in_Uganda_3.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2e/Kikorongo_Equator_line_point_in_Uganda_3.webm/Kikorongo_Equator_line_point_in_Uganda_3.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 360,
    "height": 480,
    "durationSec": 5,
    "author": "B722N",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_190784942",
    "sourceProvider": "wikimedia_commons",
    "pageId": 190784942,
    "sourceTitle": "File:Entebbe road junction showing zebra building March 2026.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Entebbe_road_junction_showing_zebra_building_March_2026.webm",
    "caption": "Warm afternoon road view curving toward lakeside Entebbe peninsula.",
    "category": "Resorts",
    "location": "Entebbe, Uganda",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3a/Entebbe_road_junction_showing_zebra_building_March_2026.webm/960px-Entebbe_road_junction_showing_zebra_building_March_2026.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3a/Entebbe_road_junction_showing_zebra_building_March_2026.webm/Entebbe_road_junction_showing_zebra_building_March_2026.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3a/Entebbe_road_junction_showing_zebra_building_March_2026.webm/Entebbe_road_junction_showing_zebra_building_March_2026.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 270,
    "height": 480,
    "durationSec": 10,
    "author": "Jim Joel",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_160664681",
    "sourceProvider": "wikimedia_commons",
    "pageId": 160664681,
    "sourceTitle": "File:Cultural Exhibition at Speke Resort Munyonyo.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cultural_Exhibition_at_Speke_Resort_Munyonyo.webm",
    "caption": "Cultural heritage showcase on the leafy lakeside grounds at Speke Resort.",
    "category": "Resorts",
    "location": "Munyonyo, Kampala",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/Cultural_Exhibition_at_Speke_Resort_Munyonyo.webm/960px-Cultural_Exhibition_at_Speke_Resort_Munyonyo.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/84/Cultural_Exhibition_at_Speke_Resort_Munyonyo.webm/Cultural_Exhibition_at_Speke_Resort_Munyonyo.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/84/Cultural_Exhibition_at_Speke_Resort_Munyonyo.webm/Cultural_Exhibition_at_Speke_Resort_Munyonyo.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 270,
    "height": 480,
    "durationSec": 21,
    "author": "Fiktube",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_48769788",
    "sourceProvider": "wikimedia_commons",
    "pageId": 48769788,
    "sourceTitle": "File:Lion cubs (Panthera leo).webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Lion_cubs_(Panthera_leo).webm",
    "caption": "Playful wild lion cubs resting together in warm savannah grass.",
    "category": "Resorts",
    "location": "East Africa Safari",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/Lion_cubs_%28Panthera_leo%29.webm/960px-Lion_cubs_%28Panthera_leo%29.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2d/Lion_cubs_%28Panthera_leo%29.webm/Lion_cubs_%28Panthera_leo%29.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2d/Lion_cubs_%28Panthera_leo%29.webm/Lion_cubs_%28Panthera_leo%29.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 53,
    "author": "Bettina May",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_57925529",
    "sourceProvider": "wikimedia_commons",
    "pageId": 57925529,
    "sourceTitle": "File:Video - Above Victoria Falls.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Video_-_Above_Victoria_Falls.webm",
    "caption": "Breathtaking aerial sweep over roaring mist plumes at Victoria Falls.",
    "category": "Resorts",
    "location": "Victoria Falls, Southern Africa",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Video_-_Above_Victoria_Falls.webm/960px-Video_-_Above_Victoria_Falls.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/52/Video_-_Above_Victoria_Falls.webm/Video_-_Above_Victoria_Falls.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/52/Video_-_Above_Victoria_Falls.webm/Video_-_Above_Victoria_Falls.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 8,
    "author": "Mike",
    "licenseName": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
    "status": "active"
  },
  {
    "id": "wm_136950896",
    "sourceProvider": "wikimedia_commons",
    "pageId": 136950896,
    "sourceTitle": "File:Raddison blu hotel and convention centre in Kigali.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Raddison_blu_hotel_and_convention_centre_in_Kigali.webm",
    "caption": "Architectural dome and landscaped hotel grounds overlooking Kigali hills.",
    "category": "Resorts",
    "location": "Kigali, Rwanda",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/Raddison_blu_hotel_and_convention_centre_in_Kigali.webm/960px-Raddison_blu_hotel_and_convention_centre_in_Kigali.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/bf/Raddison_blu_hotel_and_convention_centre_in_Kigali.webm/Raddison_blu_hotel_and_convention_centre_in_Kigali.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/bf/Raddison_blu_hotel_and_convention_centre_in_Kigali.webm/Raddison_blu_hotel_and_convention_centre_in_Kigali.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 270,
    "height": 480,
    "durationSec": 30,
    "author": "BalukuBrian",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_84829838",
    "sourceProvider": "wikimedia_commons",
    "pageId": 84829838,
    "sourceTitle": "File:Cabo Azul Resort 1 2019-12-11.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cabo_Azul_Resort_1_2019-12-11.webm",
    "caption": "Sunlit terracotta resort pools and oceanfront terraces in Baja California.",
    "category": "Resorts",
    "location": "San José del Cabo, Mexico",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/Cabo_Azul_Resort_1_2019-12-11.webm/960px-Cabo_Azul_Resort_1_2019-12-11.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/32/Cabo_Azul_Resort_1_2019-12-11.webm/Cabo_Azul_Resort_1_2019-12-11.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/32/Cabo_Azul_Resort_1_2019-12-11.webm/Cabo_Azul_Resort_1_2019-12-11.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 16,
    "author": "F ASTILY",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_82141722",
    "sourceProvider": "wikimedia_commons",
    "pageId": 82141722,
    "sourceTitle": "File:Outdoor swimming pool 1 2019-09-13.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Outdoor_swimming_pool_1_2019-09-13.webm",
    "caption": "Crystal-clear outdoor resort swimming pool framed by sunlit lounge decks.",
    "category": "Resorts",
    "location": "Resort Courtyard",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Outdoor_swimming_pool_1_2019-09-13.webm/960px-Outdoor_swimming_pool_1_2019-09-13.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/52/Outdoor_swimming_pool_1_2019-09-13.webm/Outdoor_swimming_pool_1_2019-09-13.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/52/Outdoor_swimming_pool_1_2019-09-13.webm/Outdoor_swimming_pool_1_2019-09-13.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 13,
    "author": "F ASTILY",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_83680173",
    "sourceProvider": "wikimedia_commons",
    "pageId": 83680173,
    "sourceTitle": "File:Ocean waves at Lækjavik beach, Iceland.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ocean_waves_at_L%C3%A6kjavik_beach,_Iceland.webm",
    "caption": "Dramatic Atlantic waves breaking across dark coastal cliffs in Iceland.",
    "category": "Resorts",
    "location": "Lækjavík, Iceland",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9b/Ocean_waves_at_L%C3%A6kjavik_beach%2C_Iceland.webm/960px-Ocean_waves_at_L%C3%A6kjavik_beach%2C_Iceland.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/9b/Ocean_waves_at_L%C3%A6kjavik_beach%2C_Iceland.webm/Ocean_waves_at_L%C3%A6kjavik_beach%2C_Iceland.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/9b/Ocean_waves_at_L%C3%A6kjavik_beach%2C_Iceland.webm/Ocean_waves_at_L%C3%A6kjavik_beach%2C_Iceland.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 9,
    "author": "Alexander Grebenkov",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_98281525",
    "sourceProvider": "wikimedia_commons",
    "pageId": 98281525,
    "sourceTitle": "File:Pequeño oleaje sobre Rivera Brava, junto a Faja dos Padres (Madeira, Portugal).webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Peque%C3%B1o_oleaje_sobre_Rivera_Brava,_junto_a_Faja_dos_Padres_(Madeira,_Portugal).webm",
    "caption": "Gentle turquoise swells lapping sun-warmed cliffs along Madeira coast.",
    "category": "Resorts",
    "location": "Madeira, Portugal",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a3/Peque%C3%B1o_oleaje_sobre_Rivera_Brava%2C_junto_a_Faja_dos_Padres_%28Madeira%2C_Portugal%29.webm/960px-Peque%C3%B1o_oleaje_sobre_Rivera_Brava%2C_junto_a_Faja_dos_Padres_%28Madeira%2C_Portugal%29.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a3/Peque%C3%B1o_oleaje_sobre_Rivera_Brava%2C_junto_a_Faja_dos_Padres_%28Madeira%2C_Portugal%29.webm/Peque%C3%B1o_oleaje_sobre_Rivera_Brava%2C_junto_a_Faja_dos_Padres_%28Madeira%2C_Portugal%29.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a3/Peque%C3%B1o_oleaje_sobre_Rivera_Brava%2C_junto_a_Faja_dos_Padres_%28Madeira%2C_Portugal%29.webm/Peque%C3%B1o_oleaje_sobre_Rivera_Brava%2C_junto_a_Faja_dos_Padres_%28Madeira%2C_Portugal%29.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 11,
    "author": "Cristina E. Lozano",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_35394352",
    "sourceProvider": "wikimedia_commons",
    "pageId": 35394352,
    "sourceTitle": "File:Waterfalls created by river Vrelo falling down into the Drina River.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Waterfalls_created_by_river_Vrelo_falling_down_into_the_Drina_River.webm",
    "caption": "Emerald river cascades plunging through mossy forest terraces into the Drina.",
    "category": "Resorts",
    "location": "Perućac, Serbia",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Waterfalls_created_by_river_Vrelo_falling_down_into_the_Drina_River.webm/960px-Waterfalls_created_by_river_Vrelo_falling_down_into_the_Drina_River.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/91/Waterfalls_created_by_river_Vrelo_falling_down_into_the_Drina_River.webm/Waterfalls_created_by_river_Vrelo_falling_down_into_the_Drina_River.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/91/Waterfalls_created_by_river_Vrelo_falling_down_into_the_Drina_River.webm/Waterfalls_created_by_river_Vrelo_falling_down_into_the_Drina_River.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 15,
    "author": "Liquid Art",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_50437428",
    "sourceProvider": "wikimedia_commons",
    "pageId": 50437428,
    "sourceTitle": "File:Liechtensteinklamm Gorge in Austria with a Waterfall and Rainbow II.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Liechtensteinklamm_Gorge_in_Austria_with_a_Waterfall_and_Rainbow_II.webm",
    "caption": "Sunlight catching waterfall mist and a bright rainbow in an Alpine gorge.",
    "category": "Resorts",
    "location": "Liechtensteinklamm, Austria",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Liechtensteinklamm_Gorge_in_Austria_with_a_Waterfall_and_Rainbow_II.webm/960px-Liechtensteinklamm_Gorge_in_Austria_with_a_Waterfall_and_Rainbow_II.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c5/Liechtensteinklamm_Gorge_in_Austria_with_a_Waterfall_and_Rainbow_II.webm/Liechtensteinklamm_Gorge_in_Austria_with_a_Waterfall_and_Rainbow_II.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c5/Liechtensteinklamm_Gorge_in_Austria_with_a_Waterfall_and_Rainbow_II.webm/Liechtensteinklamm_Gorge_in_Austria_with_a_Waterfall_and_Rainbow_II.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 66,
    "author": "Erwin Lindsen / Christoph Waghubinger",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_73327149",
    "sourceProvider": "wikimedia_commons",
    "pageId": 73327149,
    "sourceTitle": "File:2018-09-25 Santa Maria della Salute (Venice) Grand Canal.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:2018-09-25_Santa_Maria_della_Salute_(Venice)_Grand_Canal.webm",
    "caption": "Scenic boat glide past historic baroque domes along Venice's Grand Canal.",
    "category": "Resorts",
    "location": "Venice, Italy",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6c/2018-09-25_Santa_Maria_della_Salute_%28Venice%29_Grand_Canal.webm/960px-2018-09-25_Santa_Maria_della_Salute_%28Venice%29_Grand_Canal.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/6c/2018-09-25_Santa_Maria_della_Salute_%28Venice%29_Grand_Canal.webm/2018-09-25_Santa_Maria_della_Salute_%28Venice%29_Grand_Canal.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/6c/2018-09-25_Santa_Maria_della_Salute_%28Venice%29_Grand_Canal.webm/2018-09-25_Santa_Maria_della_Salute_%28Venice%29_Grand_Canal.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 89,
    "author": "Triplec85",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_107522875",
    "sourceProvider": "wikimedia_commons",
    "pageId": 107522875,
    "sourceTitle": "File:Togetsukyo - kyoto - March 16 2020.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Togetsukyo_-_kyoto_-_March_16_2020.webm",
    "caption": "Serene river current flowing beneath wooden Togetsukyō Bridge in Arashiyama.",
    "category": "Resorts",
    "location": "Kyoto, Japan",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/Togetsukyo_-_kyoto_-_March_16_2020.webm/960px-Togetsukyo_-_kyoto_-_March_16_2020.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/01/Togetsukyo_-_kyoto_-_March_16_2020.webm/Togetsukyo_-_kyoto_-_March_16_2020.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/01/Togetsukyo_-_kyoto_-_March_16_2020.webm/Togetsukyo_-_kyoto_-_March_16_2020.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 11,
    "author": "Nesnad",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "status": "active"
  },
  {
    "id": "wm_75353889",
    "sourceProvider": "wikimedia_commons",
    "pageId": 75353889,
    "sourceTitle": "File:Dubai skyline 2013.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Dubai_skyline_2013.webm",
    "caption": "Panoramic cityscape of gleaming skyscrapers rising across the Dubai skyline.",
    "category": "Resorts",
    "location": "Dubai, UAE",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/70/Dubai_skyline_2013.webm/960px-Dubai_skyline_2013.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/70/Dubai_skyline_2013.webm/Dubai_skyline_2013.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/70/Dubai_skyline_2013.webm/Dubai_skyline_2013.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 14,
    "author": "Pradana Aumars",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_24403947",
    "sourceProvider": "wikimedia_commons",
    "pageId": 24403947,
    "sourceTitle": "File:City skyline (time lapse).webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:City_skyline_(time_lapse).webm",
    "caption": "Golden sunset fading into glowing illuminated towers in a city time-lapse.",
    "category": "Resorts",
    "location": "Metropolitan Skyline",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d5/City_skyline_%28time_lapse%29.webm/960px-City_skyline_%28time_lapse%29.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d5/City_skyline_%28time_lapse%29.webm/City_skyline_%28time_lapse%29.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d5/City_skyline_%28time_lapse%29.webm/City_skyline_%28time_lapse%29.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 20,
    "author": "https://www.youtube.com/user/Editor",
    "licenseName": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
    "status": "active"
  },
  {
    "id": "wm_113386725",
    "sourceProvider": "wikimedia_commons",
    "pageId": 113386725,
    "sourceTitle": "File:Hand-made robotic arm with Arduino.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Hand-made_robotic_arm_with_Arduino.webm",
    "caption": "Custom Arduino-powered robotic arm demonstrating smooth articulated motion.",
    "category": "Shops",
    "location": "Electronics Workshop",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/Hand-made_robotic_arm_with_Arduino.webm/960px-Hand-made_robotic_arm_with_Arduino.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/9c/Hand-made_robotic_arm_with_Arduino.webm/Hand-made_robotic_arm_with_Arduino.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/9c/Hand-made_robotic_arm_with_Arduino.webm/Hand-made_robotic_arm_with_Arduino.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 22,
    "author": "Giacomo Alessandroni",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_113671494",
    "sourceProvider": "wikimedia_commons",
    "pageId": 113671494,
    "sourceTitle": "File:Drone video of University of Tartu (Estonia) in December 2021.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Drone_video_of_University_of_Tartu_(Estonia)_in_December_2021.webm",
    "caption": "Aerial flight over historic red-brick academic buildings at University of Tartu.",
    "category": "Services",
    "location": "Tartu, Estonia",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/Drone_video_of_University_of_Tartu_%28Estonia%29_in_December_2021.webm/960px-Drone_video_of_University_of_Tartu_%28Estonia%29_in_December_2021.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/4b/Drone_video_of_University_of_Tartu_%28Estonia%29_in_December_2021.webm/Drone_video_of_University_of_Tartu_%28Estonia%29_in_December_2021.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/4b/Drone_video_of_University_of_Tartu_%28Estonia%29_in_December_2021.webm/Drone_video_of_University_of_Tartu_%28Estonia%29_in_December_2021.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 28,
    "author": "Sillerkiil",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_182040604",
    "sourceProvider": "wikimedia_commons",
    "pageId": 182040604,
    "sourceTitle": "File:Linnanmaa University of Oulu 20260118.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Linnanmaa_University_of_Oulu_20260118.webm",
    "caption": "Modern Nordic university campus courtyard under crisp winter daylight.",
    "category": "Services",
    "location": "Oulu, Finland",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1a/Linnanmaa_University_of_Oulu_20260118.webm/960px-Linnanmaa_University_of_Oulu_20260118.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1a/Linnanmaa_University_of_Oulu_20260118.webm/Linnanmaa_University_of_Oulu_20260118.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1a/Linnanmaa_University_of_Oulu_20260118.webm/Linnanmaa_University_of_Oulu_20260118.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 18,
    "author": "Estormiz",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "status": "active"
  },
  {
    "id": "wm_178338903",
    "sourceProvider": "wikimedia_commons",
    "pageId": 178338903,
    "sourceTitle": "File:3D Printing at FIMS Library.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:3D_Printing_at_FIMS_Library.webm",
    "caption": "Campus innovation lab fabricating custom student prototypes via 3D printing.",
    "category": "Services",
    "location": "University Lab",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8d/3D_Printing_at_FIMS_Library.webm/960px-3D_Printing_at_FIMS_Library.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/8d/3D_Printing_at_FIMS_Library.webm/3D_Printing_at_FIMS_Library.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/8d/3D_Printing_at_FIMS_Library.webm/3D_Printing_at_FIMS_Library.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 18,
    "author": "Gogerr",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "status": "active"
  },
  {
    "id": "wm_203258673",
    "sourceProvider": "wikimedia_commons",
    "pageId": 203258673,
    "sourceTitle": "File:Variety of pastries and savory dishes.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Variety_of_pastries_and_savory_dishes.webm",
    "caption": "Warm tray of golden flaky pastries and savory bites fresh from the oven.",
    "category": "Bakeries",
    "location": "Bakery Counter",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/Variety_of_pastries_and_savory_dishes.webm/500px-Variety_of_pastries_and_savory_dishes.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b1/Variety_of_pastries_and_savory_dishes.webm/Variety_of_pastries_and_savory_dishes.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b1/Variety_of_pastries_and_savory_dishes.webm/Variety_of_pastries_and_savory_dishes.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 270,
    "height": 480,
    "durationSec": 9,
    "author": "Uthman salma",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "status": "active"
  },
  {
    "id": "wm_82992030",
    "sourceProvider": "wikimedia_commons",
    "pageId": 82992030,
    "sourceTitle": "File:Tortellini di Valeggio sul Mincio forming.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Tortellini_di_Valeggio_sul_Mincio_forming.webm",
    "caption": "Hand-folding traditional filled pasta tortellini in an Italian kitchen.",
    "category": "Restaurants",
    "location": "Valeggio sul Mincio, Italy",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5f/Tortellini_di_Valeggio_sul_Mincio_forming.webm/960px-Tortellini_di_Valeggio_sul_Mincio_forming.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5f/Tortellini_di_Valeggio_sul_Mincio_forming.webm/Tortellini_di_Valeggio_sul_Mincio_forming.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5f/Tortellini_di_Valeggio_sul_Mincio_forming.webm/Tortellini_di_Valeggio_sul_Mincio_forming.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 12,
    "author": "Reinhard Müller",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_89644494",
    "sourceProvider": "wikimedia_commons",
    "pageId": 89644494,
    "sourceTitle": "File:Cooking Salmon 20200410 141528.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cooking_Salmon_20200410_141528.webm",
    "caption": "Pan-searing herb-seasoned salmon fillets until crisp and golden brown.",
    "category": "Restaurants",
    "location": "Restaurant Kitchen",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3c/Cooking_Salmon_20200410_141528.webm/960px-Cooking_Salmon_20200410_141528.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3c/Cooking_Salmon_20200410_141528.webm/Cooking_Salmon_20200410_141528.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3c/Cooking_Salmon_20200410_141528.webm/Cooking_Salmon_20200410_141528.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 58,
    "author": "Edvaldo LL Souza",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_129603278",
    "sourceProvider": "wikimedia_commons",
    "pageId": 129603278,
    "sourceTitle": "File:Pounding of fufu in Northern Ghana.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Pounding_of_fufu_in_Northern_Ghana.webm",
    "caption": "Traditional rhythmic pounding of smooth warm fufu in northern Ghana.",
    "category": "Restaurants",
    "location": "Tamale, Ghana",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Pounding_of_fufu_in_Northern_Ghana.webm/960px-Pounding_of_fufu_in_Northern_Ghana.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/e1/Pounding_of_fufu_in_Northern_Ghana.webm/Pounding_of_fufu_in_Northern_Ghana.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/e1/Pounding_of_fufu_in_Northern_Ghana.webm/Pounding_of_fufu_in_Northern_Ghana.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 270,
    "height": 480,
    "durationSec": 11,
    "author": "Sir Amugi",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_87526082",
    "sourceProvider": "wikimedia_commons",
    "pageId": 87526082,
    "sourceTitle": "File:Cafe du Monde1.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cafe_du_Monde1.webm",
    "caption": "Dusting powdered sugar over hot fried beignets at an iconic French Quarter café.",
    "category": "Bakeries",
    "location": "New Orleans, Louisiana",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/Cafe_du_Monde1.webm/500px-Cafe_du_Monde1.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/22/Cafe_du_Monde1.webm/Cafe_du_Monde1.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/22/Cafe_du_Monde1.webm/Cafe_du_Monde1.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 640,
    "height": 480,
    "durationSec": 16,
    "author": "Etan J. Tal",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_162083769",
    "sourceProvider": "wikimedia_commons",
    "pageId": 162083769,
    "sourceTitle": "File:Delicious cake 02.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Delicious_cake_02.webm",
    "caption": "Layered frosted celebration cake finished with delicate bakery piping.",
    "category": "Bakeries",
    "location": "Pastry Shop",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ca/Delicious_cake_02.webm/500px-Delicious_cake_02.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/ca/Delicious_cake_02.webm/Delicious_cake_02.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/ca/Delicious_cake_02.webm/Delicious_cake_02.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 270,
    "height": 480,
    "durationSec": 6,
    "author": "Muktee1494",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_195884100",
    "sourceProvider": "wikimedia_commons",
    "pageId": 195884100,
    "sourceTitle": "File:Sassermaet frying.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Sassermaet_frying.webm",
    "caption": "Artisan spiced pork sausages sizzling slowly in a cast-iron skillet.",
    "category": "Butchers",
    "location": "Scotland",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5c/Sassermaet_frying.webm/960px-Sassermaet_frying.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5c/Sassermaet_frying.webm/Sassermaet_frying.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5c/Sassermaet_frying.webm/Sassermaet_frying.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 28,
    "author": "WhirlieWheeter",
    "licenseName": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
    "status": "active"
  },
  {
    "id": "wm_175508971",
    "sourceProvider": "wikimedia_commons",
    "pageId": 175508971,
    "sourceTitle": "File:Safari at Nairobi National Park, Aug 2025.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Safari_at_Nairobi_National_Park,_Aug_2025.webm",
    "caption": "Open savannah safari drive through wildlife grasslands near Nairobi.",
    "category": "Resorts",
    "location": "Nairobi National Park, Kenya",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Safari_at_Nairobi_National_Park%2C_Aug_2025.webm/960px-Safari_at_Nairobi_National_Park%2C_Aug_2025.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/24/Safari_at_Nairobi_National_Park%2C_Aug_2025.webm/Safari_at_Nairobi_National_Park%2C_Aug_2025.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/24/Safari_at_Nairobi_National_Park%2C_Aug_2025.webm/Safari_at_Nairobi_National_Park%2C_Aug_2025.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 11,
    "author": "ROCKY",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_38416589",
    "sourceProvider": "wikimedia_commons",
    "pageId": 38416589,
    "sourceTitle": "File:Half Way Bay on Lake Okanagan during Golden Hour in Winter.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Half_Way_Bay_on_Lake_Okanagan_during_Golden_Hour_in_Winter.webm",
    "caption": "Golden-hour reflections shimmering across quiet mountain waters on Lake Okanagan.",
    "category": "Resorts",
    "location": "Lake Okanagan, Canada",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2b/Half_Way_Bay_on_Lake_Okanagan_during_Golden_Hour_in_Winter.webm/960px-Half_Way_Bay_on_Lake_Okanagan_during_Golden_Hour_in_Winter.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2b/Half_Way_Bay_on_Lake_Okanagan_during_Golden_Hour_in_Winter.webm/Half_Way_Bay_on_Lake_Okanagan_during_Golden_Hour_in_Winter.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2b/Half_Way_Bay_on_Lake_Okanagan_during_Golden_Hour_in_Winter.webm/Half_Way_Bay_on_Lake_Okanagan_during_Golden_Hour_in_Winter.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 30,
    "author": "Extemporalist",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_203271185",
    "sourceProvider": "wikimedia_commons",
    "pageId": 203271185,
    "sourceTitle": "File:Plated Chicken with potatoes and Grilled Whole Chicken with Yam Chips.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Plated_Chicken_with_potatoes_and_Grilled_Whole_Chicken_with_Yam_Chips.webm",
    "caption": "Plated crispy grilled whole chicken served with golden fried yam chips.",
    "category": "Restaurants",
    "location": "Abuja, Nigeria",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Plated_Chicken_with_potatoes_and_Grilled_Whole_Chicken_with_Yam_Chips.webm/500px-Plated_Chicken_with_potatoes_and_Grilled_Whole_Chicken_with_Yam_Chips.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/76/Plated_Chicken_with_potatoes_and_Grilled_Whole_Chicken_with_Yam_Chips.webm/Plated_Chicken_with_potatoes_and_Grilled_Whole_Chicken_with_Yam_Chips.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/7/76/Plated_Chicken_with_potatoes_and_Grilled_Whole_Chicken_with_Yam_Chips.webm/Plated_Chicken_with_potatoes_and_Grilled_Whole_Chicken_with_Yam_Chips.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 270,
    "height": 480,
    "durationSec": 14,
    "author": "Uthman salma",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "status": "active"
  },
  {
    "id": "wm_203271187",
    "sourceProvider": "wikimedia_commons",
    "pageId": 203271187,
    "sourceTitle": "File:Stirring Fried Rice in a Pan.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Stirring_Fried_Rice_in_a_Pan.webm",
    "caption": "Stir-frying aromatic spiced rice with crisp vegetables in a hot skillet.",
    "category": "Restaurants",
    "location": "West Africa",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/02/Stirring_Fried_Rice_in_a_Pan.webm/500px-Stirring_Fried_Rice_in_a_Pan.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/02/Stirring_Fried_Rice_in_a_Pan.webm/Stirring_Fried_Rice_in_a_Pan.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/02/Stirring_Fried_Rice_in_a_Pan.webm/Stirring_Fried_Rice_in_a_Pan.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 270,
    "height": 480,
    "durationSec": 7,
    "author": "Uthman salma",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "status": "active"
  },
  {
    "id": "wm_157566263",
    "sourceProvider": "wikimedia_commons",
    "pageId": 157566263,
    "sourceTitle": "File:3D Print Timelapse BambuLab P1S.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:3D_Print_Timelapse_BambuLab_P1S.webm",
    "caption": "High-speed desktop 3D printer timelapse building precision layered parts.",
    "category": "Shops",
    "location": "Maker Studio",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/45/3D_Print_Timelapse_BambuLab_P1S.webm/960px-3D_Print_Timelapse_BambuLab_P1S.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/45/3D_Print_Timelapse_BambuLab_P1S.webm/3D_Print_Timelapse_BambuLab_P1S.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/45/3D_Print_Timelapse_BambuLab_P1S.webm/3D_Print_Timelapse_BambuLab_P1S.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 13,
    "author": "MDXDave",
    "licenseName": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "status": "active"
  },
  {
    "id": "wm_147685722",
    "sourceProvider": "wikimedia_commons",
    "pageId": 147685722,
    "sourceTitle": "File:Wood curving process 5.webm",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Wood_curving_process_5.webm",
    "caption": "Master Ugandan woodcarver chiseling fine sculptural details in hardwood.",
    "category": "Shops",
    "location": "Kampala, Uganda",
    "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Wood_curving_process_5.webm/960px-Wood_curving_process_5.webm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
    "videoUrl": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/fc/Wood_curving_process_5.webm/Wood_curving_process_5.webm.480p.vp9.webm",
    "videoUrlLow": "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/fc/Wood_curving_process_5.webm/Wood_curving_process_5.webm.240p.vp9.webm",
    "mimeType": "video/webm",
    "width": 854,
    "height": 480,
    "durationSec": 16,
    "author": "Ainembabazi leviticus",
    "licenseName": "CC0",
    "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    "status": "active"
  }
];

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

export function sanitizeVideoRecord(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim();
  const sourceProvider = String(raw.sourceProvider || raw.source_provider || "wikimedia_commons").trim();
  const isBizVideo = sourceProvider === "procinity_business";
  const videoUrl = String(raw.videoUrl || raw.video_url || "").trim();
  const videoUrlLow = String(raw.videoUrlLow || raw.video_url_low || videoUrl).trim();
  const rawSourceUrl = String(raw.sourceUrl || raw.source_url || (isBizVideo ? videoUrl : "")).trim();
  const rawThumb = String(raw.thumbnailUrl || raw.thumbnail_url || "").trim();
  const status = String(raw.status || "active").trim().toLowerCase();
  if (!id || status !== "active") return null;
  if (isBizVideo) {
    if (!isValidHttpsUrl(videoUrl) && !isValidLocalVideoUrl(videoUrl)) return null;
    if (rawThumb && !isValidThumbOrImageUrl(rawThumb)) return null;
  } else {
    if (!isValidHttpsUrl(videoUrl)) return null;
    if (!isValidHttpsUrl(rawThumb) || !isValidHttpsUrl(rawSourceUrl)) return null;
  }
  const thumbnailUrl = rawThumb;
  const sourceUrl = rawSourceUrl || videoUrl;
  const safeVideoLow = (isValidHttpsUrl(videoUrlLow) || (isBizVideo && isValidLocalVideoUrl(videoUrlLow))) ? videoUrlLow : videoUrl;
  return {
    id,
    sourceProvider,
    pageId: Number(raw.pageId ?? raw.page_id ?? 0) || null,
    sourceTitle: String(raw.sourceTitle || raw.source_title || ""),
    sourceUrl,
    caption: String(raw.caption || "").trim() || "Featured community clip",
    category: String(raw.category || "Shops").trim() || "Shops",
    location: String(raw.location || "").trim(),
    thumbnailUrl,
    videoUrl,
    videoUrlLow: safeVideoLow,
    mimeType: String(raw.mimeType || raw.mime_type || (isBizVideo ? "video/mp4" : "video/webm")),
    width: Math.max(240, Number(raw.width) || 640),
    height: Math.max(180, Number(raw.height) || 360),
    durationSec: Math.min(600, Math.max(1, Number(raw.durationSec ?? raw.duration_sec ?? 15) || 15)),
    author: String(raw.author || raw.businessName || raw.business_name || "Wikimedia Commons Contributor").trim(),
    licenseName: String(raw.licenseName || raw.license_name || (isBizVideo ? "Business Video" : "CC BY-SA")).trim(),
    licenseUrl: isValidHttpsUrl(raw.licenseUrl || raw.license_url)
      ? String(raw.licenseUrl || raw.license_url).trim()
      : (isBizVideo ? (isValidHttpsUrl(sourceUrl) ? sourceUrl : "") : "https://creativecommons.org/licenses/"),
    businessName: String(raw.businessName || raw.business_name || "").trim(),
    businessCategory: String(raw.businessCategory || raw.business_category || "").trim(),
    businessUrl: String(raw.businessUrl || raw.business_url || "").trim(),
    procinityBusinessId: String(raw.procinityBusinessId || raw.procinity_business_id || "").trim(),
    verificationStatus: String(raw.verificationStatus || raw.verification_status || "unverified").trim(),
    verificationSource: String(raw.verificationSource || raw.verification_source || "").trim(),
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

/**
 * Computes the target video post count for a given number of non-video Discover items.
 * Aims for ~10-15% (1-2 video posts per 10-15 feed items), never exceeds 15%,
 * and never forces videos into tiny lists.
 */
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

/**
 * Selects rotated, category-diversified videos from the approved pool.
 * Strictly avoids duplicating IDs in `excludeIds` (current session) or `recentIds` (recent user history).
 * If eligible fresh supply is smaller than target quota, returns fewer (or 0) videos — NEVER repeats recent clips.
 */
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

  // Shuffle within category buckets and interleave categories so back-to-back videos vary nicely.
  const byCat = new Map();
  for (const v of eligibleFresh) {
    if (!byCat.has(v.category)) byCat.set(v.category, []);
    byCat.get(v.category).push(v);
  }
  const catOrder = seededShuffle(Array.from(byCat.keys()), (Number(seed) || Math.floor(Math.random() * 100000)) + 17);
  const buckets = catOrder.map((c, idx) => seededShuffle(byCat.get(c), (Number(seed) || Math.floor(Math.random() * 100000)) + 53 * (idx + 1)));

  const interleaved = [];
  let added = true;
  while (added && interleaved.length < quota) {
    added = false;
    for (const q of buckets) {
      if (q.length > 0 && interleaved.length < quota) {
        interleaved.push(q.shift());
        added = true;
      }
    }
  }

  return {
    selected: interleaved,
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
    for (const v of APPROVED_DISCOVER_VIDEOS) {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO discover_videos
          (id, source_provider, page_id, source_title, source_url, caption, category, location, thumbnail_url, video_url, video_url_low, mime_type, width, height, duration_sec, author, license_name, license_url, status, failure_count, last_verified_at, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, 'active', 0, ?19, ?19, ?19)`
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
    // Return oldest->newest so slice(-window) retains most recent IDs cleanly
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
    // Keep per-viewer table compact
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

    // Do not auto-deactivate local/B2 uploaded business videos from external probe failures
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
      "SELECT id, page_id FROM discover_videos WHERE status = 'active' AND source_provider = 'wikimedia_commons' AND page_id IS NOT NULL LIMIT 50"
    ).all();
    const rows = Array.isArray(res && res.results) ? res.results : [];
    const pageIds = rows.map((r) => Number(r.page_id)).filter((n) => Number.isFinite(n) && n > 0);
    if (!pageIds.length) return { ok: true, checked: 0, deactivated: 0 };

    const apiUrl =
      "https://commons.wikimedia.org/w/api.php?action=query&format=json&pageids=" +
      encodeURIComponent(pageIds.join("|")) +
      "&prop=videoinfo&viprop=url|mime|size|derivatives|extmetadata&viurlwidth=640";
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 7000) : null;
    const apiRes = await fetch(apiUrl, {
      headers: { "User-Agent": "ProcinityDiscoverBot/1.0 (https://procinity.app)" },
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (timer) clearTimeout(timer);
    if (!apiRes.ok) return { ok: false, checked: 0, status: apiRes.status };

    const data = await apiRes.json();
    const pages = data && data.query && data.query.pages ? data.query.pages : {};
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
      const pick = (rx) => derivs.find((d) => rx.test(String(d.src || "")) && /video\/webm/i.test(String(d.type || "")));
      const dMain = pick(/\.480p\.vp9\.webm/i) || pick(/\.360p\.vp9\.webm/i) || pick(/\.240p\.vp9\.webm/i);
      const dLow = pick(/\.240p\.vp9\.webm/i) || pick(/\.360p\.vp9\.webm/i) || dMain;
      if (dMain && isValidHttpsUrl(dMain.src) && isValidHttpsUrl(vi.thumburl)) {
        await env.DB.prepare(
          "UPDATE discover_videos SET thumbnail_url = ?2, video_url = ?3, video_url_low = ?4, last_verified_at = ?5, updated_at = ?5 WHERE id = ?1"
        )
          .bind(row.id, vi.thumburl, dMain.src, (dLow && dLow.src) || dMain.src, now)
          .run();
      }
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
