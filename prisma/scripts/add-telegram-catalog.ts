import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const IMAGE = "https://upload.wikimedia.org/wikipedia/commons/8/83/Telegram_2019_Logo.svg";
const stars = [["tg_star_50","50 Stars",50,.7632],["tg_star_100","100 Stars",100,1.5263],["tg_star_200","200 Stars",200,3.0525],["tg_star_250","250 Stars",250,3.8157],["tg_star_500","500 Stars",500,7.6313],["tg_star_750","750 Stars",750,11.4469],["tg_star_1000","1000 Stars",1000,15.2625],["tg_star_1500","1500 Stars",1500,22.8938],["tg_star_2000","2000 Stars",2000,30.525],["tg_star_3000","3000 Stars",3000,45.7875],["tg_star_5000","5000 Stars",5000,76.3125],["tg_star_10000","10000 Stars",10000,152.625],["tg_star_25000","25000 Stars",25000,381.5625],["tg_star_50000","50000 Stars",50000,763.125],["tg_star_100000","100000 Stars",100000,1526.25]] as const;
const premium = [["tg_prem_3m","Premium 3 months",3,12.1999],["tg_prem_6m","Premium 6 months",6,16.2699],["tg_prem_12m","Premium 12 months",12,29.4974]] as const;
const r2=(n:number)=>Math.round(n*100)/100;
async function upsert(slug:string,name:string,category:string,rows:readonly (readonly [string,string,number,number])[],sortOrder:number){
 const game=await prisma.game.upsert({where:{slug},update:{name,imageUrl:IMAGE,currencyName:slug.includes("stars")?"Stars":"Months",uidLabel:"Telegram Username",uidExample:"@username",supplierSlug:category,active:true},create:{slug,name,imageUrl:IMAGE,currencyName:slug.includes("stars")?"Stars":"Months",uidLabel:"Telegram Username",uidExample:"@username",supplierSlug:category,active:true,featured:false,sortOrder,deliveryMode:"DIRECT"}});
 for(let i=0;i<rows.length;i++){const [supplierOfferId,pname,amount,cost]=rows[i];const data={name:pname,amount,bonus:0,priceUsd:r2(cost),costUsd:cost,stock:9999,imageUrl:IMAGE,supplierOfferId,active:true,sortOrder:i};const old=await prisma.product.findFirst({where:{gameId:game.id,supplierOfferId},select:{id:true}});if(old) await prisma.product.update({where:{id:old.id},data});else await prisma.product.create({data:{...data,gameId:game.id}})}
 console.log(`${name}: ${rows.length} packages`);
}
async function main(){console.log(APPLY?"APPLY: Telegram":"DRY RUN: Telegram");if(!APPLY){console.log("Stars and Premium records will be upserted; combined page keeps them under Telegram.");return;}await upsert("telegram-stars","Telegram Stars","telegram_stars",stars,123);await upsert("telegram-premium","Telegram Premium","telegram_premium",premium,124);}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>prisma.$disconnect());
