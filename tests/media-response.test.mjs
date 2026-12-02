import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {chromium} from '../scripts/stream-audit/node_modules/playwright/index.mjs';
import {relayResponseHeaders} from '../lib/media-response.ts';

test('HLS, DASH and extensionless playlist responses forbid browser caching',()=>{
 for(const [url,type] of [['https://media.example.com/live.m3u8','application/octet-stream'],['https://media.example.com/live.mpd?token=fixture','application/xml'],['https://media.example.com/watch','application/dash+xml'],['https://media.example.com/watch','application/vnd.apple.mpegurl']]){
  const result=relayResponseHeaders(new Headers({'content-type':type}),url,'https://site.example.com');
  assert.equal(result.isManifest,true);assert.equal(result.headers.get('Cache-Control'),'no-store');
 }
});
test('media range metadata and private segment caching remain intact',()=>{
 const {headers,isManifest}=relayResponseHeaders(new Headers({'content-type':'video/mp4','content-range':'bytes 0-99/500','accept-ranges':'bytes','content-length':'100'}),'https://media.example.com/chunk.m4s','https://site.example.com');
 assert.equal(isManifest,false);assert.equal(headers.get('Cache-Control'),'private, max-age=5');assert.equal(headers.get('content-range'),'bytes 0-99/500');assert.equal(headers.get('content-length'),'100');assert.equal(headers.get('Access-Control-Allow-Origin'),'https://site.example.com');
});
test('actual Chrome reproduces stale five-second live playlists and sees fresh updates with relay headers',{timeout:45000},async()=>{
 const hits={old:0,fixed:0};
 const server=createServer((req,res)=>{
  if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Live playlist cache regression</title>');return;}
  if(!['/old.mpd','/fixed.mpd'].includes(req.url)){res.writeHead(204);res.end();return;}
  const kind=req.url==='/old.mpd'?'old':'fixed',count=++hits[kind];
  const {headers}=relayResponseHeaders(new Headers({'content-type':'application/dash+xml'}),'https://media.example.com/live.mpd','http://127.0.0.1');
  if(kind==='old')headers.set('Cache-Control','private, max-age=5');
  res.writeHead(200,Object.fromEntries(headers));res.end('<MPD publishTime="'+count+'"/>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
  const result=await page.evaluate(async()=>{const get=async p=>(await fetch(p)).text();return {old:[await get('/old.mpd'),await get('/old.mpd')],fixed:[await get('/fixed.mpd'),await get('/fixed.mpd')]};});
  assert.equal(result.old[0],result.old[1]);assert.equal(hits.old,1,'old production policy reuses the stale live playlist');
  assert.notEqual(result.fixed[0],result.fixed[1]);assert.equal(hits.fixed,2,'fixed policy reaches the relay for every update');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});
