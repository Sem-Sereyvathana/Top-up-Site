import { PrismaClient } from "@prisma/client";
import { readOffers } from "../../lib/fazercards";
const p=new PrismaClient(); const items=[
 {slug:"magic-chess-go-go-global",offer:"battle_for_discounts",name:"Battle Discount",moon:.85},
 {slug:"magic-chess-go-go-global",offer:"lukas_s_battle_bounty",name:"Lukas's Battle",moon:.85},
 {slug:"free-fire-level-up-pass",offer:"weekly_lite",name:"Weekly Lite",moon:.35},
 {slug:"free-fire-level-up-pass",offer:"weekly_membership",name:"Weekly Membership",moon:1.59},
 {slug:"free-fire-level-up-pass",offer:"monthly_membership",name:"Monthly Membership",moon:7.59},
];
(async()=>{for(const x of items){const g=await p.game.findUnique({where:{slug:x.slug},select:{id:true,name:true,supplierSlug:true}});if(!g?.supplierSlug){console.log(`MISSING GAME ${x.slug}`);continue}const o=(await readOffers(g.supplierSlug,"topup")).get(x.offer);if(!o){console.log(`MISSING OFFER ${x.offer}`);continue}const existing=await p.product.findFirst({where:{gameId:g.id,supplierOfferId:x.offer}});const target=Math.round((x.moon-.01)*100)/100;console.log(JSON.stringify({game:g.name,product:x.name,offer:x.offer,existing:existing?{name:existing.name,price:existing.priceUsd,active:existing.active}:null,moon:x.moon,target,cost:o.cost,profit:Math.round((target-o.cost)*100)/100}))}await p.$disconnect()})().catch(e=>{console.error(e);process.exit(1)})
