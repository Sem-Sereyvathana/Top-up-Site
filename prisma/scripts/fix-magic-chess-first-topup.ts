import { PrismaClient } from "@prisma/client";
import { readOffers } from "../../lib/fazercards";
import ladders from "./kiragama-ladders.json";
const p=new PrismaClient(); const APPLY=process.argv.includes("--apply");
type L={units:number;label:string;price:number}; const ladder=(ladders as Record<string,L[]>)["magic-chess-go-go-global"].filter(x=>x.label.includes("diamond"));
const packs=[
 {offer:"first_recharge_100_50_50_bonus",amount:50,bonus:50,name:"50 + 50 Diamonds (First Top-Up Bonus)"},
 {offer:"first_recharge_300_150_150_bonus",amount:150,bonus:150,name:"150 + 150 Diamonds (First Top-Up Bonus)"},
 {offer:"first_recharge_500_250_250_bonus",amount:250,bonus:250,name:"250 + 250 Diamonds (First Top-Up Bonus)"},
 {offer:"first_recharge_1000_500_500_bonus",amount:500,bonus:500,name:"500 + 500 Diamonds (First Top-Up Bonus)"},
];
const r2=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
function kira(units:number){const exact=ladder.find(x=>x.units===units);if(exact)return exact.price;const lo=ladder.filter(x=>x.units<units).at(-1),hi=ladder.find(x=>x.units>units);if(lo&&hi){const t=(units-lo.units)/(hi.units-lo.units);return lo.price+t*(hi.price-lo.price)}const n=ladder.reduce((a,b)=>Math.abs(a.units-units)<Math.abs(b.units-units)?a:b);return n.price*units/n.units}
(async()=>{const g=await p.game.findUnique({where:{slug:"magic-chess-go-go-global"},select:{id:true,supplierSlug:true}});if(!g?.supplierSlug)throw new Error("game not found");const offers=await readOffers(g.supplierSlug,"topup");const max=await p.product.aggregate({where:{gameId:g.id},_max:{sortOrder:true}});let sort=(max._max.sortOrder??0)+1;for(const x of packs){const o=offers.get(x.offer);if(!o){console.log(`MISSING ${x.offer}`);continue}const existing=await p.product.findFirst({where:{gameId:g.id,supplierOfferId:x.offer}});const k=kira(x.amount+x.bonus),target=r2(k-.01),price=Math.max(target,r2(o.cost+.01));if(existing){console.log(`${APPLY?'UPDATE':'would update'} ${x.name}: $${existing.priceUsd.toFixed(2)} -> $${price.toFixed(2)}`);if(APPLY)await p.product.update({where:{id:existing.id},data:{name:x.name,amount:x.amount,bonus:x.bonus,priceUsd:price,active:true}})}else{console.log(`${APPLY?'CREATE':'would create'} ${x.name}: $${price.toFixed(2)} (Kira $${k.toFixed(2)}, cost $${o.cost.toFixed(2)})`);if(APPLY)await p.product.create({data:{gameId:g.id,name:x.name,amount:x.amount,bonus:x.bonus,priceUsd:price,supplierOfferId:x.offer,active:true,sortOrder:sort++}})}}})().catch(e=>{console.error(e);process.exit(1)}).finally(()=>p.$disconnect());
