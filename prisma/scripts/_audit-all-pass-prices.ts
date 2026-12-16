import { PrismaClient } from "@prisma/client";
import { readOffers, partsFor } from "../../lib/fazercards";
const p=new PrismaClient();
const targets:Record<string,Record<string,number>>={
 "mobile-legends-global":{"weekly pass":1.69,"twighlight pass":8.99},
 "free-fire-my-sg":{"weekly lite":0.35,"weekly pass":1.59,"monthly pass":7.59},
 "honor-of-kings":{"weekly card":1.09,"weekly plus":3.05},
 "mobile-legends-philippines":{"weekly pass":1.90},
 "zepeto":{"premium 1m":4.35},
 "mobile-legends-indonesia":{"weekly pass":1.90,"twilight pass":9.50},
 "mobile-legends-singapore":{"weekly pass":2.10},
 "magic-chess-go-go-global":{"weekly pass":1.80},
 "telegram-premium":{"premium 3 months":13.50,"premium 6 months":22,"premium 12 months":39.99},
};
(async()=>{for(const slug of Object.keys(targets)){const g=await p.game.findUnique({where:{slug},select:{name:true,supplierSlug:true,products:{where:{active:true},select:{name:true,priceUsd:true,supplierOfferId:true}}}});if(!g){console.log(`MISSING GAME ${slug}`);continue}let offers:Map<string,{cost:number}>|null=null;try{offers=await readOffers(g.supplierSlug!,"topup")}catch(e){console.log(`SUPPLIER ERROR ${slug}: ${String(e)}`)}for(const [needle,moon] of Object.entries(targets[slug])){const x=g.products.find(x=>x.name.toLowerCase().includes(needle));if(!x){console.log(`NO MATCH ${slug} / ${needle}`);continue}let cost:number|null=null;if(offers){cost=0;for(const part of partsFor(g.supplierSlug!,x.supplierOfferId||"")){if(part.kind!=="topup")continue;const o=offers.get(part.offerId);if(!o){cost=null;break}cost+=o.cost}}const target=Math.round((moon-.02)*100)/100;console.log(JSON.stringify({slug,game:g.name,product:x.name,current:x.priceUsd,moon,proposed:target,cost,profit:cost===null?null:Math.round((target-cost)*100)/100}))}}await p.$disconnect()})().catch(e=>{console.error(e);process.exit(1)})
