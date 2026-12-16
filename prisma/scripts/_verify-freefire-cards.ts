import { PrismaClient } from "@prisma/client";
const p=new PrismaClient();
(async()=>{for(const slug of ["free-fire-my-sg","free-fire-level-up-pass"]){const g=await p.game.findUnique({where:{slug},select:{id:true,slug:true,name:true,active:true,supplierSlug:true,products:{where:{active:true},select:{name:true,priceUsd:true,active:true,stock:true,supplierOfferId:true},orderBy:{name:"asc"}}}});console.log(JSON.stringify(g,null,2))}await p.$disconnect()})().catch(e=>{console.error(e);process.exit(1)})
