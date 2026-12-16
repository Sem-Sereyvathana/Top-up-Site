import { PrismaClient } from "@prisma/client";
const p=new PrismaClient();
(async()=>{const slugs=["free-fire-my-sg","free-fire-level-up-pass","minecraft-giftcard","robux-giftcard","telegram-stars","telegram-premium"];const gs=await p.game.findMany({where:{slug:{in:slugs}},select:{slug:true,name:true,supplierSlug:true,products:{where:{active:true},select:{name:true,supplierOfferId:true}}}});for(const g of gs)console.log(JSON.stringify(g,null,2));await p.$disconnect()})().catch(e=>{console.error(e);process.exit(1)})
