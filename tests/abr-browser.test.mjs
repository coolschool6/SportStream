import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {chromium} from '../scripts/stream-audit/node_modules/playwright/index.mjs';
import {smoothConfiguration} from '../lib/smooth-playback.ts';

test('actual Shaka honors the conservative start instead of the browser nominal connection estimate',{timeout:45000},async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage();
  await page.evaluate(()=>Object.defineProperty(navigator,'connection',{configurable:true,value:{downlink:10,saveData:false,addEventListener(){},removeEventListener(){}}}));
  await page.addScriptTag({path:fileURLToPath(new URL('../public/vendor/shaka-player.js',import.meta.url))});
  const estimates=await page.evaluate(async abr=>{
   const p=new shaka.Player(),config=p.getConfiguration().abr;
   const old=new shaka.abr.SimpleAbrManager();old.configure({...config,...abr,useNetworkInformation:true});const nominal=old.getBandwidthEstimate();old.release();
   const fixed=new shaka.abr.SimpleAbrManager();fixed.configure({...config,...abr});const conservative=fixed.getBandwidthEstimate();fixed.release();await p.destroy();
   return {nominal,conservative};
  },smoothConfiguration().abr);
  assert.equal(estimates.nominal,10000000,'old policy ignores the configured one-megabit start');
  assert.equal(estimates.conservative,1000000,'fixed policy honors the intended conservative start');
 }finally{await browser.close();}
});
