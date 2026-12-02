import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {offlineSnapshot} from '../lib/pwa-snapshot.ts';
const origin='https://sports.example.com';
function harness(){
 const listeners={},stores=new Map(),deleted=[];let requests=0,activations=0,claims=0,fail=false;
 const cache={addAll:async urls=>{for(const u of urls)stores.set(u,new Response('offline shell'));},match:async r=>stores.get(typeof r==='string'?r:new URL(r.url).pathname),put:async(r,response)=>stores.set(new URL(r.url).pathname,response)};
 const context={URL,Response,self:{location:{origin},addEventListener:(name,fn)=>listeners[name]=fn,skipWaiting:async()=>activations++,clients:{claim:async()=>claims++}},caches:{open:async()=>cache,match:cache.match,keys:async()=>['other-app','sportstream-pwa-old','sportstream-pwa-20261127-4'],delete:async n=>deleted.push(n)},fetch:async()=>{requests++;if(fail)throw Error('offline');return {ok:true,type:'basic',headers:new Headers(),clone:()=>new Response('asset')};}};
 vm.runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),context);
 function request(path,options={}){let handled=false,result;listeners.fetch({request:{url:new URL(path,origin).href,method:options.method||'GET',mode:options.navigate?'navigate':'cors',headers:new Headers(options.headers)},respondWith:p=>{handled=true;result=p;}});return {handled,result};}
 async function lifecycle(name){let task;listeners[name]({waitUntil:p=>task=p});await task;}
 return {request,lifecycle,stores,deleted,listeners,setOffline:()=>fail=true,get requests(){return requests},get activations(){return activations},get claims(){return claims}};
}
test('manifest and PNGs supply standalone app identity and required icon sizes',()=>{
 const m=JSON.parse(readFileSync(new URL('../public/manifest.webmanifest',import.meta.url)));
 assert.equal(m.name,'SportStream+');assert.equal(m.display,'standalone');assert.equal(m.scope,'/');assert.equal(m.start_url,'/');
 for(const size of [192,512]){const icon=m.icons.find(i=>i.sizes===`${size}x${size}`&&i.purpose==='any');assert.ok(icon);const png=readFileSync(new URL('../public'+icon.src,import.meta.url));assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);}
 assert.ok(m.icons.some(i=>i.purpose==='maskable'));
});
test('offline snapshot whitelists text and excludes playback credentials and URLs',()=>{
 const c={title:'Test match',slug:'x',image:'https://secret/logo',cat:'Cricket',headers:{Authorization:'secret'},streamUrls:[{link:'https://secret/video'}],eventInfo:{teamA:'A',teamB:'B',startTime:'date',drmLicense:'secret'}};
 const j=JSON.stringify(offlineSnapshot({events:[c],channels:[c],fetchedAt:123,apiKey:'secret'}));assert.ok(!j.includes('secret'));assert.ok(!j.includes('https://'));assert.equal(JSON.parse(j).catalogAt,123);
});
test('service worker bypasses media, sessions, licenses, ranges and cross-origin requests',()=>{
 const h=harness();
 for(const p of ['/api/play/test','/api/media/token/segment','/api/license/token','/api/catalog','/stream.m3u8','/x.mpd','/movie.mp4','/chunk.ts','/x.key','/offline.js?token=private','https://provider.example.com/offline.js'])assert.equal(h.request(p).handled,false,p);
 assert.equal(h.request('/offline.js',{headers:{Range:'bytes=0-10'}}).handled,false);
 assert.equal(h.request('/offline.js',{headers:{Authorization:'Bearer private'}}).handled,false);
 assert.equal(h.request('/offline.js',{method:'POST'}).handled,false);assert.equal(h.requests,0);
});
test('offline navigation including watch query serves static fallback; SSR is never cached',async()=>{
 const h=harness();await h.lifecycle('install');assert.equal(h.activations,0);h.setOffline();
 const r=h.request('/?watch=test',{navigate:true});assert.equal(r.handled,true);assert.equal(await(await r.result).text(),'offline shell');assert.equal(h.stores.has('/'),false);
});
test('cache cleanup is scoped; update activation requires explicit message',async()=>{
 const h=harness();await h.lifecycle('activate');assert.deepEqual(h.deleted,['sportstream-pwa-old']);assert.equal(h.claims,1);assert.equal(h.activations,0);h.listeners.message({data:{type:'ACTIVATE_UPDATE'}});assert.equal(h.activations,1);
});
test('known static assets are cached while unlisted files are bypassed',async()=>{
 const h=harness();const r=h.request('/_next/static/chunks/app.js');assert.equal(r.handled,true);await r.result;assert.equal(h.stores.has('/_next/static/chunks/app.js'),true);assert.equal(h.request('/arbitrary.json').handled,false);
});
