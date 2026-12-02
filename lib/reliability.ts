/** Public diagnostics are deliberately limited to enums and numbers: no provider URLs or bodies. */
export type FailureKind='provider-rate-limit'|'authorization-required'|'provider-unavailable'|'network-timeout'|'network-failure'|'invalid-provider-response'|'unsupported-provider-format'|'source-validation'|'session-expired'|'website-error';
export class ReliabilityError extends Error{
 category:FailureKind;status:number;upstreamStatus?:number;reason?:string;retryAfterSeconds?:number;
 constructor(category:FailureKind,message:string,status=502,upstreamStatus?:number,reason?:string,retryAfterSeconds?:number){super(message);this.name='ReliabilityError';this.category=category;this.status=status;this.upstreamStatus=upstreamStatus;this.reason=reason;this.retryAfterSeconds=retryAfterSeconds;}
}
export function providerFailure(status:number,retryAfter?:string|null){
 const retry=retryAfter?Number(retryAfter):60;
 if(status===429)return new ReliabilityError('provider-rate-limit','The provider has limited requests. Please wait before retrying.',429,429,undefined,Number.isFinite(retry)&&retry>0?Math.min(3600,Math.ceil(retry)):60);
 if(status===401||status===403)return new ReliabilityError('authorization-required','The provider refused access. Its authorization or region requirements must be checked.',status,status);
 if(status===404||status===410)return new ReliabilityError('provider-unavailable','The provider no longer lists this resource.',status,status);
 return new ReliabilityError('provider-unavailable','The provider is temporarily unavailable.',status>=500?503:502,status);
}
export function failure(error:unknown):ReliabilityError{
 if(error instanceof ReliabilityError)return error;
 const message=error instanceof Error?error.message:'';
 if(/expired/i.test(message))return new ReliabilityError('session-expired','Playback session expired. Select the source again.',410);
 if(/Timeout|Abort/i.test(error instanceof Error?error.name:'')||/timed? out/i.test(message))return new ReliabilityError('network-timeout','The provider request timed out.',504);
 if(/fetch failed|network|ENOTFOUND|ECONN/i.test(message))return new ReliabilityError('network-failure','The provider could not be reached.',502);
 if(/playlist format/i.test(message))return new ReliabilityError('unsupported-provider-format','This provider format needs a supported provider integration.',422);
 if(/catalog|JSON|decrypt|playback URL|valid server/i.test(message))return new ReliabilityError('invalid-provider-response','The provider returned an invalid response.',502);
 if(/Invalid channel|Category not found|source is no longer/i.test(message))return new ReliabilityError('website-error','This listing is no longer available. Refresh the listings.',404);
 if(/No streams|No source|not configured|No supported license/i.test(message))return new ReliabilityError('provider-unavailable','This source is not currently available. Choose another listed source.',503);
 return new ReliabilityError('website-error','This source could not be loaded. Choose another source or retry.',502);
}
export function diagnostic(error:unknown){const e=failure(error);return {category:e.category,origin:['source-validation','website-error'].includes(e.category)?'website':e.category==='session-expired'?'session':'provider-or-network',...(e.upstreamStatus?{upstreamStatus:e.upstreamStatus}:{}),...(e.reason?{reason:e.reason}:{}),...(e.retryAfterSeconds?{retryAfterSeconds:e.retryAfterSeconds}:{})};}
export function failureResponse(error:unknown){const e=failure(error);return Response.json({error:e.message,diagnostic:diagnostic(e)},{status:e.status,headers:{'Cache-Control':'no-store','X-Stream-Failure':e.category,...(e.upstreamStatus?{'X-Upstream-Status':String(e.upstreamStatus)}:{}),...(e.retryAfterSeconds?{'Retry-After':String(e.retryAfterSeconds)}:{})}});}
export type ProgressSample={now:number;time:number;frames:number|null;paused:boolean;seeking:boolean;hidden:boolean;ended:boolean;readyState:number};
export type ProgressState={last:ProgressSample|null;progressAt:number;started:boolean};
export function progressState():ProgressState{return {last:null,progressAt:0,started:false};}
/** Frame callbacks may be throttled in background tabs; never trigger failover while hidden/seeking/paused. */
export function assessProgress(state:ProgressState,s:ProgressSample){
 const previous=state.last;state.last=s;
 if(!previous){state.progressAt=s.now;return 'connecting';}
 if(s.paused||s.seeking||s.hidden||s.ended){state.progressAt=s.now;return s.ended?'ended':s.paused?'paused':'suspended';}
 const timeAdvanced=s.time>previous.time+.02,frameAdvanced=s.frames===null||previous.frames===null||s.frames>previous.frames;
 if(timeAdvanced&&frameAdvanced){state.progressAt=s.now;state.started=true;return 'playing';}
 const age=s.now-state.progressAt;
 if(state.started&&age>=18000)return 'stalled';
 if(state.started&&age>=2000)return 'buffering';
 return state.started?'unchanged':'connecting';
}
export function safeShakaDiagnostic(error:unknown){const e=error as {code?:unknown;category?:unknown;severity?:unknown;data?:unknown[]};const code=Number(e?.code)||0,status=code===1001&&Number.isInteger(e.data?.[1])?Number(e.data![1]):undefined;return {code,category:Number(e?.category)||0,severity:Number(e?.severity)||0,...(status?{httpStatus:status}:{})};}
export function shakaMessage(error:unknown){const d=safeShakaDiagnostic(error);if(d.code===1001){if(d.httpStatus===401||d.httpStatus===403)return 'Provider access refused. Check provider authorization or regional availability (Player error 1001)';if(d.httpStatus===429)return 'Provider request limit reached. Wait before retrying (Player error 1001)';if(d.httpStatus&&d.httpStatus>=500)return 'Provider or playback gateway unavailable (Player error 1001)';if(d.httpStatus===404||d.httpStatus===410)return 'Provider resource unavailable or expired (Player error 1001)';return 'Playback HTTP request failed (Player error 1001)';}if(d.code===1002)return 'Playback network request failed (Player error 1002)';if(d.code===1003)return 'Playback network request timed out (Player error 1003)';if(d.code===6001)return 'This browser cannot use the required DRM configuration (Player error 6001)';return d.code?'Player error '+d.code:'The source could not be played';}
export function validateManifest(body:string){if(!body.trimStart().startsWith('#EXTM3U')&&!/<(?:[A-Za-z0-9_-]+:)?MPD(?:\s|>)/.test(body))throw new ReliabilityError('invalid-provider-response','The provider returned a non-video manifest response.');}
