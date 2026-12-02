import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {BASE,clean,delay} from './inventory.mjs';
const args=process.argv.slice(2),get=(k,d)=>args.includes('--'+k)?args[args.indexOf('--'+k)+1]:d;
const old=JSON.parse(await readFile(get('baseline'),'utf8')),home=await fetch(BASE+'/api/catalog').then(r=>r.json());
const out=get('out'),all=args.includes('--all'),rows=[],startedAt=new Date().toISOString();
await mkdir(new URL('.', 'file:///'+out.replaceAll('\\','/')),{recursive:true});
for(const cat of home.categories.filter(c=>all||old.categoryFailures.some(e=>e.category===c.title))){
 await delay(1000);const start=Date.now();let row={id:cat.id,title:clean(cat.title)};
 try{const r=await fetch(BASE+'/api/category/id-'+encodeURIComponent(cat.id),{signal:AbortSignal.timeout(30000)});const j=await r.json();row={...row,status:r.status,count:Array.isArray(j)?j.length:null,error:clean(j.error||''),diagnostic:j.diagnostic||null,availability:r.headers.get('X-Catalog-Availability'),durationMilliseconds:Date.now()-start};if(r.status===429||j.diagnostic?.upstreamStatus===429||/returned 429/.test(j.error||'')){rows.push(row);await writeFile(out,JSON.stringify({startedAt,checkedAt:new Date().toISOString(),base:BASE,stopped:'provider-rate-limit',rows},null,2));console.log(JSON.stringify({phase:'stopped',reason:'Provider rate limit; remaining requests not attempted'}));break;}}
 catch(e){row={...row,error:clean(e.message),durationMilliseconds:Date.now()-start};}
 rows.push(row);console.log(JSON.stringify(row));await writeFile(out,JSON.stringify({startedAt,checkedAt:new Date().toISOString(),base:BASE,rows},null,2));
}
