import type {HomeData} from './cricfy';
/** Fixed, first-party backend; neither a query parameter nor a header can select another origin. */
export const HOSTED_BACKEND='https://sportstream.israel0909.chatgpt.site';
export function hostedApiUrl(path:string){
 if(!path.startsWith('/api/'))throw new Error('Only application API paths can be forwarded');
 const url=new URL(path,HOSTED_BACKEND);
 if(url.origin!==HOSTED_BACKEND||!url.pathname.startsWith('/api/'))throw new Error('Invalid application API path');
 return url;
}
export function hostedRequestHeaders(incoming:Headers){
 const headers=new Headers();
 for(const name of ['accept','content-type','range','if-range'])if(incoming.has(name))headers.set(name,incoming.get(name)!);
 return headers;
}
export async function hostedHome():Promise<HomeData>{
 const response=await fetch(hostedApiUrl('/api/catalog'),{cache:'no-store',signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new Error('The application backend is temporarily unavailable');
 const data=await response.json() as HomeData;
 if(!Array.isArray(data.events)||!Array.isArray(data.channels)||!Array.isArray(data.categories)||!Array.isArray(data.eventCategories)||!Array.isArray(data.errors))throw new Error('Invalid application catalog');
 return data;
}
