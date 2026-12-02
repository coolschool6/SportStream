import {NextResponse,type NextRequest} from 'next/server';
import {hostedApiUrl} from './lib/api-address';

export function proxy(request:NextRequest){
 if(process.env.NODE_ENV==='development')return NextResponse.next();
 return NextResponse.redirect(hostedApiUrl(request.nextUrl.pathname+request.nextUrl.search),307);
}
export const config={matcher:'/api/:path*'};
