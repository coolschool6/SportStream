import {NextResponse,type NextRequest} from 'next/server';
import {hostedApiUrl,hostedRequestHeaders} from './lib/hosted-backend';

export function proxy(request:NextRequest){
 return NextResponse.rewrite(hostedApiUrl(request.nextUrl.pathname+request.nextUrl.search),{request:{headers:hostedRequestHeaders(request.headers)}});
}
export const config={matcher:'/api/:path*'};
