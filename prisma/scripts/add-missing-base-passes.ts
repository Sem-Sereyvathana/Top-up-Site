import { PrismaClient } from "@prisma/client";
const p=new PrismaClient(); const items=[
 {slug:"magic-chess-go-go-global",offer:"battle_for_discounts",name:"Battle Discount",price:.84},
 {slug:"magic-chess-go-go-global",offer:"lukas_s_battle_bounty",name:"Lukas's Battle",price:.84},
 {slug:"free-fire-level-up-pass",offer:"weekly_lite",name:"Weekly Lite",price:.34},
 {slug:"free-fire-level-up-pass",offer:"weekly_membership",name:"Weekly Membership",price:1.58},
 {slug:"free-fire-level-up-pass",offer:"monthly_membership",name:"Monthly Membership",price:7.58},
];
(async()=>{for(const x of items){const g=await p.game.findUnique({where:{slug:x.slug},select:{id:true}});if(!g)throw Error(`game missing ${x.slug}`);const e=await p.product.findFirst({where:{gameId:g.id,supplierOfferId:x.offer}});if(e){await p.product.update({where:{id:e.id},data:{name:x.name,priceUsd:x.price,active:true,stock:null}});console.log(`UPDATED ${x.slug} ${x.name} $${x.price.toFixed(2)}`)}else{const max=await p.product.aggregate({where:{gameId:g.id},_max:{sortOrder:true}});await p.product.create({data:{gameId:g.id,name:x.name,amount:0,bonus:0,priceUsd:x.price,supplierOfferId:x.offer,active:true,stock:null,sortOrder:(max._max.sortOrder??0)+1}});console.log(`ADDED ${x.slug} ${x.name} $${x.price.toFixed(2)}`)}}await p.$disconnect()})().catch(e=>{console.error(e);process.exit(1)})
