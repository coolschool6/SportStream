import type {HomeData,Channel} from './cricfy';
export const SNAPSHOT_KEY='sportstream-offline-v1';
// Deliberately persist display text only: no URLs, headers, licenses or sessions.
export function offlineSnapshot(data:HomeData){
 const text=(v:unknown)=>typeof v==='string'?v.slice(0,240):'';
 const row=(c:Channel)=>({title:text(c.title),sport:text(c.eventInfo?.eventCat||c.cat),teamA:text(c.eventInfo?.teamA),teamB:text(c.eventInfo?.teamB),startTime:text(c.eventInfo?.startTime)});
 return {version:1,savedAt:Date.now(),catalogAt:data.fetchedAt,events:data.events.slice(0,300).map(row),channels:data.channels.slice(0,300).map(row)};
}
