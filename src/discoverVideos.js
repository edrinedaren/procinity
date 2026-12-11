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

export function sanitizeVideoRecord(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim();
  const thumbnailUrl = String(raw.thumbnailUrl || raw.thumbnail_url || "").trim();
  const videoUrl = String(raw.videoUrl || raw.video_url || "").trim();
  const videoUrlLow = String(raw.videoUrlLow || raw.video_url_low || videoUrl).trim();
  const sourceUrl = String(raw.sourceUrl || raw.source_url || "").trim();
  const status = String(raw.status || "active").trim().toLowerCase();
  if (!id || status !== "active") return null;
  if (!isValidHttpsUrl(thumbnailUrl) || !isValidHttpsUrl(videoUrl) || !isValidHttpsUrl(sourceUrl)) return null;
  return {
    id,
    sourceProvider: String(raw.sourceProvider || raw.source_provider || "wikimedia_commons"),
    pageId: Number(raw.pageId ?? raw.page_id ?? 0) || null,
    sourceTitle: String(raw.sourceTitle || raw.source_title || ""),
    sourceUrl,
    caption: String(raw.caption || "").trim() || "Featured community clip",
    category: String(raw.category || "Shops").trim() || "Shops",
    location: String(raw.location || "").trim(),
    thumbnailUrl,
    videoUrl,
    videoUrlLow: isValidHttpsUrl(videoUrlLow) ? videoUrlLow : videoUrl,
    mimeType: String(raw.mimeType || raw.mime_type || "video/webm"),
    width: Math.max(240, Number(raw.width) || 640),
    height: Math.max(180, Number(raw.height) || 360),
    durationSec: Math.max(1, Number(raw.durationSec ?? raw.duration_sec ?? 15) || 15),
    author: String(raw.author || "Wikimedia Commons Contributor").trim(),
    licenseName: String(raw.licenseName || raw.license_name || "CC BY-SA").trim(),
    licenseUrl: isValidHttpsUrl(raw.licenseUrl || raw.license_url)
      ? String(raw.licenseUrl || raw.license_url).trim()
      : "https://creativecommons.org/licenses/",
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
              author, license_name, license_url, status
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

    const [thumbOk, videoOk] = await Promise.all([
      probeMediaUrl(row.thumbnail_url, false),
      probeMediaUrl(row.video_url, true),
    ]);
    const now = Date.now();
    const nextFails = Number(row.failure_count || 0) + 1;
    const shouldDeactivate = !thumbOk || !videoOk || nextFails >= 2 || /media_error|404|410|broken/i.test(String(reason));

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
