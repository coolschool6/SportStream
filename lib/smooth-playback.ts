import {safeShakaDiagnostic} from './reliability.ts';
export function stableLiveStart(range:{start:number;end:number},current:number){
 if(!Number.isFinite(range.start)||!Number.isFinite(range.end)||range.end<=range.start)return current;
 const target=Math.max(range.start,range.end-15);
 return Number.isFinite(current)&&current>=range.start?Math.min(current,target):target;
}
export function smoothConfiguration(){return {
 streaming:{bufferingGoal:40,rebufferingGoal:5,bufferBehind:15,lowLatencyMode:false,retryParameters:{maxAttempts:3,baseDelay:750,backoffFactor:2,timeout:20000,connectionTimeout:8000,stallTimeout:5000}},
 abr:{enabled:true,useNetworkInformation:false,defaultBandwidthEstimate:1000000,switchInterval:4,bandwidthUpgradeTarget:0.65,bandwidthDowngradeTarget:0.8,restrictToElementSize:true},
 manifest:{retryParameters:{maxAttempts:3,baseDelay:750,backoffFactor:2}},drm:{retryParameters:{maxAttempts:2}}
};}
export function mayRecoverMedia(error:unknown,wasPlaying:boolean,attempts:number){const d=safeShakaDiagnostic(error);return wasPlaying&&attempts<2&&(d.code===1002||d.code===1003||d.code===1001&&!!d.httpStatus&&d.httpStatus>=500&&d.httpStatus<=599);}
