import type {HomeData} from '@/lib/cricfy';
import {hostedHome} from '@/lib/hosted-backend';
import SportsApp from './sports-app';
export const dynamic='force-dynamic';
export default async function Home(){let initial:HomeData;try{initial=await hostedHome();}catch{initial={events:[],channels:[],categories:[],eventCategories:[],fetchedAt:Date.now(),errors:['Live listings are temporarily unavailable.']};}return <SportsApp initial={initial}/>;}
