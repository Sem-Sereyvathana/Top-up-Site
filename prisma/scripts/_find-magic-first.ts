import { PrismaClient } from "@prisma/client";
import { readOffers } from "../../lib/fazercards";
const p=new PrismaClient();
(async()=>{const g=await p.game.findUnique({where:{slug:"magic-chess-go-go-global"},select:{supplierSlug:true}});if(g?.supplierSlug){const o=await readOffers(g.supplierSlug,"topup");for(const [id,v] of o)if(/first|recharge|bonus/i.test(id))console.log(id,v)}})().catch(e=>{console.error(e);process.exit(1)}).finally(()=>p.$disconnect());
