/** Public first-party API address. No provider credentials are exposed by this module. */
export const HOSTED_BACKEND='https://sportstream.israel0909.chatgpt.site';
export function hostedApiUrl(path:string){
 if(!path.startsWith('/api/'))throw new Error('Only application API paths can be forwarded');
 const url=new URL(path,HOSTED_BACKEND);
 if(url.origin!==HOSTED_BACKEND||!url.pathname.startsWith('/api/'))throw new Error('Invalid application API path');
 return url;
}
export function apiAddress(value:string){
 if(process.env.NODE_ENV==='development'||!value.startsWith('/api/'))return value;
 return hostedApiUrl(value).href;
}
