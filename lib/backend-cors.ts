const frontends=new Set(['https://sportstreamfc.vercel.app','https://sportstream-three.vercel.app','https://sportstream-coolschool6s-projects.vercel.app','https://sportstream-git-main-coolschool6s-projects.vercel.app']);
const methods=new Set(['GET','HEAD','POST']);
const headerNames=new Set(['content-type','range','if-range']);
function api(request:Request){return new URL(request.url).pathname.startsWith('/api/');}
export function apiPreflight(request:Request,trusted:ReadonlySet<string>=frontends):Response|null{
 if(!api(request)||request.method!=='OPTIONS')return null;
 const origin=request.headers.get('origin')||'',method=request.headers.get('access-control-request-method')||'';
 const requested=(request.headers.get('access-control-request-headers')||'').split(',').map(h=>h.trim().toLowerCase()).filter(Boolean);
 if(!trusted.has(origin)||!methods.has(method)||requested.some(h=>!headerNames.has(h)))return new Response(null,{status:403,headers:{'Cache-Control':'no-store','Vary':'Origin'}});
 return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, HEAD, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Range, If-Range','Access-Control-Max-Age':'600','Vary':'Origin'}});
}
export function corsForApi(request:Request,response:Response,trusted:ReadonlySet<string>=frontends){
 const origin=request.headers.get('origin')||'';if(!api(request)||!trusted.has(origin))return response;
 const headers=new Headers(response.headers);headers.set('Access-Control-Allow-Origin',origin);headers.set('Access-Control-Expose-Headers','Content-Range, Accept-Ranges, X-Stream-Failure, X-Upstream-Status, Retry-After');
 const vary=headers.get('Vary');headers.set('Vary',vary?vary+', Origin':'Origin');
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
