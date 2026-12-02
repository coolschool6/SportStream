'use client';
import {useEffect,useRef,useState} from 'react';
import type {Channel} from '@/lib/cricfy';
import {label} from '@/lib/display';
import {assessProgress,progressState,safeShakaDiagnostic} from '@/lib/reliability';
import type {SourceOption} from '@/lib/playback-policy';
import {nextBackup,errorText,initialSource,requiresSourceChoice} from '@/lib/playback-policy';
import {Icon} from './icons';
import {smoothConfiguration,mayRecoverMedia,stableLiveStart} from '@/lib/smooth-playback';
import {playbackJson} from '@/lib/client-playback';
import {apiAddress} from '@/lib/api-address';

type Track={id:number;height:number;bandwidth:number;active:boolean;language?:string;label?:string};
type AudioTrack={id?:number;language:string;label?:string|null;active:boolean};
type Engine={retryStreaming?:(delay:number)=>boolean;attach:(el:HTMLVideoElement)=>Promise<void>;load:(url:string,start?:number,mime?:string)=>Promise<void>;configure:(config:unknown)=>void;destroy:()=>Promise<void>;addEventListener:(type:string,cb:(event:Event)=>void)=>void;getVariantTracks:()=>Track[];selectVariantTrack:(track:Track,clear?:boolean)=>void;isLive:()=>boolean;seekRange:()=>{start:number;end:number};getAudioTracks:()=>AudioTrack[];selectAudioTrack:(track:AudioTrack)=>void;getTextTracks:()=>Track[];selectTextTrack:(track:Track|null)=>void};
type Shaka={polyfill:{installAll:()=>void};Player:{new():Engine;isBrowserSupported:()=>boolean}};
type Source=SourceOption;
type Playback={error?:string;diagnostic?:{category:string;upstreamStatus?:number};embed?:string;url:string;license?:string;keySystem:string;format?:string};
declare global{interface Window{shaka?:Shaka}}
let playerScript:Promise<Shaka>|undefined;
function loadEngine():Promise<Shaka>{
 if(window.shaka)return Promise.resolve(window.shaka);
 return playerScript||=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/vendor/shaka-player.js';
  script.onload=()=>window.shaka?resolve(window.shaka):reject(new Error('Player did not initialize'));
  script.onerror=()=>{playerScript=undefined;reject(new Error('Unable to load the player'));};
  document.head.appendChild(script);
 });
}
function hex(value:string){const b64=value.replaceAll('-','+').replaceAll('_','/');return Array.from(atob(b64.padEnd(Math.ceil(b64.length/4)*4,'=')),c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');}

export default function Player({channel,onClose}:{channel:Channel|null;onClose:()=>void}){
 const teardown=useRef<Promise<void>>(Promise.resolve()),terminal=useRef(false),failureHandler=useRef<(reason:unknown)=>void>(()=>{});
 const [phase,setPhase]=useState('ready'),[lastDiagnostic,setLastDiagnostic]=useState<{code?:number;httpStatus?:number;category?:string}>({});
 const dialog=useRef<HTMLDialogElement>(null),video=useRef<HTMLVideoElement>(null),engine=useRef<Engine|null>(null),requestId=useRef(0),attempted=useRef(new Set<number>()),autoRef=useRef(true),sourceRef=useRef<Source[]>([]);
 const [sources,setSources]=useState<Source[]>([]),[selection,setSelection]=useState({index:-1,nonce:0,slug:''}),[loading,setLoading]=useState(false),[message,setMessage]=useState(''),[embed,setEmbed]=useState(''),[playing,setPlaying]=useState(false),[quality,setQuality]=useState('auto'),[qualities,setQualities]=useState<Track[]>([]),[shared,setShared]=useState(false),[auto,setAuto]=useState(true),[banner,setBanner]=useState(''),[health,setHealth]=useState<Record<number,string>>({}),[audio,setAudio]=useState<AudioTrack[]>([]),[texts,setTexts]=useState<Track[]>([]),[isLive,setIsLive]=useState(false),[behind,setBehind]=useState(false);

 useEffect(()=>{
  if(!channel){dialog.current?.close();return;}
  dialog.current?.showModal();attempted.current.clear();sourceRef.current=[];setSources([]);setSelection({index:-1,nonce:0,slug:channel.slug});setPhase('connecting');setLastDiagnostic({});void loadEngine().catch(()=>{});setHealth({});setShared(false);setBanner('');setMessage('Loading available sources…');setEmbed('');setPlaying(false);
  let timedOut=false;const control=new AbortController(),timeout=setTimeout(()=>{timedOut=true;control.abort();},20000);
  fetch(apiAddress('/api/channel/'+encodeURIComponent(channel.slug)),{credentials:'omit',signal:control.signal}).then(async response=>{
   const data=await response.json() as {error?:string;streams:Source[]};if(!response.ok)throw new Error(data.error);
   if(control.signal.aborted)return;sourceRef.current=data.streams;setSources(data.streams);
   if(data.streams.length){const first=initialSource(data.streams,requiresSourceChoice(channel));if(first!==null)setSelection({index:first,nonce:0,slug:channel.slug});else {setPhase('ready');setMessage('Choose a source. The provider lists these channels for this event, but the match on air is unconfirmed.');}}else {setPhase('unavailable');setMessage('No sources are listed yet. Check again closer to the start.');}
  }).catch(error=>{if(control.signal.aborted&&!timedOut)return;setPhase('unavailable');setMessage(control.signal.aborted?'Source lookup timed out. Close the player and try again.':errorText(error));}).finally(()=>clearTimeout(timeout));
  return()=>{clearTimeout(timeout);control.abort();requestId.current++;};
 },[channel]);

 useEffect(()=>{
  if(!channel||selection.index<0||selection.slug!==channel.slug)return;
  const index=selection.index,id=++requestId.current,control=new AbortController();let instance:Engine|null=null,failed=false,recoveries=0,lastRecoveryAt=-Infinity,frames=0,frameHandle=0;const tracker=progressState(),v=video.current;
  const frame=()=>{frames++;if(current()&&v?.requestVideoFrameCallback)frameHandle=v.requestVideoFrameCallback(frame);};
  const current=()=>id===requestId.current&&!control.signal.aborted&&!failed;
  terminal.current=false;attempted.current.add(index);setPhase('connecting');setLastDiagnostic({});setLoading(true);setPlaying(false);setEmbed('');setMessage('Connecting to the selected source…');setQualities([]);setAudio([]);setTexts([]);setQuality('auto');setIsLive(false);setHealth(old=>({...old,[index]:'checking'}));
  const fail=(reason:unknown)=>{
   if(!current()||failed)return;failed=true;clearTimeout(deadline);terminal.current=true;control.abort();if(v){v.pause();v.removeAttribute('src');v.load();}if(instance){const stopped=instance;instance=null;teardown.current=stopped.destroy().catch(()=>{});if(engine.current===stopped)engine.current=null;}setLoading(false);setPlaying(false);setPhase('error');const detail=safeShakaDiagnostic(reason),diagnostic=(reason as {diagnostic?:{category?:string;upstreamStatus?:number}})?.diagnostic;setLastDiagnostic({code:detail.code,httpStatus:detail.httpStatus||diagnostic?.upstreamStatus,category:diagnostic?.category});setHealth(old=>({...old,[index]:'failed'}));
   const restricted=[401,403,429].includes(detail.httpStatus||diagnostic?.upstreamStatus||0)||['authorization-required','provider-rate-limit'].includes(diagnostic?.category||'');
   const next=autoRef.current&&!restricted?nextBackup(sourceRef.current,index,attempted.current):null;
   if(next!==null){const title=sourceRef.current.find(s=>s.index===next)?.title||'backup';setBanner(`Source ${index+1} failed. Switching to ${title}.`);setSelection(old=>({...old,index:next,nonce:old.nonce+1}));}
   else {if(restricted)setPhase('unavailable');setMessage(`${errorText(reason).replace(/[.\s]+$/,'')}. ${autoRef.current&&attempted.current.size>=3?'Automatic attempts stopped after three sources. ':''}Choose another source or retry.`);}
  };
  const recover=(reason:unknown)=>{
   if(!current()||!instance)return false;
   if(!mayRecoverMedia(reason,tracker.started,0))return false;
   if(performance.now()-lastRecoveryAt<1500)return true;
   if(!mayRecoverMedia(reason,tracker.started,recoveries))return false;
   if(!instance.retryStreaming?.(1))return false;
   recoveries++;lastRecoveryAt=performance.now();tracker.progressAt=performance.now();setPlaying(false);setPhase('buffering');setMessage('Connection interrupted. Recovering the same feed…');return true;
  };
  failureHandler.current=fail;
  const deadline=setTimeout(()=>fail(new Error('The source took too long to start')),25000);
  if(v?.requestVideoFrameCallback)frameHandle=v.requestVideoFrameCallback(frame);
  const watchdog=setInterval(()=>{
   if(!current()||!v||failed)return;
   const verdict=assessProgress(tracker,{now:performance.now(),time:v.currentTime,frames:typeof v.requestVideoFrameCallback==='function'?frames:v.getVideoPlaybackQuality?.().totalVideoFrames??null,paused:v.paused,seeking:v.seeking,hidden:document.hidden,ended:v.ended,readyState:v.readyState});
   if(verdict==='playing'&&v.videoWidth>0){clearTimeout(deadline);setPhase('playing');setPlaying(true);setLoading(false);setMessage('');setHealth(old=>old[index]==='playing'?old:{...old,[index]:'playing'});}
   else if(verdict==='buffering'){setPhase('buffering');setPlaying(false);setMessage('Buffering… Waiting for video to resume.');}
   else if(verdict==='stalled')fail(new Error('Video stopped progressing'));
   if(instance?.isLive())setBehind(instance.seekRange().end-v.currentTime>18);
  },1000);
  async function start(){
   try{
    const engineReady=loadEngine().catch(()=>null);await teardown.current;if(!current())return;
    const {response,data:source}=await playbackJson<Playback>(apiAddress('/api/play/'+encodeURIComponent(channel!.slug)),{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({index}),signal:control.signal},{onRetry:()=>{if(current())setBanner('Connection interrupted. Retrying this source once…');}});
    if(!response.ok)throw Object.assign(new Error(source.error||'Source unavailable'),{diagnostic:source.diagnostic});if(!current())return;
    if(source.url)source.url=apiAddress(source.url);if(source.license)source.license=apiAddress(source.license);
    if(source.embed){clearTimeout(deadline);setEmbed(source.embed);setPhase('ready');setLoading(false);setMessage('Embedded player: if it cannot load, choose another source.');return;}
    const shaka=await engineReady;if(!shaka)throw new Error('Player did not initialize');shaka.polyfill.installAll();
    if(!source.license&&(source.format==='video/mp4'&&v?.canPlayType('video/mp4')||!shaka.Player.isBrowserSupported()&&source.format?.includes('mpegurl')&&v?.canPlayType('application/vnd.apple.mpegurl'))){
     if(!v||!current())return;v.src=source.url;setLoading(false);setPhase('ready');setMessage('Press play to start watching.');try{await v.play();}catch{clearTimeout(deadline);}return;
    }
    if(!shaka.Player.isBrowserSupported()){
     throw new Error('This browser does not support this stream');
    }
    if(!video.current||!current())return;
    instance=new shaka.Player();engine.current=instance;await instance.attach(video.current);
    instance.addEventListener('error',event=>{
     const detail=(event as unknown as {detail?:{code:number;severity?:number}}).detail;
     if(detail&&recover(detail))return;
     fail(detail||new Error('Playback failed'));
    });
    const config:Record<string,unknown>=smoothConfiguration();(config.streaming as Record<string,unknown>).failureCallback=(reason:unknown)=>{if(!recover(reason))fail(reason);};
    if(source.license){
     if(source.keySystem==='org.w3.clearkey'){
      // Standard ClearKey license data is consumed at runtime, never embedded in application source.
      const {response:licenseResponse,data:license}=await playbackJson<{keys:{kid:string;k:string}[];error?:string;diagnostic?:{category:string;upstreamStatus?:number}}>(source.license,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:'{}',signal:control.signal},{onRetry:()=>{if(current())setBanner('Connection interrupted. Retrying this source once…');}});
      if(!licenseResponse.ok)throw Object.assign(new Error(license.error||'The source license could not be loaded'),{diagnostic:license.diagnostic||{category:[401,403].includes(licenseResponse.status)?'authorization-required':licenseResponse.status===429?'provider-rate-limit':'provider-unavailable',upstreamStatus:licenseResponse.status}});

      config.drm={clearKeys:Object.fromEntries(license.keys.map(k=>[hex(k.kid),hex(k.k)]))};
     }else config.drm={servers:{[source.keySystem]:source.license},retryParameters:{maxAttempts:2}};
    }
    if(!current())return;instance.configure(config);await instance.load(source.url,undefined,source.format);if(!current())return;
    if(instance.isLive())video.current.currentTime=stableLiveStart(instance.seekRange(),video.current.currentTime);
    setLoading(false);setPhase('ready');setQualities(instance.getVariantTracks().filter(t=>t.height));setAudio(instance.getAudioTracks());setTexts(instance.getTextTracks());setIsLive(instance.isLive());setMessage('Press play to start watching.');
    try{await video.current.play();}catch{if(!current())return;clearTimeout(deadline);setPhase('ready');setMessage('Press play to start watching.');}
   }catch(error){if(current())fail(error);}
  }
  void start();return()=>{control.abort();clearTimeout(deadline);clearInterval(watchdog);if(v&&frameHandle)v.cancelVideoFrameCallback?.(frameHandle);if(v){v.pause();v.removeAttribute('src');v.load();}if(instance){teardown.current=instance.destroy().catch(()=>{});if(engine.current===instance)engine.current=null;}};
 },[channel,selection]);

 function choose(index:number){attempted.current.clear();setBanner('');setSelection(old=>({...old,index,nonce:old.nonce+1}));}
 function wrongMatch(){terminal.current=true;const group=sourceRef.current.find(s=>s.index===selection.index)?.verifiedGroup;const rejected=sourceRef.current.filter(s=>s.index===selection.index||group&&s.verifiedGroup===group).map(s=>s.index);setHealth(old=>({...old,...Object.fromEntries(rejected.map(i=>[i,'wrong-match']))}));sourceRef.current=sourceRef.current.filter(s=>!rejected.includes(s.index));setSelection(old=>({...old,index:-1,nonce:old.nonce+1}));setEmbed('');setLoading(false);setPlaying(false);setPhase('ready');setMessage('This source was marked as the wrong match for this session. Choose another listed source.');setBanner('Wrong-match source excluded from automatic recovery for this session.');}
 function changeQuality(value:string){setQuality(value);const p=engine.current;if(!p)return;p.configure({abr:{enabled:value==='auto'}});if(value!=='auto'){const track=p.getVariantTracks().find(t=>t.id===Number(value));if(track)p.selectVariantTrack(track,true);}}
 function goLive(){if(video.current&&engine.current){video.current.currentTime=engine.current.seekRange().end;setBehind(false);}}
 async function share(){try{await navigator.clipboard.writeText(location.href);setShared(true);}catch{setMessage('Copy this page address to share the event.');}}
 async function pip(){try{if(video.current)await video.current.requestPictureInPicture();}catch{setMessage('Picture-in-picture is not available in this browser.');}}
 return <dialog data-playback-state={phase} data-player-code={lastDiagnostic.code||undefined} data-player-http-status={lastDiagnostic.httpStatus||undefined} data-player-failure-category={lastDiagnostic.category||undefined} className="player-dialog" ref={dialog} onCancel={onClose} onClose={()=>{if(channel)onClose();}}>
  <div className="player-heading"><div><span className="eyebrow">NOW WATCHING</span><h2>{channel?label(channel):'Player'}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close player"><Icon name="close"/></button></div>
  <div className="player-layout"><div>
   {banner&&<div className="switch-notice" role="status">{banner}</div>}
   <div className="video-wrap">{embed&&<iframe title="Embedded stream player" src={embed} allow="autoplay; fullscreen; encrypted-media; picture-in-picture" sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="origin" allowFullScreen/>}<video crossOrigin="anonymous" hidden={!!embed} ref={video} controls playsInline preload="none" onPlaying={()=>{if(terminal.current)return;setPhase('connecting');setPlaying(false);setLoading(false);setMessage('Confirming video playback…');}} onWaiting={()=>{if(terminal.current)return;setPhase('buffering');setPlaying(false);setMessage('Buffering… Waiting for video to resume.');}} onStalled={()=>{if(terminal.current)return;setPhase('buffering');setPlaying(false);setMessage('Buffering… Waiting for video to resume.');}} onPause={()=>{if(terminal.current)return;setPhase('paused');setPlaying(false);setMessage('Paused. Press play to continue.');}} onEnded={()=>{if(terminal.current)return;setPhase('ended');setPlaying(false);setMessage('This broadcast has ended.');}} onError={()=>{if(!terminal.current)failureHandler.current(new Error('The browser could not load or decode this media. Choose another source or retry.'));}} aria-label="Live video player"/>{loading&&<div className="video-overlay" aria-live="polite"><span className="loader"/>Connecting to source</div>}</div>
   <div className="player-message" role="status">{playing?<><span className="live-dot"/>Playing</>:message||'Ready to play'}{isLive&&<button className="go-live" onClick={goLive}>{behind?'Go live':'At live edge'}</button>}</div>
   <div className="player-tools"><label>Quality<select value={quality} onChange={e=>changeQuality(e.target.value)} disabled={!qualities.length}><option value="auto">Auto</option>{qualities.filter((t,i,a)=>a.findIndex(v=>v.height===t.height)===i).sort((a,b)=>b.height-a.height).map(t=><option key={t.id} value={t.id}>{t.height}p</option>)}</select></label>
    {audio.length>1&&<label>Audio<select defaultValue={String(audio.findIndex(a=>a.active))} onChange={e=>{const track=audio[Number(e.target.value)];if(track)engine.current?.selectAudioTrack(track);}}>{audio.map((a,i)=><option key={i} value={i}>{a.label||a.language||'Default'}</option>)}</select></label>}
    {texts.length>0&&<label>Subtitles<select defaultValue="off" onChange={e=>{const p=engine.current;if(!p)return;const t=texts.find(t=>String(t.id)===e.target.value);p.selectTextTrack(t||null);}}><option value="off">Off</option>{texts.map(t=><option key={t.id} value={t.id}>{t.label||t.language||'Subtitles'}</option>)}</select></label>}
    <button className="subtle-button" onClick={pip}>Mini player</button><button className="subtle-button" onClick={share}><Icon name="share"/>{shared?'Link copied':'Share event'}</button>
   </div><div className="backup-controls"><label><input type="checkbox" checked={auto} onChange={e=>{setAuto(e.target.checked);autoRef.current=e.target.checked;}}/>Automatically try up to three verified alternatives</label><button className="subtle-button" onClick={()=>choose(selection.index)} disabled={selection.index<0}>Retry source</button>{channel&&requiresSourceChoice(channel)&&<button className="subtle-button" disabled={selection.index<0} onClick={wrongMatch}>Wrong match</button>}</div>
   <p className="player-note">Automatic recovery only uses verified alternatives to the selected resource. Other labelled sources may carry different content; select them manually. Availability depends on provider and region.</p>
  </div><aside className="source-panel"><h3>Choose a source <span>{sources.length||'—'}</span></h3><div className="source-list">{sources.map(s=><button key={s.index} className={s.index===selection.index?'source active':'source'} disabled={health[s.index]==='wrong-match'} onClick={()=>choose(s.index)}><span className="source-number">{String(s.index+1).padStart(2,'0')}</span><span>{s.title}{channel&&requiresSourceChoice(channel)&&<small className="source-status">Match content unconfirmed</small>}{health[s.index]&&<small className="source-status">{health[s.index]==='playing'?'Played this session':health[s.index]==='failed'?'Failed this session':health[s.index]==='wrong-match'?'Wrong match — excluded':'Connecting'}</small>}</span><Icon name={s.index===selection.index?'signal':'play'} size={17}/></button>)}</div>{!sources.length&&<p className="muted">Sources appear here when the provider lists them.</p>}</aside></div>
 </dialog>;
}
