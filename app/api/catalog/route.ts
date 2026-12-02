import { home } from '@/lib/cricfy';
import { settings } from '@/lib/runtime';
export async function GET(){try{return Response.json(await home(settings()),{headers:{'Cache-Control':'private, no-store'}});}catch{return Response.json({error:'The content source is temporarily unavailable. Try refreshing.'},{status:502});}}

export const runtime = 'nodejs';
export const maxDuration = 60;
