import test from 'node:test';
import assert from 'node:assert/strict';
import {apiAddress} from '../lib/api-address.ts';
test('production metadata, session, media and license paths use the fixed first-party backend',()=>{
 for(const path of ['/api/catalog','/api/channel/test','/api/play/test','/api/media/opaque/segment.m4s?part=1','/api/license/opaque'])assert.equal(apiAddress(path),'https://sportstream.israel0909.chatgpt.site'+path);
 assert.equal(apiAddress('https://media.example.com/fixture.mpd'),'https://media.example.com/fixture.mpd');
});
