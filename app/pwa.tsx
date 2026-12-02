'use client';
import {useEffect,useRef,useState} from 'react';
import type {HomeData} from '@/lib/cricfy';
import {offlineSnapshot,SNAPSHOT_KEY} from '@/lib/pwa-snapshot';
type InstallEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};
export default function Pwa({data,playbackOpen}:{data:HomeData;playbackOpen:boolean}){
 const [prompt,setPrompt]=useState<InstallEvent|null>(null),[standalone,setStandalone]=useState(false),[online,setOnline]=useState(true),[waiting,setWaiting]=useState<ServiceWorker|null>(null),[notice,setNotice]=useState(''),[offlineReady,setOfflineReady]=useState(false);
 const help=useRef<HTMLDialogElement>(null),updating=useRef(false),open=useRef(playbackOpen),[platform,setPlatform]=useState('browser');open.current=playbackOpen;
 useEffect(()=>{try{localStorage.setItem(SNAPSHOT_KEY,JSON.stringify(offlineSnapshot(data)));}catch{}},[data]);
 useEffect(()=>{
  const mode=matchMedia('(display-mode: standalone)');
  const installed=()=>{setStandalone(mode.matches||!!(navigator as Navigator&{standalone?:boolean}).standalone);setPrompt(null);};
  const connection=()=>setOnline(navigator.onLine);
  const before=(event:Event)=>{event.preventDefault();setPrompt(event as InstallEvent);};
  installed();connection();const ua=navigator.userAgent;
  setPlatform(/iPhone|iPad|iPod/.test(ua)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1?'ios':/Edg\//.test(ua)?'edge':/Chrome|Chromium/.test(ua)?'chrome':'browser');
  window.addEventListener('beforeinstallprompt',before);window.addEventListener('appinstalled',installed);window.addEventListener('online',connection);window.addEventListener('offline',connection);mode.addEventListener('change',installed);
  let registration:ServiceWorkerRegistration|undefined,disposed=false;
  const changed=()=>{if(updating.current&&!open.current)location.reload();};
  const found=()=>{const worker=registration?.installing;worker?.addEventListener('statechange',()=>{if(!disposed&&worker.state==='installed'&&navigator.serviceWorker.controller)setWaiting(registration?.waiting||worker);});};
  if('serviceWorker' in navigator&&process.env.NODE_ENV==='production'){
   navigator.serviceWorker.addEventListener('controllerchange',changed);
   navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).then(r=>{if(disposed)return;registration=r;if(r.waiting)setWaiting(r.waiting);r.addEventListener('updatefound',found);void navigator.serviceWorker.ready.then(()=>{if(!disposed)setOfflineReady(true);});}).catch(()=>{if(!disposed)setNotice('Offline setup could not finish. You can keep watching online.');});
  }
  const check=()=>{if(document.visibilityState==='visible')void registration?.update().catch(()=>{});};document.addEventListener('visibilitychange',check);
  return()=>{disposed=true;window.removeEventListener('beforeinstallprompt',before);window.removeEventListener('appinstalled',installed);window.removeEventListener('online',connection);window.removeEventListener('offline',connection);mode.removeEventListener('change',installed);document.removeEventListener('visibilitychange',check);registration?.removeEventListener('updatefound',found);navigator.serviceWorker?.removeEventListener('controllerchange',changed);};
 },[]);
 async function install(){if(!prompt){help.current?.showModal();return;}try{await prompt.prompt();await prompt.userChoice;}catch{help.current?.showModal();}finally{setPrompt(null);}}
 function update(){if(!waiting||playbackOpen)return;updating.current=true;waiting.postMessage({type:'ACTIVATE_UPDATE'});}
 return <section className="pwa-panel" aria-label="App installation and offline access">
  {!standalone?<button className="subtle-button" onClick={()=>void install()}>{prompt?'Install app':'Install SportStream+'}</button>:<span className="muted">Installed app</span>}
  <a href="/offline.html">Saved offline listings</a>{offlineReady&&<small className="muted">Offline access ready</small>}
  {!online&&<p role="status">You’re offline. Listings may be old; live video needs internet.</p>}
  {notice&&<p role="status">{notice}</p>}
  {waiting&&<div className="pwa-update" role="status"><p>An app update is ready.{playbackOpen?' Close the player to update.':''}</p><button className="subtle-button" disabled={playbackOpen} onClick={update}>Update app</button></div>}
  <dialog ref={help} className="install-dialog" aria-labelledby="install-title"><h2 id="install-title">Install SportStream+</h2>
   {platform==='ios'?<p>Open this site in Safari. Tap Share, choose Add to Home Screen, then tap Add. If offered, keep Open as Web App enabled.</p>:platform==='chrome'?<p>Open this site in Chrome. Open the browser menu and choose Install SportStream+ or Add to Home screen. On desktop, you can also use the install icon in the address bar when available.</p>:platform==='edge'?<p>Open the Edge menu, choose Apps, then Install this site as an app. You may also see an install icon in the address bar.</p>:<p>Open this site in Chrome, Edge, or Safari and use its Install app or Add to Home Screen option. Some browsers and in-app browsers do not support installation.</p>}
   <p>Live streaming requires internet. Offline access includes saved listing text and favourites, not videos.</p><button className="subtle-button" onClick={()=>help.current?.close()}>Close instructions</button>
  </dialog>
 </section>;
}
