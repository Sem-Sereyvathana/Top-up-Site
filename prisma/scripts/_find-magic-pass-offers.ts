import { PrismaClient } from "@prisma/client";
import { readOffers } from "../../lib/fazercards";
const p=new PrismaClient();
(async()=>{const g=await p.game.findUnique({where:{slug:"magic-chess-go-go-global"},select:{supplierSlug:true}});if(!g?.supplierSlug)throw Error("missing");const o=await readOffers(g.supplierSlug,"topup");for(const [id,v] of o)if(/weekly|pass|battle|discount|lukas/i.test(id))console.log(id,v);await p.$disconnect()})().catch(e=>{console.error(e);process.exit(1)})
