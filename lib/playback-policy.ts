import {isConnectionFailure,connectionError} from './client-playback.ts';
import {shakaMessage} from './reliability.ts';
export type SourceOption={index:number;title:string;type?:number;verifiedGroup?:string;verification?:string};
/** Provider titles/parent lists are not proof of equivalent content. Fail closed. */
export function verifiedSources(streams:{link:string;title?:string;type?:number|string;headers?:Record<string,string>;api?:string;drmLicense?:string;drmType?:string}[]):SourceOption[]{
 const identities=new Map<string,number>();
 return streams.map((s,index)=>{let identity='';try{const u=new URL(s.link.split('|')[0]);if(['https:','http:'].includes(u.protocol))identity=JSON.stringify([s.link,s.type,s.api,s.drmLicense,s.drmType,Object.entries(s.headers||{}).sort(([a],[b])=>a.localeCompare(b))]);}catch{}
  if(identity&&!identities.has(identity))identities.set(identity,index);
  return {index,title:s.title||`Source ${index+1}`,type:Number(s.type||0),...(identity?{verifiedGroup:'resource-'+identities.get(identity),verification:'exact-provider-resource'}:{verification:'unverified'})};
 });
}
/** Bounded, exact-resource-verified alternatives only; never infer identity from labels. */
export function nextBackup(sources:SourceOption[],current:number,attempted:Set<number>,limit=3):number|null{
 if(attempted.size>=limit)return null;
 const group=sources.find(s=>s.index===current)?.verifiedGroup;if(!group)return null;
 const indices=sources.filter(s=>s.verifiedGroup===group&&s.verification==='exact-provider-resource').map(s=>s.index);
 const pivot=indices.indexOf(current);
 const ordered=[...indices.slice(pivot+1),...indices.slice(0,pivot)];
 return ordered.find(index=>!attempted.has(index))??null;
}
export function errorText(error:unknown){
 if(isConnectionFailure(error))return connectionError(typeof navigator!=='undefined'&&navigator.onLine===false).message;
 if(error instanceof Error)return error.message;
 if(error&&typeof error==='object'&&'code' in error)return shakaMessage(error);
 return 'The source could not be played';
}

/** Resource equality does not establish which match a broadcast currently carries. */
export function initialSource(sources:SourceOption[],isEvent:boolean):number|null{return isEvent?null:sources[0]?.index??null;}
export function requiresSourceChoice(channel:{eventInfo?:unknown;cat?:string}){return !!channel.eventInfo||channel.cat==='Shared stream';}
