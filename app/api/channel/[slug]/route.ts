import { channel,sourceOptions } from '@/lib/cricfy';
import { settings } from '@/lib/runtime';
import {failureResponse} from '@/lib/reliability';
export async function GET(_r:Request,{params}:{params:Promise<{slug:string}>}){try{const {slug}=await params;const item=await channel(slug,settings());return Response.json({streams:sourceOptions(item),related:item.related||[]},{headers:{'Cache-Control':'no-store'}});}catch(e){return failureResponse(e);}}

export const runtime = 'nodejs';
export const maxDuration = 60;
