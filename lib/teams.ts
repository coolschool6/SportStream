import type {Channel} from './cricfy';
export type FollowedTeam={id:string;name:string;sport:string};
export const TEAMS_KEY='sportstream-followed-teams-v1';
export function normalizeName(value:string){return value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/&/g,' and ').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');}
export function normalizeSport(value:string){const sport=normalizeName(value);return sport==='soccer'?'football':sport;}
function identity(name:string,sport:string){const normalized=normalizeName(name);return normalizeSport(sport)==='football'&&['man utd','man united','manchester utd','manchester united fc'].includes(normalized)?'manchester united':normalized;}
export function makeTeam(name:string,sport:string):FollowedTeam|null{
 name=name.trim().replace(/\s+/g,' ');sport=sport.trim();
 if(name.length<2||name.length>80||sport.length<2||sport.length>40||/[\x00-\x1f]/.test(name+sport)||!/[\p{L}]/u.test(name))return null;
 const normalized=identity(name,sport),kind=normalizeSport(sport);if(!kind)return null;
 return {id:kind+':'+normalized,name:kind==='football'&&normalized==='manchester united'?'Manchester United':name,sport:kind==='football'?'Football':sport};
}
export function readTeams(value:string|null):FollowedTeam[]{
 try{const parsed=JSON.parse(value||'[]');if(!Array.isArray(parsed))return [];const unique=new Map<string,FollowedTeam>();for(const row of parsed.slice(0,100)){if(!row||typeof row.name!=='string'||typeof row.sport!=='string')continue;const team=makeTeam(row.name,row.sport);if(team)unique.set(team.id,team);}return [...unique.values()];}catch{return [];}
}
export function eventHasTeam(event:Channel,team:FollowedTeam){
 const e=event.eventInfo;if(!e||normalizeSport(e.eventCat||'')!==normalizeSport(team.sport))return false;
 return [e.teamA,e.teamB].some(name=>!!name&&identity(name,team.sport)===identity(team.name,team.sport));
}
export function discoverTeams(events:Channel[],followed:FollowedTeam[]=[]){
 const all=new Map<string,FollowedTeam>();const united=makeTeam('Manchester United','Football')!;all.set(united.id,united);
 for(const event of events){const e=event.eventInfo;if(!e?.teamA||!e.teamB||e.teamA===e.teamB||!e.eventCat)continue;for(const name of [e.teamA,e.teamB]){const team=makeTeam(name,e.eventCat);if(team)all.set(team.id,team);}}
 for(const team of followed)all.set(team.id,team);return [...all.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
