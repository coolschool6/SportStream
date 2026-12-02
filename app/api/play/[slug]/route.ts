import { playback } from '@/lib/cricfy';
import { settings } from '@/lib/runtime';
import {failureResponse} from '@/lib/reliability';
export async function POST(r:Request,{params}:{params:Promise<{slug:string}>}){try{const {slug}=await params;const {index=0}=await r.json() as {index:number};if(!Number.isInteger(index)||index<0||index>100)return Response.json({error:'Invalid source selection'},{status:400});return Response.json(await playback(slug,index,settings()),{headers:{'Cache-Control':'no-store'}});}catch(e){return failureResponse(e);}}

export const runtime = 'nodejs';
export const maxDuration = 60;
