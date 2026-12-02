import {spawn} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
const folder=path.dirname(fileURLToPath(import.meta.url));
const args=process.argv.slice(2),arg=(key,fallback)=>{const i=args.indexOf('--'+key);return i<0?fallback:args[i+1];};
const inventory=arg('inventory'),out=path.resolve(arg('out','runs'));if(!inventory)throw Error('--inventory required');
const after=arg('after');
if(after){let preceding;while(true){try{preceding=JSON.parse(await readFile(after,'utf8'));if(preceding.completedAt)break;}catch{}await new Promise(r=>setTimeout(r,3000));}if(preceding.notes?.some(n=>n.includes('Stopped'))||preceding.records?.some(r=>r.network?.some(n=>n.status===429))){console.log(JSON.stringify({phase:'batch-stopped',reason:'Preceding run reached a stop condition'}));process.exit(0);}}
// Jobs are deliberately sequential: never more than one playback process/session.
const jobs=[
 ['edge','smoke','tntsports1,willow-,redbull',3,1,12,'edge-smoke.json',false,false],
 ['firefox','smoke','tntsports1,willow-,redbull',3,1,12,'firefox-smoke.json',false,false],
 ['webkit','smoke','tntsports1,willow-,redbull',3,1,12,'webkit-smoke.json',false,false],
 ['chrome','smoke','tntsports1',1,1,12,'chrome-no-sw.json',false,true],
 ['chrome','extended','tntsports1,willow-',2,1,125,'chrome-extended.json',false,false],
 ['chrome','smoke','tennis',1,1,12,'chrome-automatic.json',true,false]
];
for(const [browser,mode,slugs,channels,sources,observe,file,automatic,blockSW] of jobs){
 const params=[path.join(folder,'run.mjs'),'--inventory',path.resolve(inventory),'--out',path.join(out,file),'--browser',browser,'--mode',mode,'--slugs',slugs,'--channels',String(channels),'--max-sources',String(sources),'--observe',String(observe),'--budget','480'];
 if(automatic)params.push('--automatic');if(blockSW)params.push('--block-sw');
 console.log(JSON.stringify({phase:'batch-job',browser,mode,file}));
 const code=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,params,{stdio:'inherit',windowsHide:true});child.on('error',reject);child.on('exit',resolve);});
 if(code!==0)console.log(JSON.stringify({phase:'batch-environment-failure',browser,code}));
 try{const done=JSON.parse(await readFile(path.join(out,file),'utf8'));if(done.notes?.some(n=>n.includes('Stopped'))||done.records?.some(r=>r.network?.some(n=>n.status===429))){console.log(JSON.stringify({phase:'batch-stopped',reason:'Run reached a rate-limit/degradation/budget stop condition'}));break;}}catch(error){console.log(JSON.stringify({phase:'batch-stopped',reason:'Completed-run evidence unavailable'}));break;}
}
