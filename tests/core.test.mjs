import test from 'node:test';
import assert from 'node:assert/strict';
import {nextBackup} from '../lib/playback-policy.ts';
import {seal,open,publicUrl,rewriteManifest} from '../lib/cricfy.ts';
const settings={STREAM_SIGNING_KEY:'ab'.repeat(32)};
test('verified failover stays within equivalent resources and stops after three sources',()=>{
 const group=indices=>indices.map(index=>({index,title:'Verified test feed',verifiedGroup:'same',verification:'exact-provider-resource'}));
 assert.equal(nextBackup(group([0,1,2,3]),0,new Set([0])),1);
 assert.equal(nextBackup(group([0,1,2,3]),1,new Set([0,1])),2);
 assert.equal(nextBackup(group([0,1,2,3]),2,new Set([0,1,2])),null);
 assert.equal(nextBackup(group([7,9]),9,new Set([9])),7);
 assert.equal(nextBackup(group([0]),0,new Set([0])),null);
});
test('playback sessions reject tampering and expiry',()=>{
 const data={url:'https://media.example.com/live.mpd',headers:{Referer:'https://player.example.com'},expires:Date.now()+60000};
 const token=seal(data,settings);assert.deepEqual(open(token,settings),data);
 const bytes=Buffer.from(token,'base64url');bytes[35]^=1;
 assert.throws(()=>open(bytes.toString('base64url'),settings));
 assert.throws(()=>open(seal({...data,expires:0},settings),settings),/expired/);
});
test('upstream addresses reject local IPs, credentials and unsupported protocols',()=>{
 for(const url of ['http://127.0.0.1/a','http://169.254.169.254/a','http://localhost/a','http://[::1]/','file:///etc/passwd','https://u:p@media.example.com/a','https://media.example.com:8443/a'])assert.throws(()=>publicUrl(url));
 assert.equal(publicUrl('https://media.example.com/a').hostname,'media.example.com');
});
test('HLS rewriting preserves key and segment targets behind opaque sessions',async()=>{
 const session={url:'https://media.example.com/live/master.m3u8',headers:{Referer:'https://player.example.com'},expires:Date.now()+60000};
 const result=await rewriteManifest('#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="key.bin?one=1&two=2"\nsegment.ts\n',session.url,session,settings);
 const segment=result.split('\n')[2];const token=segment.split('/')[3];assert.equal(open(token,settings).url,'https://media.example.com/live/segment.ts');assert.ok(result.includes('URI="/api/media/'));assert.ok(!result.includes('https://media.example.com'));
});
test('DASH rewriting escapes query parameters for valid XML',async()=>{
 const session={url:'https://media.example.com/live/index.mpd',headers:{},expires:Date.now()+60000};
 const result=await rewriteManifest('<MPD><BaseURL>https://cdn.example.com/live/?a=1&amp;b=2</BaseURL></MPD>',session.url,session,settings);
 assert.match(result,/\?a=1&amp;b=2/);assert.ok(!result.includes('?a=1&b=2'));
});
