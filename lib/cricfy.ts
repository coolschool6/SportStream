import { ReliabilityError, providerFailure, diagnostic, failure } from './reliability.ts';
import {catalogPaths,sections,type SectionState} from './catalog-state.ts';
import { verifiedSources } from './playback-policy.ts';
import { createDecipheriv, createCipheriv, randomBytes, createHash } from 'node:crypto';

export type Settings = { FIREBASE_API_KEY: string; CATALOG_KEY: string; CATALOG_IV: string; CATALOG_KEY_2?:string; CATALOG_IV_2?:string; STREAM_SIGNING_KEY: string; LEGACY_BASIC?:string };
export type EventInfo = { teamA?: string; teamB?: string; teamAFlag?: string; teamBFlag?: string; eventName?: string; eventCat?: string; eventType?: string; eventLogo?: string; startTime: string; endTime: string; isHot?: number };
export type Channel = { id: string | number; title: string; image: string; slug: string; cat: string; geo?: string; formats?: {title:string}[]; eventInfo?: EventInfo };
export type Category = { id: string | number; title: string; image: string; catLink?: string; catLinkHeaders?: string; geo?:string };
export type Stream = { link:string; api?:string; type?:number|string; title?:string; headers?:Record<string,string>; drmType?:string; drmLicense?:string };
export type ChannelItem = { streamUrls:Stream[]; related?:Channel[]; geo?:string; header?:string; body?:string };
export type HomeData = { events:Channel[]; channels:Channel[]; categories:Category[]; eventCategories:Category[]; fetchedAt:number; errors:string[]; sections?:Partial<Record<'events'|'channels'|'categories'|'eventCategories',SectionState>> };
export type MediaSession = { url:string; headers:Record<string,string>; expires:number; drm?:string; drmType?:string; refresh?:string };
const UA='Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Mobile Safari/537.36';
const memory = new Map<string,{value:unknown;expires:number;lastError?:unknown}>();
const pending = new Map<string,Promise<unknown>>();
async function cached<T>(key:string,ttl:number,fn:()=>Promise<T>):Promise<T>{
 const hit=memory.get(key);if(hit&&hit.expires>Date.now())return hit.value as T;
 if(pending.has(key))return pending.get(key) as Promise<T>;
 const task=fn().then(value=>{if(memory.size>150)memory.delete(memory.keys().next().value!);memory.set(key,{value,expires:Date.now()+ttl});return value;}).catch(error=>{if(hit&&hit.expires>Date.now()-600000){hit.lastError=error;return hit.value as T;}throw error;}).finally(()=>pending.delete(key));pending.set(key,task);return task;
}
export function publicUrl(value:string){
 let u:URL;try{u=new URL(value);}catch{throw new ReliabilityError('source-validation','Unsupported source address',422,undefined,'invalid-url');}
 const h=u.hostname.toLowerCase();let reason='';
 if(!['https:','http:'].includes(u.protocol))reason='unsupported-scheme';
 else if(u.username||u.password)reason='embedded-credentials';
 else if(u.port&&!['80','443'].includes(u.port))reason='nonstandard-port';
 else if(/^\d+\.\d+\.\d+\.\d+$/.test(h)||h.includes(':'))reason='ip-address';
 else if(!h.includes('.')||/(^|\.)(localhost|local|internal|test|invalid|localhost\.localdomain)$/.test(h)||h.endsWith('.'))reason='invalid-hostname';
 if(reason)throw new ReliabilityError('source-validation','Unsupported source address',422,undefined,reason);return u;
}
const cooldowns=new Map<string,{until:number;error:ReliabilityError}>();
export async function upstream(url:string,init:RequestInit={},redirects=0):Promise<Response>{
 const u=publicUrl(url),cooldown=cooldowns.get(u.origin);if(cooldown&&cooldown.until>Date.now())throw cooldown.error;
 const res=await fetch(url,{...init,cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(18000)});
 if(res.status===429){const error=providerFailure(429,res.headers.get('retry-after'));if(cooldowns.size>100)cooldowns.delete(cooldowns.keys().next().value!);cooldowns.set(u.origin,{until:Date.now()+(error.retryAfterSeconds||60)*1000,error});throw error;}
 if([301,302,303,307,308].includes(res.status)){
  if(redirects>=4)throw new ReliabilityError('invalid-provider-response','The provider returned too many redirects.');const location=res.headers.get('location');if(!location)throw new ReliabilityError('invalid-provider-response','The provider returned an invalid redirect.');const to=publicUrl(new URL(location,url).href),headers=new Headers(init.headers);
  if(to.origin!==u.origin){headers.delete('authorization');headers.delete('cookie');}
  return upstream(to.href,{...init,headers,...(res.status===303?{method:'GET',body:undefined}:{})},redirects+1);
 }return res;
}
export function decodeCatalog(text:string,s:Settings):unknown{
 try{const j=JSON.parse(text);if(j&&typeof j==='object')return j;}catch{}
 const raw=Buffer.from(text.trim(),'base64');if(raw.length<16||raw.length>6_000_000)throw new Error('Invalid catalog response');
 // The first native fallback pair is the branch verified against current catalogs.
 for(const [key,iv] of [[s.CATALOG_KEY,s.CATALOG_IV],[s.CATALOG_KEY_2,s.CATALOG_IV_2]]){if(!key||!iv)continue;try{const d=createDecipheriv('aes-128-cbc',Buffer.from(key),Buffer.from(iv));return JSON.parse(Buffer.concat([d.update(raw),d.final()]).toString('utf8'));}catch{}}
 // Salt-derived branch reconstructed from the same shipped native library.
 const salt=raw.subarray(0,16),masked=raw.subarray(16),cipher=Buffer.alloc(masked.length);
 for(let offset=0,counter=0;offset<masked.length;offset+=32,counter++){const c=Buffer.alloc(4);c.writeUInt32BE(counter);const mask=createHash('sha256').update(salt).update(c).digest();for(let i=0;i<32&&offset+i<masked.length;i++)cipher[offset+i]=masked[offset+i]^mask[i];}
 const ki=createHash('sha256').update(salt).digest(),d=createDecipheriv('aes-128-cbc',ki.subarray(0,16),ki.subarray(16));return JSON.parse(Buffer.concat([d.update(cipher),d.final()]).toString('utf8'));
}
export async function baseUrl(s:Settings):Promise<string>{return cached('base',300000,async()=>{
 const r=await fetch('https://firebaseremoteconfig.googleapis.com/v1/projects/185914741153/namespaces/firebase:fetch',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':s.FIREBASE_API_KEY,'X-Android-Package':'com.cricfytv.sports'},body:JSON.stringify({appInstanceId:randomBytes(16).toString('hex'),appInstanceIdToken:'',appId:'1:185914741153:android:49da167219b6ef69907be0',countryCode:'TT',languageCode:'en-US',platformVersion:'30',timeZone:'America/Port_of_Spain',appVersion:'7.5',appBuild:'55',packageName:'com.cricfytv.sports',sdkVersion:'22.1.0',analyticsUserProperties:{}}),signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw new Error('Live configuration is temporarily unavailable');const j=await r.json() as {entries?:Record<string,string>};const base=j.entries?.cric_api2||j.entries?.cric_api1;if(!base)throw new Error('No source configured');return publicUrl(base).href.replace(/\/?$/,'/');
});}
export async function catalog<T>(path:string,s:Settings,ttl=60000):Promise<T>{const base=await baseUrl(s);return cached(base+path,ttl,async()=>{const r=await upstream(new URL(path,base).href,{headers:{'User-Agent':UA}});if(!r.ok)throw providerFailure(r.status,r.headers.get('retry-after'));const text=await r.text();if(text.length>6_000_000)throw new Error('Catalog is too large');return decodeCatalog(text,s) as T;});}
export function publicCategory(c:Category):Category{return {id:c.id,title:c.title,image:c.image,...(c.geo?{geo:c.geo}:{})};}
export async function home(s:Settings):Promise<HomeData>{
 const paths=catalogPaths;const base=await baseUrl(s);const r=await Promise.allSettled(paths.map(async p=>{const rows=await catalog<unknown[]>(p,s);if(!Array.isArray(rows))throw new Error('Invalid provider listings');return rows;}));const errors=r.flatMap((v,i)=>v.status==='rejected'?[`${paths[i]}: ${failure(v.reason).message}`]:[]);const a=(i:number)=>r[i].status==='fulfilled'?(r[i] as PromiseFulfilledResult<unknown[]>).value:[];
 return {events:a(0) as Channel[],channels:a(1) as Channel[],categories:(a(2) as Category[]).map(publicCategory),eventCategories:(a(3) as Category[]).map(publicCategory),fetchedAt:Date.now(),errors,sections:Object.fromEntries(sections.map((key,i)=>{const entry=memory.get(base+paths[i]);return [key,{available:r[i].status==='fulfilled',stale:!!entry?.lastError,updatedAt:entry?entry.expires-60000:Date.now()}];}))};
}
export function slugSafe(slug:string){if(!slug||slug.length>160||/[\\/\x00-\x1f?#]/.test(slug)||slug.includes('..'))throw new Error('Invalid channel');return slug.toLowerCase();}
export async function channel(slug:string,s:Settings):Promise<ChannelItem>{
 const playlist=slug.match(/^pl-(\d+)-([a-f0-9]{16})$/);if(playlist){const list=await playlistChannels(playlist[1],s);const entry=list.find(x=>x.channel.slug===slug);if(!entry)throw new Error('Playlist entry has changed. Reload the category.');return {streamUrls:[entry.stream]};}
 return catalog<ChannelItem>('channels/'+encodeURIComponent(slugSafe(slug))+'.txt',s,20000);
}
function parseHeaders(value?:string):Record<string,string>{if(!value)return {};for(const v of [value,Buffer.from(value,'base64').toString()]){try{const j=JSON.parse(v);if(j&&typeof j==='object'&&!Array.isArray(j))return Object.fromEntries(Object.entries(j).filter(([,v])=>typeof v==='string')) as Record<string,string>;}catch{}}return {};}
export async function playlistChannels(categoryId:string,s:Settings):Promise<{channel:Channel;stream:Stream}[]>{return cached('playlist:'+categoryId,60000,async()=>{
 const categories=await catalog<Category[]>('cats.txt',s),cat=categories.find(c=>String(c.id)===categoryId);if(!cat)throw new Error('Category not found');if(!cat.catLink||cat.catLink.trim().toUpperCase()==='N'){const list=await catalog<Channel[]>('categories/'+encodeURIComponent(slugSafe(cat.title.toLowerCase().replaceAll(' ','-')))+'.txt',s);if(!Array.isArray(list))throw new ReliabilityError('invalid-provider-response','The provider returned invalid category listings.');return list.map(channel=>({channel,stream:{link:''}}));}
 const headers=parseHeaders(cat.catLinkHeaders),response=await upstream(cat.catLink,{headers:{'User-Agent':UA,...headers}});if(!response.ok)throw providerFailure(response.status,response.headers.get('retry-after'));let text=await response.text();if(text.length>5_000_000)throw new Error('Playlist is too large');
 if(!text.trimStart().startsWith('#EXTM3U')){try{const j=decodeCatalog(text,s);if(typeof j==='string')text=j;else if(Array.isArray(j))return j.map(channel=>({channel,stream:{link:''}}));}catch{try{const decoded=Buffer.from(text.trim(),'base64').toString();if(decoded.trimStart().startsWith('#EXTM3U'))text=decoded;}catch{}}}
 if(!text.includes('#EXTINF'))throw new Error('This playlist format is not available in the browser version');
 const rows:{channel:Channel;stream:Stream}[]=[];let title='',image='',meta:Record<string,string>={},drm='',drmType='';
 for(const line of text.split(/\r?\n/).map(l=>l.trim())){
  if(line.startsWith('#EXTINF:')){title=line.slice(line.lastIndexOf(',')+1).trim();image=line.match(/tvg-logo="([^"]*)"/i)?.[1]||'';meta={...headers};drm='';drmType='';}
  else if(line.startsWith('#EXTVLCOPT:')){const [,key,val]=line.match(/^#EXTVLCOPT:([^=]+)=(.*)$/)||[];if(key==='http-user-agent')meta['User-Agent']=val;if(key==='http-referrer'||key==='http-referer')meta.Referer=val;}
  else if(line.startsWith('#EXTHTTP:')){try{meta={...meta,...JSON.parse(line.slice(9))};}catch{}}
  else if(line.startsWith('#KODIPROP:inputstream.adaptive.license_key='))drm=line.split('=').slice(1).join('=');
  else if(line.startsWith('#KODIPROP:inputstream.adaptive.license_type='))drmType=line.split('=').slice(1).join('=');
  else if(/^https?:\/\//.test(line)&&title){const id=createHash('sha256').update(line.split('|')[0]).digest('hex').slice(0,16);rows.push({channel:{id,slug:`pl-${categoryId}-${id}`,title,image,cat:cat.title,formats:[{title:'Watch'}]},stream:{link:line,title,type:/\.mpd([?|]|$)/i.test(line)?7:0,headers:meta,drmLicense:drm,drmType}});title='';}
 }return rows;
});}
export async function categoryChannels(slug:string,s:Settings){if(/^id-\d+$/.test(slug))return (await playlistChannels(slug.slice(3),s)).map(x=>x.channel);const rows=await catalog<Channel[]>('categories/'+encodeURIComponent(slugSafe(slug))+'.txt',s);if(!Array.isArray(rows))throw new ReliabilityError('invalid-provider-response','The provider returned invalid channel listings.');return rows;}
export async function categoryResult(slug:string,s:Settings){const channels=await categoryChannels(slug,s);const entry=/^id-\d+$/.test(slug)?memory.get('playlist:'+slug.slice(3)):undefined;const stale=!!entry?.lastError;return {channels,availability:stale?'stale':'fresh',checkedAt:Date.now(),...(stale?{diagnostic:diagnostic(entry!.lastError)}:{})};}
export function seal(value:MediaSession,s:Settings){const iv=randomBytes(12),key=Buffer.from(s.STREAM_SIGNING_KEY,'hex');if(key.length!==32)throw new Error('Playback signing is not configured');const c=createCipheriv('aes-256-gcm',key,iv);const body=Buffer.concat([c.update(JSON.stringify(value),'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),body]).toString('base64url');}
export function open(token:string,s:Settings):MediaSession{if(token.length>14000)throw new Error('Invalid playback session');const b=Buffer.from(token,'base64url'),d=createDecipheriv('aes-256-gcm',Buffer.from(s.STREAM_SIGNING_KEY,'hex'),b.subarray(0,12));d.setAuthTag(b.subarray(12,28));const value=JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString()) as MediaSession;if(value.expires<Date.now())throw new Error('Playback session expired. Choose the stream again.');publicUrl(value.url);return value;}
export function mediaUrl(session:MediaSession,s:Settings){const u=publicUrl(session.url),token=seal(session,s);return `/api/media/${token}${u.pathname}${u.search}`;}
function splitLink(stream:Stream){const [url,suffix]=stream.link.split('|',2);const headers={...stream.headers};if(suffix)for(const [k,v] of new URLSearchParams(suffix))if(!/^(host|authorization|content-length|connection)$/i.test(k))headers[k]=v;return {...stream,link:url,headers};}
function headersFor(stream:Stream):Record<string,string>{return {'User-Agent':UA,...stream.headers};}
async function textRequest(url:string,headers:Record<string,string>,method='GET',body?:string){const r=await upstream(url,{method,headers,body});if(!r.ok)throw providerFailure(r.status,r.headers.get('retry-after'));return r.text();}
export async function resolve(input:Stream,s?:Settings):Promise<Stream & {embed?:boolean}>{
 let st=splitLink(input);const type=Number(st.type||0),api=st.api||'',headers=headersFor(st);
 if([1,2,3].includes(type)){
  const form=new URLSearchParams();if(type===1){const data=String(Math.floor(Math.random()*900)),hash=createHash('md5').update('屁眼混蛋媽媽吻我的雞巴'+data).digest('hex');form.set('data',Buffer.from(JSON.stringify({data,hash,method_name:'token_data'})).toString('base64'));}if(type===2){form.set('referer','rapidstreamz');headers.referer='rapidstreamz';headers['User-Agent']='Dalvik/2.1.0 (Linux; U; Android 13; Web Build/1)';}if(type===3){if(!s?.LEGACY_BASIC)throw new Error('Legacy provider is not configured. Choose another source.');headers.authorization=s.LEGACY_BASIC;}
  const answer=await textRequest(api,{...headers,'Content-Type':'application/x-www-form-urlencoded'},'POST',form.toString());const reverse=[...answer].reverse();const remove=type===1?[10,22,34,46,58]:[33,42,51,58];const token=type===2?answer:reverse.filter((_,i)=>!remove.includes(i)).reverse().join('');st={...st,link:st.link+token};
 }else if(type===6){const url=api.replace('%s',st.link.split('/').pop()||'');const data=JSON.parse(await textRequest(url,headers));if(!data.playback_url)throw new Error('Provider returned no playback URL');st={...st,link:data.playback_url};
 }else if(type===9){const data=JSON.parse(await textRequest('https://dokoplay.xyz/server_lookup.php?channel_id=premium'+encodeURIComponent(st.link),{...headers,Referer:'https://dokoplay.xyz'}));const k=String(data.server_key||'');if(!/^[a-z0-9-]+$/i.test(k))throw new Error('Provider did not return a valid server');st={...st,link:`https://${k}new.newkso.ru/${k}/premium${st.link}/mono.m3u8?`,headers:{...st.headers,Referer:'https://newembedplay.xyz',Origin:'https://newembedplay.xyz','User-Agent':'Mozilla/5.0 (Linux; Android 13; 22101316I) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.6261.105 Mobile Safari/537.36'}};
 }else if([4,5,8].includes(type)){
  const result=await findManifest(st.link,headers,0,new Set());if(result)st={...st,link:result,headers:{...st.headers,Referer:st.link,Origin:new URL(st.link).origin}};else return {...st,embed:true};
 }
 return splitLink(st);
}
async function findManifest(url:string,headers:Record<string,string>,depth:number,seen:Set<string>):Promise<string|null>{
 if(seen.has(url)||depth>2)return null;seen.add(url);if(/\.(m3u8|mpd|mp4)([?&#]|$)/i.test(url))return url;
 const html=(await textRequest(url,headers)).slice(0,1500000).replace(/\\\//g,'/').replace(/\\u0026/g,'&').replace(/&amp;/g,'&');
 const match=html.match(/(?:hlsManifestUrl|playback_url|file|source|src|hls|dash)["']?\s*[:=]\s*["'](https?:\/\/[^"'<>\s]+\.(?:m3u8|mpd|mp4)[^"'<>\s]*)/i)||html.match(/["'`](https?:\/\/[^"'`<>\s]+\.(?:m3u8|mpd)(?:\?[^"'`<>\s]*)?)/i);if(match)return match[1];
 for(const m of html.matchAll(/["']([A-Za-z0-9+/]{40,}={0,2})["']/g)){try{const decoded=Buffer.from(m[1],'base64').toString();const u=decoded.match(/https?:\/\/[^\s"'<>]+\.(?:m3u8|mpd)(?:\?[^\s"'<>]*)?/i);if(u)return u[0];}catch{}}
 for(const m of [...html.matchAll(/<iframe[^>]+src\s*=\s*["']([^"']+)/gi)].slice(0,4)){try{const answer=await findManifest(new URL(m[1],url).href,{...headers,Referer:url},depth+1,seen);if(answer)return answer;}catch{}}
 return null;
}
export async function playback(slug:string,index:number,s:Settings){const item=await channel(slug,s);if(!item.streamUrls?.length)throw new Error('No streams are listed for this event yet');const original=item.streamUrls[index];if(!original)throw new Error('This source is no longer listed. Refresh the event.');const st=await resolve(original,s);if(st.embed)return {embed:st.link,title:st.title||`Source ${index+1}`,sourceCount:item.streamUrls.length};
 publicUrl(st.link);const session:MediaSession={url:st.link,headers:headersFor(st),expires:Date.now()+3*60*60*1000,drm:st.drmLicense||st.api,drmType:st.drmType};const token=seal(session,s),drm=drmInfo(session);return {url:mediaUrl(session,s),title:st.title||`Source ${index+1}`,format:Number(st.type)===7||/\.mpd([?#]|$)/i.test(st.link)?'application/dash+xml':/\.m3u8([?#]|$)/i.test(st.link)?'application/x-mpegurl':/\.mp4([?#]|$)/i.test(st.link)?'video/mp4':undefined,license:drm?`/api/license/${token}`:undefined,keySystem:drm?.system,sourceCount:item.streamUrls.length};}
export function drmInfo(session:MediaSession):{system:string;url?:string;keys?:{kid:string;k:string;kty:string}[]}|null{
 let value=session.drm||'',kind=session.drmType?.toLowerCase()||'clearkey';if(value.includes('*')){const [a,...b]=value.split('*');kind=a.toLowerCase();value=b.join('*');}
 if(/^https?:\/\//i.test(value))return {system:kind.includes('widevine')?'com.widevine.alpha':kind.includes('playready')?'com.microsoft.playready':'org.w3.clearkey',url:value};
 try{if(value.trim().startsWith('{')){const j=JSON.parse(value);if(j.keys)return {system:'org.w3.clearkey',keys:j.keys};}}catch{}
 const pairs=[...value.matchAll(/\b([0-9a-f]{30,32}):([0-9a-f]{30,32})\b/gi)];if(!pairs.length)return null;return {system:'org.w3.clearkey',keys:pairs.map(m=>({kid:Buffer.from(m[1].padStart(32,'0'),'hex').toString('base64url'),k:Buffer.from(m[2].padStart(32,'0'),'hex').toString('base64url'),kty:'oct'}))};
}
export async function rewriteManifest(text:string,url:string,session:MediaSession,s:Settings){
 const xml=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('\"','&quot;');
 const link=(value:string)=>mediaUrl({...session,url:new URL(value.replace(/&amp;/g,'&'),url).href},s);
 if(text.trimStart().startsWith('#EXTM3U'))return text.split(/\r?\n/).map(line=>line.startsWith('#')?line.replace(/URI="([^"]+)"/g,(_,u)=>`URI="${link(u)}"`):line.trim()?link(line.trim()):line).join('\n');
 return text.replace(/<BaseURL([^>]*)>([^<]+)<\/BaseURL>/gi,(_,attrs,u)=>`<BaseURL${attrs}>${/^https?:|^\/\//i.test(u)?xml(link(u)):u}</BaseURL>`).replace(/\b(media|initialization|sourceURL|href)="(https?:\/\/[^"<>]+)"/g,(_,name,u)=>`${name}="${xml(link(u))}"`);
}

export function sourceOptions(item:ChannelItem){return verifiedSources(item.streamUrls||[]);}
