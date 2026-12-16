import { PrismaClient } from "@prisma/client";
const p=new PrismaClient();
(async()=>{const g=await p.game.findUnique({where:{slug:"magic-chess-go-go-global"},select:{id:true}});if(!g)throw Error("game missing");const r=await p.product.updateMany({where:{gameId:g.id,supplierOfferId:"first_recharge_100_50_50_bonus"},data:{priceUsd:0.89,active:true,stock:null}});console.log(`UPDATED ${r.count} Magic Chess 50+50 package to $0.89`);await p.$disconnect()})().catch(e=>{console.error(e);process.exit(1)})
