import {writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
export const BASE='https://cricfy-israe-sports.israel0909.chatgpt.site';
export const delay=ms=>new Promise(r=>setTimeout(r,ms));
export const clean=value=>String(value??'').replace(/https?:\/\/[^\s"'<>]+/gi,'[URL omitted]').replace(/\b[0-9a-f]{24,}\b/gi,'[hex value omitted]').replace(/[A-Za-z0-9_-]{80,}/g,'[opaque value omitted]').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').slice(0,600);
export function eventDate(v){return v?Date.parse(v.replace(/^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})$/,'$1-$2-$3T$4$5:$6')):NaN;}
export function scheduled(c,now=Date.now()){if(!c.eventInfo)return 'CHANNEL';const a=eventDate(c.eventInfo.startTime),b=eventDate(c.eventInfo.endTime);return a<=now&&b>now?'SCHEDULED_NOW':a>now?'UPCOMING':b<=now?'ENDED':'UNKNOWN';}
export const label=c=>c.eventInfo?.teamA&&c.eventInfo?.teamB&&c.eventInfo.teamA!==c.eventInfo.teamB?`${c.eventInfo.teamA} vs ${c.eventInfo.teamB}`:c.eventInfo?.eventType||c.title;
export async function api(route){const response=await fetch(BASE+route,{headers:{'User-Agent':'Mozilla/5.0 SportStreamFunctionalAudit/1.0'},signal:AbortSignal.timeout(30000)});if(response.status===429)throw Error('RATE_LIMIT_STOP');if(!response.ok)throw Error('Catalog HTTP '+response.status);return response.json();}
export async function inventory({allCategories=false,interval=800}={}){
 const home=await api('/api/catalog'),rows=new Map(),errors=[],startedAt=new Date().toISOString();
 const add=(c,category)=>{if(!c?.slug)return;const id=String(c.slug);const state=scheduled(c);const prior=rows.get(id);if(prior){if(!prior.categories.includes(category.title))prior.categories.push(clean(category.title));return;}
 rows.set(id,{id,name:clean(label(c)),catalogTitle:clean(c.title),category:clean(category.title),categories:[clean(category.title)],categoryId:category.id??null,sport:clean(c.eventInfo?.eventCat||''),kind:c.eventInfo?'event':'channel',scheduledState:state,start:c.eventInfo?.startTime||null,end:c.eventInfo?.endTime||null,event:clean(c.eventInfo?.eventName||''),sourceCountHint:Array.isArray(c.formats)?c.formats.length:null,sourceCountVerified:false,eligibility:['UPCOMING','ENDED'].includes(state)?'INACTIVE_AT_INVENTORY':'ELIGIBLE_FOR_BOUNDED_NORMAL_PLAYBACK',catalogOnly:true});};
 const sports=home.categories.find(c=>c.title==='Sports')||{title:'Sports'};
 for(const c of home.channels)add(c,sports);for(const c of home.events)add(c,{title:'Live Events'});
 let categoriesRead=1;
 if(allCategories)for(const category of home.categories){if(category.title==='Sports')continue;await delay(interval);try{const channels=await api('/api/category/id-'+encodeURIComponent(category.id));if(!Array.isArray(channels))throw Error('Invalid category response');for(const c of channels)add(c,category);categoriesRead++;console.log(JSON.stringify({phase:'inventory',category:clean(category.title),records:channels.length,unique:rows.size}));}catch(error){errors.push({category:clean(category.title),message:clean(error.message)});if(error.message==='RATE_LIMIT_STOP')break;}}
 return {base:BASE,startedAt,completedAt:new Date().toISOString(),categoryCount:home.categories.length,categoriesRead,allCategoriesRequested:allCategories,topLevelChannels:home.channels.length,topLevelEvents:home.events.length,errors,rows:[...rows.values()]};
}
if(process.argv[1]&&path.basename(process.argv[1])==='inventory.mjs'){
 const out=process.argv[process.argv.indexOf('--out')+1];if(!out||out==='--out')throw Error('--out <path> required');
 const result=await inventory({allCategories:process.argv.includes('--all-categories')});await mkdir(path.dirname(path.resolve(out)),{recursive:true});await writeFile(out,JSON.stringify(result,null,2));console.log(JSON.stringify({phase:'inventory-complete',unique:result.rows.length,categoriesRead:result.categoriesRead,errors:result.errors.length,out}));
}
