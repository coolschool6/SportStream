/* SportStream+ PWA. Bump VERSION when changing this worker or the offline shell. */
const VERSION='sportstream-pwa-20261127-4';
const PREFIX='sportstream-pwa-';
const SHELL=['/branding/sportstream-logo-v2.webp','/offline.html','/offline.js','/offline.css','/manifest.webmanifest','/icons/icon-192-v2.png','/icons/icon-512-v2.png','/icons/maskable-512-v2.png','/icons/apple-touch-icon-v2.png','/icons/favicon-v2.png'];
function mayHandle(request){
 const url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||request.headers.has('range')||request.headers.has('authorization')||request.headers.has('OAI-Sites-Authorization'))return false;
 // Explicit deny before any static/navigation policy. Query-bearing resources also bypass caching.
 if(url.pathname.startsWith('/api/')||/\.(?:m3u8|mpd|mp4|m4s|ts|aac|key|webm)$/i.test(url.pathname))return false;
 if(request.mode==='navigate')return true;
 if(url.search)return false;
 return SHELL.includes(url.pathname)||/^\/_next\/static\/.*\.(?:js|css|woff2?)$/.test(url.pathname);
}
self.addEventListener('install',event=>event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(SHELL))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==VERSION)await caches.delete(name);await self.clients.claim();})()));
self.addEventListener('message',event=>{if(event.data?.type==='ACTIVATE_UPDATE')void self.skipWaiting();});
self.addEventListener('fetch',event=>{
 if(!mayHandle(event.request))return;
 if(event.request.mode==='navigate'){
  // Never cache SSR HTML, which can contain changing catalog data or a watch query.
  event.respondWith(fetch(event.request).catch(async()=>{
   const saved=await caches.match('/offline.html');
   // The host redirects /offline.html to /offline. A redirected cached Response
   // cannot be used for this navigation; reconstruct one with no redirect flag.
   return saved?new Response(await saved.arrayBuffer(),{status:200,headers:saved.headers}):Response.error();
  }));return;
 }
 event.respondWith((async()=>{const cache=await caches.open(VERSION),saved=await cache.match(event.request);if(saved)return saved;const response=await fetch(event.request);if(response.ok&&response.type==='basic'&&!response.headers.has('set-cookie'))await cache.put(event.request,response.clone());return response;})());
});
