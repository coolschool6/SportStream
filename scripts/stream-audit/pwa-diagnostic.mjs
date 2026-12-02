// Isolated browser-only diagnostic: production code and server responses are not changed.
import {chromium} from 'playwright';
import {writeFile} from 'node:fs/promises';
import {BASE,clean} from './inventory.mjs';
const out=process.argv[2];if(!out)throw Error('Output JSON path required');
const original=await(await fetch(BASE+'/sw.js',{headers:{'User-Agent':'Mozilla/5.0'}})).text();
const needle="async()=>await caches.match('/offline.html')||Response.error()";
const replacement="async()=>{const cached=await caches.match('/offline.html');return cached?new Response(await cached.arrayBuffer(),{status:cached.status,statusText:cached.statusText,headers:cached.headers}):Response.error();}";
const result={site:BASE,startedAt:new Date().toISOString(),purpose:'Test whether stripping redirected response metadata in an isolated browser resolves offline navigation. No production change.',patchApplicable:original.includes(needle),runs:[]};
const browser=await chromium.launch({channel:'chrome',headless:true});
try{for(const modified of [false,true]){const context=await browser.newContext(),row={modified,interceptedWorkerScript:0};
 try{if(modified&&result.patchApplicable)await context.route('**/sw.js',async route=>{row.interceptedWorkerScript++;await route.fulfill({status:200,contentType:'text/javascript',body:original.replace(needle,replacement).replace(/const VERSION='([^']+)'/,"const VERSION='$1-diagnostic'")});});
  const page=await context.newPage();await page.goto(BASE);await page.waitForFunction(()=>!!navigator.serviceWorker?.controller,{timeout:15000});
  row.cachedFallback=await page.evaluate(async()=>{const r=await caches.match('/offline.html');return r?{redirected:r.redirected,status:r.status,responsePath:new URL(r.url).pathname}:null;});
  await context.setOffline(true);try{await page.goto(BASE,{waitUntil:'domcontentloaded',timeout:15000});row.offlineFallback=await page.getByRole('heading',{name:'Saved offline listings',exact:true}).isVisible();}catch(error){row.offlineFallback=false;row.error=clean(error.message);}
 }catch(error){row.limitation=clean(error.message);}finally{await context.close();result.runs.push(row);}}
}finally{await browser.close();result.completedAt=new Date().toISOString();await writeFile(out,JSON.stringify(result,null,2));console.log(JSON.stringify(result));}
