/** Live playlist updates must not reuse a browser-cached view of the live edge. */
export function relayResponseHeaders(upstream:Headers,resourceUrl:string,origin:string){
 const isManifest=/\.(m3u8|mpd)(?:$|\?)/i.test(resourceUrl)||/mpegurl|dash\+xml/i.test(upstream.get('content-type')||'');
 const headers=new Headers({'Cache-Control':isManifest?'no-store':'private, max-age=5','Access-Control-Allow-Origin':origin,'X-Content-Type-Options':'nosniff'});
 for(const name of ['content-type','content-range','accept-ranges','content-length'])if(upstream.has(name))headers.set(name,upstream.get(name)!);
 return {headers,isManifest};
}
