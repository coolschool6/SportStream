import sharp from 'sharp';
import {mkdirSync} from 'node:fs';
mkdirSync('public/icons',{recursive:true});
const shield='public/branding/sportstream-shield-master.png';
for(const [name,size] of [['icon-192-v2',192],['icon-512-v2',512],['apple-touch-icon-v2',180],['favicon-v2',48]])await sharp(shield).resize(size,size).png().toFile('public/icons/'+name+'.png');
// Extra padding keeps the entire shield/speed cuts inside the maskable safe zone.
await sharp(shield).resize(432,432).extend({top:40,bottom:40,left:40,right:40,background:'#0d1117'}).png().toFile('public/icons/maskable-512-v2.png');
await sharp('public/branding/sportstream-horizontal-master.png').trim().resize({width:960}).webp({quality:90}).toFile('public/branding/sportstream-logo-v2.webp');
