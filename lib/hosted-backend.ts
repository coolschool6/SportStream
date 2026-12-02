import type {HomeData} from './cricfy';
import {hostedApiUrl} from './api-address.ts';
export {HOSTED_BACKEND,hostedApiUrl} from './api-address.ts';
export function hostedRequestHeaders(incoming:Headers){
 const headers=new Headers();
 for(const name of ['accept','content-type','range','if-range'])if(incoming.has(name))headers.set(name,incoming.get(name)!);
 return headers;
}
export async function hostedHome():Promise<HomeData>{
 const response=await fetch(hostedApiUrl('/api/catalog'),{cache:'no-store',signal:AbortSignal.timeout(2500)});
 if(!response.ok)throw new Error('The application backend is temporarily unavailable');
 const data=await response.json() as HomeData;
 if(!Array.isArray(data.events)||!Array.isArray(data.channels)||!Array.isArray(data.categories)||!Array.isArray(data.eventCategories)||!Array.isArray(data.errors))throw new Error('Invalid application catalog');
 return data;
}
