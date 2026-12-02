import type {HomeData,Channel,Category} from './cricfy';
export const CATALOG_KEY='sportstream-listings-v1';
export const MAX_LISTING_AGE=6*60*60*1000;
export const sections=['events','channels','categories','eventCategories'] as const;
export const catalogPaths=['categories/live-events.txt','categories/sports.txt','cats.txt','eventCats.txt'];
export type SectionState={updatedAt:number;stale:boolean;available:boolean};
export function sectionState(data:HomeData,key:typeof sections[number]):SectionState{
 const failed=data.errors.some(e=>e.startsWith(catalogPaths[sections.indexOf(key)]+':'))||(!data[key].length&&data.errors.some(e=>!catalogPaths.some(p=>e.startsWith(p+':'))));
 return data.sections?.[key]||{updatedAt:data.fetchedAt,stale:failed,available:!failed};
}
export function mergeListings(previous:HomeData,incoming:HomeData,now=Date.now()):HomeData{
 if(!incoming||!sections.every(k=>Array.isArray(incoming[k]))||!Array.isArray(incoming.errors))throw new Error('Invalid listings response');
 const result={...incoming,sections:{...incoming.sections}};
 for(const key of sections){const next=sectionState(incoming,key),old=sectionState(previous,key);
  if((!next.available||next.stale&&old.updatedAt>=next.updatedAt)&&old.available&&now-old.updatedAt<=MAX_LISTING_AGE&&old.updatedAt<=now){
   Object.assign(result,{[key]:previous[key]});result.sections[key]={...old,stale:true};
  }else result.sections[key]=next;
 }
 const timestamps=Object.values(result.sections).filter(s=>s.available).map(s=>s.updatedAt);
 result.fetchedAt=timestamps.length?Math.min(...timestamps):incoming.fetchedAt;return result;
}
/** Persist listing identities and display metadata only, never media addresses or credentials. */
export function listingSnapshot(data:HomeData):HomeData{
 const text=(v:unknown)=>typeof v==='string'?v.slice(0,500):'';
 const row=(c:Channel):Channel=>({id:text(String(c.id)),slug:text(c.slug),title:text(c.title),image:'',cat:text(c.cat),...(c.formats?{formats:c.formats.slice(0,30).map(f=>({title:text(f.title)}))}:{}),...(c.eventInfo?{eventInfo:Object.fromEntries(Object.entries(c.eventInfo).filter(([k])=>['teamA','teamB','eventName','eventCat','eventType','startTime','endTime','isHot'].includes(k)).map(([k,v])=>[k,typeof v==='number'?v:text(v)])) as Channel['eventInfo']}:{} )});
 const cat=(c:Category):Category=>({id:text(String(c.id)),title:text(c.title),image:''});
 return {...data,events:data.events.slice(0,500).map(row),channels:data.channels.slice(0,500).map(row),categories:data.categories.slice(0,250).map(cat),eventCategories:data.eventCategories.slice(0,250).map(cat),errors:[],sections:Object.fromEntries(sections.map(k=>[k,sectionState(data,k)]))};
}
export function readListings(value:string|null,now=Date.now()):HomeData|null{
 try{const data=JSON.parse(value||'null') as HomeData;if(!data||!sections.every(k=>Array.isArray(data[k]))||!Array.isArray(data.errors)||!Number.isFinite(data.fetchedAt)||now-data.fetchedAt>MAX_LISTING_AGE||data.fetchedAt>now)return null;return listingSnapshot(data);}catch{return null;}
}
