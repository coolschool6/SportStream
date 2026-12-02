import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedSources,nextBackup} from '../lib/playback-policy.ts';
import {ReliabilityError,providerFailure,failureResponse,diagnostic,progressState,assessProgress,safeShakaDiagnostic,shakaMessage,validateManifest} from '../lib/reliability.ts';
import {publicCategory,publicUrl,upstream,categoryResult} from '../lib/cricfy.ts';

test('unrelated numbered channels never qualify as automatic alternatives',()=>{
 const sources=verifiedSources([{link:'https://media.example.com/tnt1.m3u8',title:'TNT 1'},{link:'https://media.example.com/tnt2.m3u8',title:'TNT 2'},{link:'https://other.example.com/tnt1.m3u8',title:'TNT 1'}]);
 assert.equal(nextBackup(sources,0,new Set([0])),null);
 assert.equal(nextBackup([{index:0,title:'A'},{index:1,title:'A'}],0,new Set([0])),null);
});
test('only exact resource and identical request context can share a verification group',()=>{
 const input={link:'https://media.example.com/live.m3u8?token=private',headers:{Referer:'https://player.example.com'},title:'Feed'};
 const sources=verifiedSources([input,{...input,title:'Alternative'},{...input,headers:{Referer:'https://different.example.com'}},{link:'123',title:'Unresolved provider ID'}]);
 assert.equal(nextBackup(sources,0,new Set([0])),1);assert.notEqual(sources[0].verifiedGroup,sources[2].verifiedGroup);assert.equal(sources[3].verifiedGroup,undefined);
 assert.ok(!JSON.stringify(sources).includes('private'));assert.ok(!JSON.stringify(sources).includes('https://'));
});
test('HTTP failures retain provider status and safe structured provenance',async()=>{
 for(const status of [401,403,404,410,429,500,503]){const r=failureResponse(providerFailure(status,'120'));const body=await r.json();assert.equal(body.diagnostic.upstreamStatus,status);assert.ok(!JSON.stringify(body).includes('https://'));if(status===429){assert.equal(r.status,429);assert.equal(r.headers.get('retry-after'),'120');}}
 assert.equal(diagnostic(new Error('fetch failed')).category,'network-failure');
 assert.equal(diagnostic(new DOMException('timeout','TimeoutError')).category,'network-timeout');
});
test('public category metadata excludes connection and authorization fields',()=>{
 const c=publicCategory({id:1,title:'Sports',image:'/logo.png',catLink:'https://provider.example.com/?token=private',catLinkHeaders:'sensitive',unexpected:'sensitive'});
 assert.deepEqual(Object.keys(c),['id','title','image']);assert.ok(!JSON.stringify(c).includes('private'));assert.ok(!JSON.stringify(c).includes('sensitive'));
});
test('source validation keeps IPs, ports, credentials, local and invalid hosts blocked with safe reasons',()=>{
 for(const [url,reason] of [['https://media.example.com:8443/a','nonstandard-port'],['https://127.0.0.1/a','ip-address'],['https://[::1]/a','ip-address'],['https://u:private@media.example.com/a','embedded-credentials'],['file:///x','unsupported-scheme'],['https://media.internal/a','invalid-hostname'],['bad','invalid-url']])assert.throws(()=>publicUrl(url),e=>e instanceof ReliabilityError&&e.reason===reason&&!e.message.includes('private'));
});
test('stalls are detected despite readyState 4 and while time progresses without video frames',()=>{
 const state=progressState(),sample=(now,time,frames,extra={})=>({now,time,frames,paused:false,seeking:false,hidden:false,ended:false,readyState:4,...extra});
 assessProgress(state,sample(0,0,0));assert.equal(assessProgress(state,sample(1000,1,25)),'playing');assert.equal(assessProgress(state,sample(3500,1,25)),'buffering');assert.equal(assessProgress(state,sample(20000,1,25)),'stalled');assert.equal(assessProgress(state,sample(21000,2,50)),'playing');
 assert.equal(assessProgress(state,sample(24000,5,50)),'buffering');assert.equal(assessProgress(state,sample(41000,22,50)),'stalled');
});
test('pause, seeking and hidden tabs suspend the stall timeout',()=>{
 for(const extra of [{paused:true},{seeking:true},{hidden:true}]){const state=progressState();const s={now:0,time:0,frames:0,paused:false,seeking:false,hidden:false,ended:false,readyState:4};assessProgress(state,s);assessProgress(state,{...s,now:1000,time:1,frames:25});assert.notEqual(assessProgress(state,{...s,now:90000,...extra}),'stalled');assert.notEqual(assessProgress(state,{...s,now:91000}),'stalled');}
});
test('Shaka 1001 diagnostics retain numeric status without URLs, bodies or keys',()=>{
 const e={code:1001,category:1,severity:2,data:['https://secret.example.com/?token=private',403,'sensitive body']};assert.deepEqual(safeShakaDiagnostic(e),{code:1001,category:1,severity:2,httpStatus:403});assert.match(shakaMessage(e),/access refused/i);assert.match(shakaMessage({...e,data:['url',503]}),/unavailable/i);assert.match(shakaMessage({code:1003}),/timed out/i);
});
test('HTML error documents cannot masquerade as HLS/DASH manifests',()=>{
 assert.throws(()=>validateManifest('<html>Provider error</html>'),e=>e.category==='invalid-provider-response');validateManifest('#EXTM3U\n#EXTINF:1\na.ts');validateManifest('<?xml version="1.0"?><MPD xmlns="urn:mpeg:dash:schema:mpd:2011"></MPD>');
});
test('provider rate limit opens an origin cooldown, preventing repeated requests',async()=>{
 const old=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;return new Response('private provider body',{status:429,headers:{'Retry-After':'90'}});};
 try{await assert.rejects(upstream('https://cooldown.example.com/a'),e=>e.category==='provider-rate-limit');await assert.rejects(upstream('https://cooldown.example.com/b'),e=>e.category==='provider-rate-limit');assert.equal(calls,1);}finally{globalThis.fetch=old;}
});
test('redirect destination validation prevents requests to local addresses',async()=>{
 const old=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;return new Response(null,{status:302,headers:{location:'http://127.0.0.1/private'}});};try{await assert.rejects(upstream('https://redirect.example.com/a'),e=>e.category==='source-validation');assert.equal(calls,1);}finally{globalThis.fetch=old;}
});
test('category resilience labels last-known-good listings stale after provider failure',async()=>{
 const oldFetch=globalThis.fetch,oldNow=Date.now;let now=oldNow(),broken=false;Date.now=()=>now;
 globalThis.fetch=async url=>{const u=String(url);if(u.includes('firebaseremoteconfig'))return Response.json({entries:{cric_api2:'https://catalog.example.com/'}});if(u.endsWith('cats.txt'))return Response.json([{id:'901',title:'Fixture',catLink:'https://fixture-provider.example.com/list'}]);if(u.includes('fixture-provider'))return broken?new Response('private',{status:503}):new Response('#EXTM3U\n#EXTINF:-1,Fixture Sports\nhttps://media.example.com/live.m3u8\n');throw Error('Unexpected fixture request');};
 try{const first=await categoryResult('id-901',{});assert.equal(first.availability,'fresh');assert.equal(first.channels.length,1);broken=true;now+=61000;const saved=await categoryResult('id-901',{});assert.equal(saved.availability,'stale');assert.equal(saved.channels.length,1);assert.equal(saved.diagnostic.upstreamStatus,503);}finally{globalThis.fetch=oldFetch;Date.now=oldNow;}
});
