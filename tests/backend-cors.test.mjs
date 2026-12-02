import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {chromium} from '../scripts/stream-audit/node_modules/playwright/index.mjs';
import {apiPreflight,corsForApi} from '../lib/backend-cors.ts';
const frontend='https://sportstream-three.vercel.app';
test('only the owned Vercel frontend can preflight JSON and range requests',()=>{
 const make=(origin,headers='content-type, range')=>new Request('https://backend.example/api/play/test',{method:'OPTIONS',headers:{origin,'access-control-request-method':'POST','access-control-request-headers':headers}});
 const ok=apiPreflight(make(frontend));assert.equal(ok.status,204);assert.equal(ok.headers.get('access-control-allow-origin'),frontend);assert.equal(ok.headers.get('access-control-allow-credentials'),null);
 assert.equal(apiPreflight(make('https://untrusted.example')).status,403);assert.equal(apiPreflight(make(frontend,'authorization')).status,403);
});
test('CORS preserves streamed range data and does not change unrelated requests',async()=>{
 const req=new Request('https://backend.example/api/media/test',{headers:{origin:frontend}}),source=new Response(new Uint8Array([1,2,3]),{status:206,headers:{'Content-Range':'bytes 0-2/10','Cache-Control':'private, max-age=5'}});
 const out=corsForApi(req,source);assert.equal(out.status,206);assert.equal(out.headers.get('content-range'),'bytes 0-2/10');assert.equal(out.headers.get('cache-control'),'private, max-age=5');assert.equal(out.headers.get('vary'),'Origin');assert.deepEqual([...new Uint8Array(await out.arrayBuffer())],[1,2,3]);
 const sameOrigin=new Request('https://backend.example/api/catalog'),original=new Response('unchanged');assert.equal(corsForApi(sameOrigin,original),original);assert.equal(corsForApi(new Request('https://backend.example/',{headers:{origin:frontend}}),original),original);
});
test('real Chrome can complete an allowed cross-origin JSON POST through the preflight policy',{timeout:45000},async()=>{
 let origin='',preflights=0,posts=0;const trusted=new Set();
 const backend=createServer((req,res)=>{const request=new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers});let response=apiPreflight(request,trusted);if(response)preflights++;else{posts++;response=corsForApi(request,Response.json({fixture:'authorized first-party frontend'}),trusted);}res.writeHead(response.status,Object.fromEntries(response.headers));void response.arrayBuffer().then(b=>res.end(Buffer.from(b)));});
 const app=createServer((_req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>First-party CORS fixture</title>');});
 await Promise.all([new Promise(r=>backend.listen(0,'127.0.0.1',r)),new Promise(r=>app.listen(0,'127.0.0.1',r))]);origin='http://127.0.0.1:'+app.address().port;trusted.add(origin);
 const browser=await chromium.launch({channel:'chrome',headless:true});try{const page=await browser.newPage();await page.goto(origin);const data=await page.evaluate(async url=>(await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).json(),'http://127.0.0.1:'+backend.address().port+'/api/play/test');assert.equal(data.fixture,'authorized first-party frontend');assert.equal(preflights,1);assert.equal(posts,1);}finally{await browser.close();await Promise.all([new Promise(r=>backend.close(r)),new Promise(r=>app.close(r))]);}
});
