import { PrismaClient } from "@prisma/client";
const p=new PrismaClient();
(async()=>{const g=await p.game.findUnique({where:{slug:"free-fire-my-sg"},select:{id:true}});if(!g)throw Error("missing game");const rows=await p.product.findMany({where:{gameId:g.id,name:{contains:"level up",mode:"insensitive"}},select:{id:true,name:true,active:true,stock:true,priceUsd:true,supplierOfferId:true}});console.log(JSON.stringify(rows,null,2));await p.$disconnect()})().catch(e=>{console.error(e);process.exit(1)})
