import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const base=process.argv[2]||'http://127.0.0.1:5173',out=process.argv[3];
const browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();
const results=[],now=Date.now();let mode='good',attempts=0;
const event={id:'fixture-event',slug:'fixture-event',title:'Fixture Home vs Fixture Away',cat:'Football',image:'',eventInfo:{teamA:'Fixture Home',teamB:'Fixture Away',eventName:'Fixture League',eventCat:'Football',startTime:String(Math.floor(now/1000)-600),endTime:String(Math.floor(now/1000)+3600)}};
const catalog={events:[event],channels:[],categories:[],eventCategories:[],fetchedAt:now,errors:[]};
await context.route('**/api/**',async route=>{const url=new URL(route.request().url());
 if(url.pathname==='/api/catalog')return route.fulfill({json:mode==='good'?catalog:mode==='partial'?{...catalog,events:[],errors:['categories/live-events.txt: Provider unavailable']}:mode==='empty'?{...catalog,events:[]}:{...catalog,events:null}});
 if(url.pathname.startsWith('/api/channel/'))return route.fulfill({json:{streams:[{index:0,title:'Fixture Sports 1',verifiedGroup:'resource-0',verification:'exact-provider-resource'},{index:1,title:'Fixture Sports 2',verifiedGroup:'resource-1',verification:'exact-provider-resource'}]}});
 if(url.pathname.startsWith('/api/play/')){attempts++;return route.fulfill({status:503,json:{error:'Fixture unavailable',diagnostic:{category:'provider-unavailable'}}});}
 return route.fulfill({status:404,json:{error:'Fixture only'}});
});
try{
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>localStorage.getItem('sportstream-listings-v1'));
 const refresh=async()=>{await page.getByRole('button',{name:'Refresh listings',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[aria-label="Refresh listings"]').disabled);};
 await refresh();assert.equal(await page.locator('.event-row').count(),1);
 mode='partial';await refresh();assert.equal(await page.locator('.event-row').count(),1);assert.match(await page.locator('.notice').innerText(),/Couldn’t refresh/);results.push('Partial HTTP 200 failure preserves matches and shows warning');
 mode='invalid';await refresh();assert.equal(await page.locator('.event-row').count(),1);results.push('Malformed refresh preserves matches');
 mode='good';await refresh();assert.equal(await page.locator('.notice').count(),0);results.push('Successful refresh clears stale warning');
 await page.locator('.event-row .watch-button').click();await page.locator('.source').first().waitFor();await page.waitForTimeout(500);assert.equal(attempts,0);assert.match(await page.locator('.player-message').innerText(),/Choose a source/);assert.equal(await page.getByText('Match content unconfirmed',{exact:true}).count(),2);results.push('Event lookup never automatically starts an unconfirmed first source');
 await page.locator('.source').first().click();await page.waitForFunction(()=>document.querySelector('.player-dialog').dataset.playbackState==='error');assert.equal(attempts,1);await page.getByRole('button',{name:'Wrong match',exact:true}).click();assert.equal(await page.locator('.source').first().isDisabled(),true);await page.waitForTimeout(500);assert.equal(attempts,1);results.push('Wrong-match report stops and excludes the feed without selecting unrelated content');
 await page.getByRole('button',{name:'Close player',exact:true}).click();mode='empty';await refresh();assert.equal(await page.locator('.event-row').count(),0);results.push('Genuinely successful empty listings clear old events');
 const report={checkedAt:new Date().toISOString(),browser:browser.version(),note:'Fixture APIs only; no broadcast playback or source-content verification.',passed:results.length,results};if(out)await writeFile(out,JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await context.close();await browser.close();}
