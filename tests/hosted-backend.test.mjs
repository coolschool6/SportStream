import test from 'node:test';
import assert from 'node:assert/strict';
import {hostedApiUrl,hostedRequestHeaders,hostedHome} from '../lib/hosted-backend.ts';
test('API forwarding preserves opaque paths/query and fixes the first-party origin',()=>{
 const u=hostedApiUrl('/api/media/opaque/segment.m4s?part=3&range=1');assert.equal(u.origin,'https://sportstream.israel0909.chatgpt.site');assert.equal(u.pathname,'/api/media/opaque/segment.m4s');assert.equal(u.search,'?part=3&range=1');
 for(const input of ['https://other.example/api/catalog','//other.example/api/catalog','/api/../../admin','/settings'])assert.throws(()=>hostedApiUrl(input));
});
test('forwarding retains range and content type while removing browser/Vercel credentials',()=>{
 const h=hostedRequestHeaders(new Headers({'range':'bytes=100-','if-range':'fixture-tag','content-type':'application/json','cookie':'private-fixture','authorization':'private-fixture','x-vercel-protection-bypass':'private-fixture','x-vercel-trusted-oidc-idp-token':'private-fixture'}));
 assert.equal(h.get('range'),'bytes=100-');assert.equal(h.get('if-range'),'fixture-tag');assert.equal(h.get('content-type'),'application/json');
 for(const key of ['cookie','authorization','x-vercel-protection-bypass','x-vercel-trusted-oidc-idp-token'])assert.equal(h.get(key),null);
});
test('server rendering reads fresh catalog data from the same first-party backend',async()=>{
 const old=globalThis.fetch;const data={events:[],channels:[],categories:[],eventCategories:[],errors:[],fetchedAt:1};let call;
 globalThis.fetch=async(url,init)=>{call={url:String(url),cache:init.cache};return Response.json(data);};
 try{assert.deepEqual(await hostedHome(),data);assert.equal(call.url,'https://sportstream.israel0909.chatgpt.site/api/catalog');assert.equal(call.cache,'no-store');}finally{globalThis.fetch=old;}
});
test('a backend refusal or invalid catalog is not presented as successful catalog data',async()=>{
 const old=globalThis.fetch;try{globalThis.fetch=async()=>new Response('Unavailable',{status:503});await assert.rejects(hostedHome(),/unavailable/);globalThis.fetch=async()=>Response.json({});await assert.rejects(hostedHome(),/Invalid/);}finally{globalThis.fetch=old;}
});
