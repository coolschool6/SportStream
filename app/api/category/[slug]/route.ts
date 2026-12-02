import { categoryResult } from '@/lib/cricfy';
import { settings } from '@/lib/runtime';
import {failureResponse} from '@/lib/reliability';
export async function GET(r:Request,{params}:{params:Promise<{slug:string}>}){try{const {slug}=await params,result=await categoryResult(slug,settings());return Response.json(new URL(r.url).searchParams.get('details')==='1'?result:result.channels,{headers:{'Cache-Control':'private, no-store','X-Catalog-Availability':result.availability,...(result.diagnostic?{'X-Catalog-Failure':result.diagnostic.category}:{})}});}catch(e){return failureResponse(e);}}

export const runtime = 'nodejs';
export const maxDuration = 60;
