/** Retry only interrupted browser-to-site setup requests, never HTTP refusals. */
export function isConnectionFailure(error:unknown){return error instanceof TypeError&&/failed to fetch|fetch failed|load failed|networkerror|network request failed|network connection lost/i.test(error.message);}
export function connectionError(offline=false){return Object.assign(new Error(offline?'You appear to be offline. Reconnect, then retry this source.':'The connection to SportStream+ was interrupted. Retry this source or choose another listed source.'),{diagnostic:{category:'network-failure'}});}
function wait(ms:number,signal?:AbortSignal|null){return new Promise<void>((resolve,reject)=>{const aborted=()=>{clearTimeout(timer);signal?.removeEventListener('abort',aborted);reject(signal?.reason||new DOMException('Canceled','AbortError'));};const timer=setTimeout(()=>{signal?.removeEventListener('abort',aborted);resolve();},ms);if(signal?.aborted)aborted();else signal?.addEventListener('abort',aborted,{once:true});});}
export async function playbackJson<T>(url:string,init:RequestInit,options:{fetcher?:typeof fetch;delayMilliseconds?:number;online?:()=>boolean;onRetry?:()=>void}={}){
 const request=options.fetcher||fetch,online=options.online||(()=>typeof navigator==='undefined'||navigator.onLine!==false);
 for(let attempt=0;attempt<2;attempt++){
  let response:Response|undefined;
  try{response=await request(url,init);const data=await response.json() as T;return {response,data};}
  catch(error){
   if(init.signal?.aborted)throw init.signal.reason||error;
   // A received HTTP response establishes refusal/failure. Do not retry it,
   // including when an error response body itself was truncated.
   if(response&&!response.ok)throw Object.assign(new Error('The playback request was refused. Choose another source or retry later.'),{diagnostic:{upstreamStatus:response.status,category:[401,403].includes(response.status)?'authorization-required':response.status===429?'provider-rate-limit':'provider-unavailable'}});
   if(!isConnectionFailure(error))throw error;
   if(attempt===1||!online())throw connectionError(!online());
   options.onRetry?.();await wait(options.delayMilliseconds??1000,init.signal);
  }
 }
 throw connectionError();
}
