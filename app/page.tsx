import {home,type HomeData} from '@/lib/cricfy';
import {settings} from '@/lib/runtime';
import SportsApp from './sports-app';
export const dynamic='force-dynamic';
export default async function Home(){let initial:HomeData;try{initial=await home(settings());}catch{initial={events:[],channels:[],categories:[],eventCategories:[],fetchedAt:Date.now(),errors:['Live listings are temporarily unavailable.']};}return <SportsApp initial={initial}/>;}
