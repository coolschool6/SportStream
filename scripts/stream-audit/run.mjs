import {chromium,firefox,webkit} from 'playwright';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {BASE,clean,delay,scheduled} from './inventory.mjs';
import {installMonitor,snapshot} from './monitor.mjs';
const args=process.argv.slice(2),arg=(name,fallback)=>{const i=args.indexOf('--'+name);return i>=0?args[i+1]:fallback;};
const mode=arg('mode','smoke'),browserName=arg('browser','chrome'),limit=Number(arg('channels',mode==='smoke'?3:12)),sourceLimit=Number(arg('max-sources',1));
const startupSeconds=Number(arg('startup',mode==='smoke'?30:45)),observeSeconds=Number(arg('observe',mode==='extended'?150:mode==='smoke'?12:30)),budgetSeconds=Number(arg('budget',1800)),gap=Number(arg('gap',2000));
const sourcePath=arg('inventory'),out=path.resolve(arg('out','runs/'+browserName+'-'+mode+'.json')),specific=(arg('slugs','')||'').split(',').filter(Boolean),automatic=args.includes('--automatic'),blockSW=args.includes('--block-sw');
if(!sourcePath)throw Error('--inventory <inventory.json> required');
const inv=JSON.parse(await readFile(sourcePath,'utf8'));if(inv.base!==BASE)throw Error('Inventory target differs from the configured production origin');
const options={headless:!args.includes('--headed')};if(['chrome','edge'].includes(browserName))options.channel=browserName==='edge'?'msedge':'chrome';
const launch=browserName==='firefox'?firefox:browserName==='webkit'?webkit:chromium;
const result={schemaVersion:1,base:BASE,mode,browser:browserName,startedAt:new Date().toISOString(),settings:{startupSeconds,observeSeconds,budgetSeconds,sourceLimit,oneSimultaneousPlayback:true,gapMilliseconds:gap,automatic,serviceWorkers:blockSW?'blocked':'allowed',headless:options.headless},environment:{platform:process.platform,node:process.version},records:[],pwa:{},notes:[]};
await mkdir(path.dirname(out),{recursive:true});const save=async()=>writeFile(out,JSON.stringify(result,null,2));
const progress=(phase,details={})=>console.log(JSON.stringify({phase,browser:browserName,...details}));
let browser,context,page,rateLimited=false,apiFailures=0,network=[],networkTotals={},consoleErrors=[],begin=Date.now();
function classify(samples,start,terminal,hasFrames){
 const last=samples.at(-1)||{};const text=last.message||'';const code=Number(text.match(/Player error (\d+)/)?.[1]||0);
 if(hasFrames){const transitions=samples.filter((s,i)=>i&&s.currentTime!==null&&samples[i-1].currentTime!==null&&s.currentTime-samples[i-1].currentTime>5).length;const stalled=samples.filter(s=>!s.paused&&s.readyState<3).length;return {classification:transitions>1||stalled>=4?'UNSTABLE':start>15000?'SLOW STARTUP':'WORKING',failureCategory:transitions>1||stalled>=4?'Excessive buffering':null};}
 if(/geographic|geo.?block|not available in your (country|region)/i.test(text))return {classification:'RESTRICTED',failureCategory:'Geographic restriction'};
 if(/unauthoriz|forbidden|access denied/i.test(text))return {classification:'RESTRICTED',failureCategory:'Authorization error'};
 if(/browser does not support|not supported in this browser/i.test(text))return {classification:'UNSUPPORTED',failureCategory:'Browser compatibility'};
 if(last.embed)return {classification:'INCONCLUSIVE',failureCategory:'Embedded player: video metrics unavailable in top-level player'};
 if(code>=6000&&code<7000)return {classification:'FAILED',failureCategory:'DRM compatibility or license error (cause unresolved)'};
 if(last.error===4)return {classification:'FAILED',failureCategory:'Unsupported source/format (codec cause unconfirmed)'};
 if(last.error===3)return {classification:'FAILED',failureCategory:'Browser media decode error'};
 if(/took too long|timed out/i.test(text))return {classification:'FAILED',failureCategory:'Network/provider startup timeout'};
 if(/provider returned|could not be played|Choose another source|Player error|Unable to load the listed/i.test(text)||terminal)return {classification:'FAILED',failureCategory:code?'Player error '+code:'Provider or website playback failure (unresolved)'};
 return {classification:'INCONCLUSIVE',failureCategory:'Startup not established within audit deadline'};
}
function scrub(s){return {...s,message:clean(s.message),sourceLabels:s.sourceLabels.map(clean),scriptErrors:s.scriptErrors.map(clean)};}
let channelClickedAt=0;
async function openChannel(row){
 await page.goto(BASE,{waitUntil:'domcontentloaded',timeout:35000});
 await page.waitForFunction(()=>window.__sportAudit?.hydrated,{},{timeout:20000});
 if(row.kind==='event'){channelClickedAt=Date.now();await page.getByRole('button',{name:'Watch '+row.name,exact:true}).click({timeout:15000});}
 else{await page.getByRole('button',{name:'TV channels',exact:true}).click();if(row.category!=='Sports')await page.locator('.category-nav').getByRole('button',{name:row.category,exact:true}).click();channelClickedAt=Date.now();await page.locator('.channel-open').filter({has:page.getByRole('heading',{name:row.name,exact:true})}).first().click({timeout:25000});}
 await page.getByRole('button',{name:'Close player',exact:true}).waitFor({timeout:10000});
 await page.getByRole('checkbox',{name:/Automatically try up to three (?:sources|verified alternatives)/}).setChecked(automatic);
}
async function measure(row,index){
 let samples=[],terminal=false,natural=0,startup=null,first=null,lastProgress=null,sourceChanged=false,playGesture=false;
 const baseline=scrub(await page.evaluate(snapshot));const started=index===0?channelClickedAt:Date.now();
 if(index>0){const buttons=page.locator('.source');if(await buttons.count()<=index)return null;await buttons.nth(index).click();}
 const networkStart=network.length,consoleStart=consoleErrors.length,networkBefore=JSON.parse(JSON.stringify(networkTotals));
 while(Date.now()-started<(startup===null?startupSeconds*1000:startup+observeSeconds*1000)){
  if(rateLimited)break;
  await delay(1000);const s=scrub(await page.evaluate(snapshot));samples.push(s);
  if(s.activeSource!==null&&s.activeSource!==index)sourceChanged=true;
  const p=samples.at(-2);const delta=p?s.currentTime-p.currentTime:0;
  if(p&&delta>.25&&delta<3.5&&!s.paused&&s.readyState>=2)natural++;else if(p)natural=0;
  const frameIncrease=s.frames-(index===0?0:baseline.frames);
  if(startup===null&&natural>=2&&s.width>0&&s.height>0&&frameIncrease>=5){startup=Date.now()-started;first=s;lastProgress=s;progress('playback-started',{channel:row.name,source:s.activeSource,startupMilliseconds:startup,dimensions:s.width+'x'+s.height});}
  if(s.paused&&s.readyState>=2&&!playGesture){await page.locator('.player-dialog video').press('Space').catch(()=>{});playGesture=true;}
  if(/Choose another source or retry\.|No sources are listed yet|Unable to load the listed/i.test(s.message)&&!automatic){terminal=true;break;}
  if(samples.length%10===0)progress('observing',{channel:row.name,source:s.activeSource,elapsed:Math.round((Date.now()-started)/1000),frames:s.frames-baseline.frames});
 }
 const last=samples.at(-1)||baseline;const presentationDelta=first?last.frames-first.frames:0,timeAdvance=first?last.currentTime-first.currentTime:0;
 const observedSamples=startup===null?samples:samples.filter(s=>s.at>=started+startup);
 let verdict=classify(observedSamples,startup,terminal,startup!==null&&presentationDelta>0&&timeAdvance>1);
 // Large live-timeline discontinuities can be source switches, not uninterrupted playback.
 if(sourceChanged&&startup!==null&&last.activeSource!==index)verdict={...verdict};
 const stalls=[];let stallStart=null;for(const [position,s] of observedSamples.entries()){const previous=observedSamples[position-1];const stuck=previous&&!s.paused&&s.currentTime-previous.currentTime<.15;if(stuck&&stallStart===null)stallStart=s.at;if(!stuck&&stallStart!==null){if(s.at-stallStart>=2000)stalls.push((s.at-stallStart)/1000);stallStart=null;}}if(stallStart!==null&&last.at-stallStart>=2000)stalls.push((last.at-stallStart)/1000);
 if(['WORKING','SLOW STARTUP'].includes(verdict.classification)&&(stalls.length>=2||stalls.reduce((a,b)=>a+b,0)>=5))verdict={classification:'UNSTABLE',failureCategory:'Excessive buffering'};
 return {channelId:row.id,channel:row.name,category:row.category,sport:row.sport,kind:row.kind,scheduledState:scheduled({eventInfo:row.kind==='event'?{startTime:row.start,endTime:row.end}:undefined}),browser:browserName,mode,sourceIndex:index,requestedSource:clean(last.sourceLabels[index]||'Initial source'),actualSourceIndex:last.activeSource,actualSource:clean(last.sourceLabels[last.activeSource]||''),sourcesListed:last.sourceLabels.length,autoFailoverObserved:sourceChanged,startedAt:new Date(started).toISOString(),...verdict,playerUiInitialized:baseline.playerOpen,engineLibraryLoaded:await page.evaluate(()=>!!window.shaka?.Player),startupMilliseconds:startup,startupMeasurement:'upper bound from source/open click to confirmed consecutive natural progression and presented frames',observationSeconds:startup===null?0:Math.max(0,(Date.now()-started-startup)/1000),videoWidth:last.width,videoHeight:last.height,readyState:last.readyState,paused:last.paused,mediaError:last.error,presentedFrameCallbacksDuringObservation:presentationDelta,mediaTimeAdvanceSeconds:timeAdvance,totalVideoFrames:last.totalFrames,droppedFrames:last.droppedFrames,droppedFramesDuringObservation:first&&last.droppedFrames!==null&&first.droppedFrames!==null?last.droppedFrames-first.droppedFrames:null,totalFramesDuringObservation:first&&last.totalFrames!==null&&first.totalFrames!==null?last.totalFrames-first.totalFrames:null,stallCount:stalls.length,stallSeconds:stalls.reduce((a,b)=>a+b,0),waitingEvents:last.waiting-baseline.waiting,stalledEvents:last.stalled-baseline.stalled,serviceWorkerControlled:last.swControlled,playerState:last.playerState,playerDiagnostic:last.playerDiagnostic,displayMessage:clean(last.message),sourceStates:last.sourceStates,sourceLabels:last.sourceLabels,network:network.slice(networkStart),networkCounts:Object.fromEntries(Object.entries(networkTotals).map(([k,v])=>[k,{responses:v.responses-(networkBefore[k]?.responses||0),fromServiceWorker:v.fromServiceWorker-(networkBefore[k]?.fromServiceWorker||0)}])),consoleErrors:consoleErrors.slice(consoleStart),samples};
}
try{
 browser=await launch.launch(options);result.environment.browserVersion=browser.version();
 context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:blockSW?'block':'allow'});await context.addInitScript(installMonitor);page=await context.newPage();
 page.on('response',response=>{const url=new URL(response.url());const kind=url.origin===new URL(BASE).origin?url.pathname.startsWith('/api/media/')?'media-proxy':url.pathname.startsWith('/api/license/')?'license':url.pathname.startsWith('/api/play/')?'playback-session':url.pathname.startsWith('/api/channel/')?'source-metadata':url.pathname==='/api/catalog'?'catalog':null:null;if(kind){networkTotals[kind]||={responses:0,fromServiceWorker:0};networkTotals[kind].responses++;if(response.fromServiceWorker())networkTotals[kind].fromServiceWorker++;}if(kind&&(response.status()>=400||response.fromServiceWorker()))network.push({kind,status:response.status(),fromServiceWorker:response.fromServiceWorker(),failureCategory:response.headers()['x-stream-failure']||null,upstreamStatus:Number(response.headers()['x-upstream-status'])||null});if(response.status()===429||response.headers()['x-upstream-status']==='429'){rateLimited=true;progress('rate-limit-stop');}if(kind==='catalog'&&response.status()>=500)apiFailures++;});
 page.on('console',message=>{if(message.type()==='error'&&consoleErrors.length<500)consoleErrors.push(clean(message.text()));});
 let candidates=inv.rows.filter(r=>!['UPCOMING','ENDED'].includes(r.scheduledState));if(specific.length)candidates=specific.map(id=>inv.rows.find(r=>r.id===id)).filter(Boolean);else candidates=candidates.filter(r=>r.category==='Sports'||r.kind==='event');candidates=candidates.slice(0,limit);
 result.selectedChannels=candidates.map(r=>r.id);progress('audit-start',{selected:candidates.length,mode,startupSeconds,observeSeconds});await save();
 for(const row of candidates){if(rateLimited||apiFailures>=3||Date.now()-begin>budgetSeconds*1000){result.notes.push('Stopped at rate/degradation/time budget; remaining channels NOT TESTED.');break;}
  if(row.kind==='event'&&['UPCOMING','ENDED'].includes(scheduled({eventInfo:{startTime:row.start,endTime:row.end}}))){result.records.push({channelId:row.id,channel:row.name,browser:browserName,mode,classification:'INACTIVE',failureCategory:'Outside scheduled broadcast window; not attempted'});continue;}
  progress('channel-start',{name:row.name,id:row.id});
  try{await openChannel(row);await page.locator('.source').first().waitFor({timeout:21000}).catch(()=>{});
   let count=await page.locator('.source').count();if(!count)count=1;
   for(let i=0;i<Math.min(count,sourceLimit);i++){if(rateLimited||Date.now()-begin>budgetSeconds*1000)break;const record=await measure(row,i);if(record){result.records.push(record);progress('source-complete',{channel:row.name,source:i,classification:record.classification,frames:record.presentedFrameCallbacksDuringObservation,advanced:record.mediaTimeAdvanceSeconds});await save();}await delay(gap);}
  }catch(error){result.records.push({channelId:row.id,channel:row.name,category:row.category,sport:row.sport,browser:browserName,mode,sourceIndex:null,classification:'INCONCLUSIVE',failureCategory:'Audit navigation or instrumentation limitation',displayMessage:clean(error.message)});progress('channel-inconclusive',{channel:row.name,message:clean(error.message)});await save();}
  finally{await page.getByRole('button',{name:'Close player',exact:true}).click({timeout:1500}).catch(()=>{});await delay(gap);}
 }
 // Passive PWA inspection, followed by an actual network-offline navigation test. No media recording.
 await page.goto(BASE,{waitUntil:'domcontentloaded'});await page.waitForTimeout(2000);
 const pwaConsoleStart=consoleErrors.length;
 result.pwa=await page.evaluate(async()=>{const m=document.querySelector('link[rel="manifest"]');let registration=null;try{registration=await navigator.serviceWorker?.getRegistration();}catch{}let cachesSummary=[];if(window.caches)for(const name of await caches.keys()){const keys=await(await caches.open(name)).keys();cachesSummary.push({cache:name,entries:keys.length,protectedMediaEntries:keys.filter(r=>{const u=new URL(r.url);return /^\/api\/(media|license|play)\//.test(u.pathname)||/\.(m3u8|mpd|mp4|m4s|ts|key)$/.test(u.pathname);}).length});}const offline=await caches.match('/offline.html');return {offlineCache:offline?{redirected:offline.redirected,status:offline.status,type:offline.type,responsePath:new URL(offline.url).pathname}:null,manifestLinked:!!m,serviceWorkerRegistered:!!registration,serviceWorkerControlled:!!navigator.serviceWorker?.controller,activeState:registration?.active?.state||null,waitingUpdate:!!registration?.waiting,standalone:matchMedia('(display-mode: standalone)').matches,installButtonPresent:!![...document.querySelectorAll('button')].find(b=>b.textContent.includes('Install')),caches:cachesSummary};});
 result.pwa.layoutChecks=[];for(const width of [390,768,1280]){await page.setViewportSize({width,height:844});result.pwa.layoutChecks.push(await page.evaluate(()=>({viewport:innerWidth,contentWidth:document.documentElement.scrollWidth,noHorizontalOverflow:document.documentElement.scrollWidth<=innerWidth})));}
 if(!blockSW&&result.pwa.serviceWorkerControlled){await context.setOffline(true);try{await page.goto(BASE,{waitUntil:'domcontentloaded',timeout:12000});result.pwa.offlineFallback=await page.getByRole('heading',{name:'Saved offline listings',exact:true}).isVisible();result.pwa.offlineDataTimestampVisible=await page.locator('#updated').innerText();}catch(error){result.pwa.offlineFallback=false;result.pwa.offlineError=clean(error.message);}finally{await context.setOffline(false);}}
 else result.pwa.offlineFallback='NOT TESTED';
 result.pwa.consoleErrors=consoleErrors.slice(pwaConsoleStart);
 try{const manifestResponse=await page.request.get(BASE+'/manifest.webmanifest');const manifest=await manifestResponse.json();result.pwa.manifest={status:manifestResponse.status(),name:manifest.name,display:manifest.display,start_url:manifest.start_url,scope:manifest.scope,icons:[]};for(const icon of manifest.icons){const r=await page.request.get(new URL(icon.src,BASE).href);const b=await r.body();result.pwa.manifest.icons.push({sizes:icon.sizes,purpose:icon.purpose,status:r.status(),width:b.readUInt32BE(16),height:b.readUInt32BE(20)});}}catch(error){result.pwa.manifestCheckError=clean(error.message);}
}catch(error){result.launchOrAuditError=clean(error.message);progress('environment-limitation',{message:clean(error.message)});}
finally{result.completedAt=new Date().toISOString();result.elapsedSeconds=(Date.now()-begin)/1000;await context?.close().catch(()=>{});await browser?.close().catch(()=>{});await save();progress('audit-complete',{records:result.records.length,out});}
