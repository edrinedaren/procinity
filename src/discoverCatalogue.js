const CACHE_TTL_MS=5*60*1000; let cache={at:0,rows:[]};
export function clearDiscoverCatalogueCache(){cache={at:0,rows:[]};}
function parseJsonArray(raw){if(!raw)return[];try{const v=JSON.parse(raw);return Array.isArray(v)?v.map(x=>typeof x==="string"?x:String(x&&x.url||"")).filter(Boolean):[];}catch{return[];}}
function rowToBiz(r){
 if(!r||!r.id||!r.name)return null;const imgs=parseJsonArray(r.imgs_json);
 const img=String(r.img||(imgs[0]&&imgs[0].url)||"").trim();if(!img)return null;
 return {id:String(r.id),n:String(r.name),c:String(r.category||"Others"),loc:String(r.location||""),img,imgs,
 caption:String(r.description||""),website:String(r.website||""),phone:String(r.phone||""),openingHours:String(r.opening_hours||""),
 lat:r.lat==null?null:Number(r.lat),lon:r.lon==null?null:Number(r.lon),source:"catalogue",sourceUrl:String(r.source_url||""),
 attribution:String(r.attribution||""),mediaScope:String(r.media_scope||"category"),mediaNote:String(r.media_note||""),_kind:"photo"};
}
export async function loadDiscoverCatalogue(env){
 const now=Date.now();if(cache.rows.length&&now-cache.at<CACHE_TTL_MS)return cache.rows;if(!env||!env.DB)return[];
 try{const res=await env.DB.prepare("SELECT id,name,category,location,lat,lon,description,website,phone,opening_hours,img,imgs_json,media_scope,media_note,source_url,attribution FROM discover_catalogue WHERE active=1 ORDER BY name").all();
 const rows=(res&&res.results?res.results:[]).map(rowToBiz).filter(Boolean);cache={at:now,rows};return rows;
 }catch(err){console.error("[Discover Catalogue]",err&&err.message?err.message:err);return cache.rows;}
}
