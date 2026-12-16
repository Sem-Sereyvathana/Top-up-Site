import { PrismaClient } from "@prisma/client";
import { readOffers } from "../../lib/fazercards";
const p=new PrismaClient();
(async()=>{const g=await p.game.findUnique({where:{slug:"magic-chess-go-go-global"},select:{id:true,name:true,supplierSlug:true}});if(!g?.supplierSlug)throw Error("Magic Chess game/supplier missing");const offers=await readOffers(g.supplierSlug,"topup");for(const [id,v] of offers)if(/weekly|pass|card|month|battle|discount|lukas/i.test(id))console.log(JSON.stringify({id,...v}));await p.$disconnect()})().catch(e=>{console.error(e);process.exit(1)})
