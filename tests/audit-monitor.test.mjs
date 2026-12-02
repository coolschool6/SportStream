import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {chromium} from '../scripts/stream-audit/node_modules/playwright/index.mjs';
import {installMonitor,snapshot} from '../scripts/stream-audit/monitor.mjs';
test('audit hydration marker observes the completed snapshot write without retaining storage values',{timeout:30000},async()=>{
 const server=createServer((_req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<html><body>Local instrumentation fixture</body></html>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{const context=await browser.newContext();await context.addInitScript(installMonitor);const page=await context.newPage();await page.goto('http://127.0.0.1:'+server.address().port);assert.equal(await page.evaluate(()=>!!window.__sportAudit.hydrated),false);await page.evaluate(()=>localStorage.setItem('sportstream-offline-v1','private-fixture-value'));await page.waitForFunction(()=>window.__sportAudit.hydrated);assert.equal(await page.evaluate(()=>localStorage.getItem('sportstream-offline-v1')),'private-fixture-value');const observed=await page.evaluate(snapshot);assert.ok(!JSON.stringify(observed).includes('private-fixture-value'));assert.ok(!JSON.stringify(await page.evaluate(()=>window.__sportAudit)).includes('private-fixture-value'));}finally{await browser.close();await new Promise(r=>server.close(r));}
});
