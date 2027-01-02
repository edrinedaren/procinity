const V="procinity-v31";
const THUMB_V="procinity-thumbs-v1";
const IMG_V="procinity-images-v1";
const IS_DEV=/^ais-(dev|pre)-/i.test(self.location.hostname)||self.location.hostname==="localhost"||self.location.hostname==="127.0.0.1";
const SHELL_URLS=["/","/index.html","/auth.js","/wallet.js","/founding.js","vendor/jsqr.js","vendor/qrcode.js","vendor/leaflet/leaflet.js","vendor/leaflet/leaflet.css","manifest.webmanifest","icons/icon-512.png"];
function fetchWithTimeout(req,opts,ms){
  const ctrl=typeof AbortController==="function"?new AbortController():null;
  let timer=null;
  const init=Object.assign({},opts||{});
  if(ctrl){
    init.signal=ctrl.signal;
    if(Number(ms)>0)timer=setTimeout(()=>{try{ctrl.abort()}catch(e){}},Number(ms));
  }
  return fetch(req,init).finally(()=>{if(timer)clearTimeout(timer)});
}
self.addEventListener("install",e=>{self.skipWaiting();if(IS_DEV)return;e.waitUntil(caches.open(V).then(c=>Promise.all(SHELL_URLS.map(u=>fetchWithTimeout(u,{cache:"no-store"},10000).then(r=>r.ok?c.put(u,r):null).catch(()=>null)))).catch(()=>{}))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>IS_DEV||(x!==V&&x!==THUMB_V&&x!==IMG_V)).map(x=>caches.delete(x)))).then(()=>IS_DEV?self.registration.unregister():null).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{if(IS_DEV||e.request.method!=="GET")return;const u=new URL(e.request.url);
if(u.origin===location.origin&&u.pathname.startsWith("/api/discover/videos/thumb/")){
  e.respondWith(caches.open(THUMB_V).then(async cache=>{
    const cached=await cache.match(e.request,{ignoreSearch:true});
    const fetchNet=()=>fetch(e.request).then(n=>{
      const ct=String((n&&n.headers.get("content-type"))||"").toLowerCase();
      if(n&&n.ok&&ct.startsWith("image/")&&!ct.includes("svg")){
        cache.put(u.pathname,n.clone()).catch(()=>{});
      }
      return n;
    });
    if(cached){
      // Serve cached genuine thumbnail immediately; refresh in background when online
      if(navigator.onLine!==false)fetchNet().catch(()=>{});
      return cached;
    }
    return fetchNet().catch(()=>new Response("Thumbnail unavailable",{status:502,headers:{"cache-control":"no-store"}}));
  }));
  return;
}
if(u.origin===location.origin&&u.pathname.startsWith("/api/images/")){
  e.respondWith(caches.open(IMG_V).then(async cache=>{
    const cached=await cache.match(e.request,{ignoreSearch:true});
    const fetchNet=()=>fetch(e.request).then(n=>{
      const ct=String((n&&n.headers.get("content-type"))||"").toLowerCase();
      if(n&&n.ok&&ct.startsWith("image/")&&!ct.includes("svg")){
        cache.put(u.pathname,n.clone()).catch(()=>{});
      }
      return n;
    });
    if(cached){
      if(navigator.onLine!==false)fetchNet().catch(()=>{});
      return cached;
    }
    return fetchNet().catch(()=>new Response("Image unavailable",{status:502,headers:{"cache-control":"no-store"}}));
  }));
  return;
}
if(u.origin!==location.origin||u.pathname.startsWith("/api/"))return;
if(u.pathname.includes("/images/")||u.pathname.includes("/assets/")||u.pathname.includes("/vendor/")||u.pathname.includes("/icons/")){e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(n=>{if(n&&n.ok){const cp=n.clone();caches.open(V).then(c=>c.put(e.request,cp));}return n})))}
else if(e.request.mode==="navigate"||u.pathname==="/"||u.pathname==="/index.html"||u.pathname==="/auth.js"||u.pathname==="/wallet.js"||u.pathname==="/founding.js"||u.pathname==="/sw.js"){e.respondWith((async()=>{try{const n=await fetchWithTimeout(e.request,{cache:"no-store"},12000);if(n&&n.ok&&u.pathname!=="/sw.js"){const cp=n.clone();caches.open(V).then(c=>c.put(e.request,cp).catch(()=>{})).catch(()=>{});}return n;}catch(err){const cached=(await caches.match(e.request))||(e.request.mode==="navigate"?((await caches.match("/index.html"))||(await caches.match("/"))):null);return cached||new Response("Unable to refresh while offline",{status:503,headers:{"cache-control":"no-store","content-type":"text/plain"}})}})())}
else{e.respondWith(fetch(e.request,{cache:"no-cache"}).then(n=>{if(n&&n.ok){const cp=n.clone();caches.open(V).then(c=>c.put(e.request,cp));}return n}).catch(()=>caches.match(e.request)))}});
