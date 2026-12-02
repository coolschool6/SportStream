import { open, upstream, rewriteManifest } from '@/lib/cricfy';
import {failureResponse,providerFailure,validateManifest} from '@/lib/reliability';
import { settings } from '@/lib/runtime';
import {relayResponseHeaders} from '@/lib/media-response';
async function handle(r:Request,{params}:{params:Promise<{token:string;path:string[]}>}){try{const {token,path}=await params,s=settings(),session=open(token,s),incoming=new URL(r.url),url=new URL('/'+path.map(p=>encodeURIComponent(p)).join('/')+incoming.search,session.url);const headers=new Headers(session.headers);if(r.headers.has('range'))headers.set('Range',r.headers.get('range')!);const response=await upstream(url.href,{headers,method:r.method==='HEAD'?'HEAD':'GET'});if(!response.ok)return failureResponse(providerFailure(response.status,response.headers.get('retry-after')));const {headers:out,isManifest}=relayResponseHeaders(response.headers,url.href,incoming.origin);if(response.ok&&isManifest&&r.method!=='HEAD'){const body=await response.text();if(body.length>8_000_000)throw new Error('Manifest is too large');validateManifest(body);out.delete('content-length');out.set('content-type',body.trimStart().startsWith('#EXTM3U')?'application/vnd.apple.mpegurl':'application/dash+xml');return new Response(await rewriteManifest(body,response.url||url.href,session,s),{status:response.status,headers:out});}return new Response(response.body,{status:response.status,headers:out});}catch(e){return failureResponse(e);}}
export const GET=handle;export const HEAD=handle;

export const runtime = 'nodejs';
export const maxDuration = 60;
