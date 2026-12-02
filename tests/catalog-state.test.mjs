import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeListings,listingSnapshot,readListings,MAX_LISTING_AGE,sectionState} from '../lib/catalog-state.ts';
import {initialSource,verifiedSources,nextBackup,requiresSourceChoice} from '../lib/playback-policy.ts';
const now=Date.now(),event={id:1,slug:'fixture-event',title:'Home vs Away',cat:'Football',image:'',eventInfo:{teamA:'Home',teamB:'Away',startTime:'',endTime:''}};
const good=()=>({events:[event],channels:[{...event,eventInfo:undefined}],categories:[],eventCategories:[],fetchedAt:now-1000,errors:[]});
test('partial HTTP 200 catalog failures preserve the successful event list and timestamp',()=>{
 const old=good(),next={...good(),events:[],fetchedAt:now,errors:['categories/live-events.txt: Provider unavailable']};
 const merged=mergeListings(old,next,now);assert.deepEqual(merged.events,old.events);assert.equal(merged.sections.events.updatedAt,now-1000);assert.equal(merged.sections.events.stale,true);assert.equal(merged.sections.channels.stale,false);
});
test('a valid empty event list replaces old listings',()=>{const merged=mergeListings(good(),{...good(),events:[],fetchedAt:now},now);assert.deepEqual(merged.events,[]);assert.equal(merged.sections.events.stale,false);});
test('failed cold page restores recent saved matches but expires old snapshots',()=>{
 const saved=readListings(JSON.stringify(listingSnapshot(good())),now);const cold={events:[],channels:[],categories:[],eventCategories:[],fetchedAt:now,errors:['Live listings are temporarily unavailable.']};assert.equal(mergeListings(saved,cold,now).events.length,1);assert.equal(readListings(JSON.stringify(good()),now+MAX_LISTING_AGE+1),null);
});
test('malformed HTTP 200 response is rejected without replacing good state',()=>{assert.throws(()=>mergeListings(good(),{...good(),events:null},now),/Invalid listings/);assert.equal(readListings('{broken',now),null);});
test('expired in-memory listings are not retained indefinitely',()=>{const old={...good(),fetchedAt:now-MAX_LISTING_AGE-1};const failed={...good(),events:[],errors:['categories/live-events.txt: down']};assert.equal(mergeListings(old,failed,now).events.length,0);});
test('stale upstream data retains its original timestamp and newest available data wins',()=>{const next={...good(),fetchedAt:now,sections:{events:{updatedAt:now,stale:true,available:true}}};assert.equal(mergeListings(good(),next,now).sections.events.updatedAt,now);assert.equal(sectionState(next,'events').stale,true);});
test('persisted snapshots contain no source addresses, headers, licenses or image URLs',()=>{const input=good();Object.assign(input.events[0],{streamUrls:[{link:'secret'}],headers:{Authorization:'secret'},license:'secret',image:'https://private.example/img'});const json=JSON.stringify(listingSnapshot(input));assert.ok(!json.includes('secret'));assert.ok(!json.includes('https://'));});
test('events never auto-select an unconfirmed first feed; ordinary channels still start',()=>{const sources=verifiedSources([{link:'https://media.example.com/live.m3u8',title:'Sports 1'}]);assert.equal(initialSource(sources,true),null);assert.equal(initialSource(sources,false),0);assert.equal(initialSource([],false),null);});
test('same resource verification is not evidence of the correct match',()=>{const sources=verifiedSources([{link:'https://media.example.com/live.m3u8'},{link:'https://media.example.com/live.m3u8'}]);assert.equal(initialSource(sources,true),null);assert.equal(nextBackup(sources,0,new Set([0])),1);});
test('unresolved shared match links require a choice even when initial listings fail',()=>{assert.equal(requiresSourceChoice({cat:'Shared stream'}),true);assert.equal(requiresSourceChoice(event),true);assert.equal(requiresSourceChoice({cat:'Sports'}),false);});
