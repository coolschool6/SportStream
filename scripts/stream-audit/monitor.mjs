// Browser-side observability only. Never inspect media URLs, request bodies or DRM key material.
export function installMonitor(){
 const audit=window.__sportAudit={videos:[],errors:[],events:[],startedAt:performance.now()};
 const attached=new WeakSet();
 const originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){const result=originalSet.call(this,key,value);if(key==='sportstream-offline-v1')audit.hydrated=true;return result;};
 function watch(v){if(attached.has(v))return;attached.add(v);const row={id:audit.videos.length,frames:0,presentedFrames:0,mediaTime:null,waiting:0,stalled:0,playing:0,ended:0,events:[]};audit.videos.push(row);v.__sportAuditRow=row;
  for(const name of ['waiting','stalled','playing','pause','error','ended','emptied'])v.addEventListener(name,()=>{if(name in row)row[name]++;row.events.push({type:name,at:performance.now(),time:v.currentTime,readyState:v.readyState,error:v.error?.code||null});if(row.events.length>300)row.events.shift();});
  if(v.requestVideoFrameCallback){const frame=(_now,m)=>{row.frames++;row.presentedFrames=m.presentedFrames;row.mediaTime=m.mediaTime;v.requestVideoFrameCallback(frame);};v.requestVideoFrameCallback(frame);}
 }
 new MutationObserver(()=>document.querySelectorAll('video').forEach(watch)).observe(document,{subtree:true,childList:true});
 document.querySelectorAll('video').forEach(watch);
 window.addEventListener('error',event=>{if(audit.errors.length<30)audit.errors.push(String(event.message||'Script error').replace(/https?:\/\/\S+/g,'[URL omitted]').slice(0,250));});
}
export function snapshot(){
 const v=document.querySelector('.player-dialog video'),row=v?.__sportAuditRow,q=v?.getVideoPlaybackQuality?.();
 const active=document.querySelector('.source.active'),sources=[...document.querySelectorAll('.source')];
 const dialog=document.querySelector('.player-dialog');
 return {playerState:dialog?.dataset.playbackState||null,playerDiagnostic:{code:Number(dialog?.dataset.playerCode)||null,httpStatus:Number(dialog?.dataset.playerHttpStatus)||null,category:dialog?.dataset.playerFailureCategory||null},at:Date.now(),clock:performance.now(),video:!!v,paused:v?.paused??null,currentTime:v?.currentTime??null,readyState:v?.readyState??null,width:v?.videoWidth||0,height:v?.videoHeight||0,error:v?.error?.code||null,ended:v?.ended??null,frames:row?.frames||0,presentedFrames:row?.presentedFrames||0,totalFrames:q?.totalVideoFrames??null,droppedFrames:q?.droppedVideoFrames??null,waiting:row?.waiting||0,stalled:row?.stalled||0,playingEvents:row?.playing||0,events:row?.events||[],message:document.querySelector('.player-message')?.textContent?.trim()||'',activeSource:active?sources.indexOf(active):null,sourceLabels:sources.map(s=>s.childNodes[1]?.textContent?.replace(/Played this session|Failed this session|Connecting/g,'').trim()||''),sourceStates:sources.map(s=>s.querySelector('.source-status')?.textContent||''),embed:!!document.querySelector('.video-wrap iframe'),playerOpen:!!document.querySelector('.player-dialog[open]'),swControlled:!!navigator.serviceWorker?.controller,scriptErrors:window.__sportAudit?.errors||[]};
}
