import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeTeam,readTeams,eventHasTeam,discoverTeams} from '../lib/teams.ts';
const united=makeTeam('Manchester United','Football');
const event=(a,b,sport='Football')=>({slug:a+'-'+b,title:a+' vs '+b,eventInfo:{teamA:a,teamB:b,eventCat:sport}});
test('team matches include both home and away and known exact aliases',()=>{
 assert.equal(eventHasTeam(event('Manchester United','Chelsea'),united),true);
 assert.equal(eventHasTeam(event('Chelsea','Man Utd'),united),true);
 assert.equal(eventHasTeam(event('Manchester Utd','Liverpool','Soccer'),united),true);
});
test('team matching rejects partial names, other sports and distinct squads',()=>{
 for(const name of ['Manchester City','United','Manchester United Women','Manchester United U21'])assert.equal(eventHasTeam(event(name,'Chelsea'),united),false,name);
 assert.equal(eventHasTeam(event('Manchester United','Chelsea','Cricket'),united),false);
 assert.equal(eventHasTeam({title:'Manchester United fan channel'},united),false);
});
test('follows round-trip through local storage shape, deduplicate aliases and reject invalid data',()=>{
 const rows=readTeams(JSON.stringify([united,{name:'Man Utd',sport:'Soccer'},{name:3,sport:'Football'},null,{name:'',sport:'Football'}]));assert.equal(rows.length,1);assert.equal(rows[0].id,united.id);
 assert.deepEqual(readTeams('broken'),[]);assert.deepEqual(readTeams('{}'),[]);assert.equal(makeTeam('x','Football'),null);assert.equal(makeTeam('A'.repeat(81),'Football'),null);
 assert.equal(readTeams(JSON.stringify([makeTeam('My local club','Football')]))[0].name,'My local club');
});
test('discovery retains followed teams when matches disappear and distinguishes sports',()=>{
 const followed=makeTeam('My local club','Football');const teams=discoverTeams([event('India','Australia','Cricket'),event('India','Australia','Hockey'),event('MotoGP','MotoGP','Motorsport')],[followed]);
 assert.ok(teams.some(t=>t.id===followed.id));assert.ok(teams.some(t=>t.id===united.id));assert.equal(teams.filter(t=>t.name==='India').length,2);assert.ok(!teams.some(t=>t.name==='MotoGP'));
});
