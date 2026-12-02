import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from '../scripts/stream-audit/node_modules/playwright/index.mjs';
test('actual Chrome offline navigation accepts the cached /offline.html redirect after reconstruction',{timeout:45000},async()=>{
 const sw=await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
 const server=createServer((req,res)=>{if(req.url==='/offline.html'){res.writeHead(302,{Location:'/offline'});res.end();}else if(req.url==='/sw.js'){res.writeHead(200,{'Content-Type':'application/javascript'});res.end(sw);}else if(req.url==='/offline'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<html><body><h1>Saved offline listings regression fixture</h1></body></html>');}else{res.writeHead(200,{'Content-Type':'text/html'});res.end('<html><body><script>navigator.serviceWorker.register("/sw.js")</script>Online fixture</body></html>');}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});
 try{const context=await browser.newContext(),page=await context.newPage(),base='http://127.0.0.1:'+server.address().port;await page.goto(base);await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);const cached=await page.evaluate(async()=>{const r=await caches.match('/offline.html');return {redirected:r.redirected,status:r.status};});assert.equal(cached.redirected,true);assert.equal(cached.status,200);await context.setOffline(true);await page.goto(base+'/?offline-regression=1');await page.getByRole('heading',{name:'Saved offline listings regression fixture'}).waitFor();}finally{await browser.close();await new Promise(r=>server.close(r));}
});
