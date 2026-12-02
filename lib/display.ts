import type { Channel } from './cricfy';
export function eventTime(v?:string){return v?Date.parse(v.replace(/^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})$/,'$1-$2-$3T$4$5:$6')):NaN;}
export function eventStatus(c:Channel,now:number){const a=eventTime(c.eventInfo?.startTime),b=eventTime(c.eventInfo?.endTime);return Number.isFinite(a)&&a<=now&&b>now?'live':b<=now?'finished':'upcoming';}
export function label(c:Channel){const e=c.eventInfo;return e?.teamA&&e.teamB&&e.teamA!==e.teamB?`${e.teamA} vs ${e.teamB}`:e?.eventType||c.title;}
export function imageUrl(v?:string){try{const u=new URL(v||'');return ['https:','http:'].includes(u.protocol)?u.href:undefined;}catch{return undefined;}}
