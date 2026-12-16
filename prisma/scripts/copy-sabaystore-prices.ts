import { PrismaClient } from "@prisma/client";
import fs from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
type Offer = { label: string; price: number; soldOut: boolean };
type Page = { store: string; url: string; blocked: boolean; offers?: Offer[] };
function nums(s: string) { return [...s.matchAll(/\d[\d,]*/g)].map((m) => Number(m[0].replace(/,/g, ""))); }
function total(s: string) { const n = nums(s); return n.length ? (n.length > 1 && /\+/.test(s) ? n[0] + n[1] : n[0]) : null; }
function currency(s: string) { s=s.toLowerCase(); if (/diamond|\bdm\b|gem/.test(s)) return "diamonds"; if (/\bbc\b|gold/.test(s)) return "bc"; if (/\buc\b/.test(s)) return "uc"; if (/wow\s*coin/.test(s)) return "wow"; if (/coin/.test(s)) return "coins"; if (/star/.test(s)) return "stars"; if (/point/.test(s)) return "points"; if (/token/.test(s)) return "tokens"; return "unknown"; }
function category(s: string) { s=s.toLowerCase(); if (/weekly|monthly|pass|membership|elite|bundle|level.?up|first|recharge|season|battle/.test(s)) return "special"; if (/gift|card|code/.test(s)) return "giftcard"; return "currency"; }
function aliases(s: string) { s=s.toLowerCase(); if (/mobile[-_ ]?legends|mlbb/.test(s)) return ["mobile-legends","mobile legends","mlbb"]; if (/free[-_ ]?fire/.test(s)) return ["free-fire","free fire"]; if (/magic[-_ ]?chess/.test(s)) return ["magic-chess","magic chess"]; if (/blood[-_ ]?strike/.test(s)) return ["blood-strike","blood strike"]; if (/honor[-_ ]?of[-_ ]?kings/.test(s)) return ["honor-of-kings","honor of kings"]; if (/pubg/.test(s)) return ["pubg"]; if (/zepeto/.test(s)) return ["zepeto"]; if (/crossfire/.test(s)) return ["crossfire"]; if (/genshin/.test(s)) return ["genshin"]; if (/valorant/.test(s)) return ["valorant"]; if (/delta[-_ ]?force/.test(s)) return ["delta-force","delta force"]; if (/growtopia/.test(s)) return ["growtopia"]; return [s]; }
function pageMatches(p: any, page: Page) { const route=new URL(page.url).pathname.toLowerCase(); return aliases(`${p.game.slug} ${p.game.name}`).some(a=>route.includes(a.replace(/ /g,"-") )||route.includes(a.replace(/ /g,""))); }
function region(s: string) { s=s.toLowerCase(); for(const x of ["kh","sg","my","id","ph","vn","tw","us","br","global","turkey","ru","eu","bd","pk","mena","latam","cis"]) if(new RegExp(`(?:^|[-_ /])${x}(?:$|[-_ /])`).test(s)) return x==="indo"?"id":x; return "default"; }
function regionMatches(p:any,page:Page) { const a=region(`${p.game.slug} ${p.game.name}`), b=region(new URL(page.url).pathname); return a==="default"||b==="default"||a===b; }
function productCurrency(p:any) { return currency(`${p.name} ${p.game.currencyName}`); }
function validOffer(p:any,o:Offer) { const a=productCurrency(p),b=currency(o.label); return !o.soldOut || true ? o.price>0 && a!=="unknown" && b!=="unknown" && a===b && (category(p.name)===category(o.label) || category(p.name)==="special" && category(o.label)==="special") : false; }
async function main() {
 const raw=JSON.parse(await fs.readFile(path.resolve(process.cwd(),"tmp-research","competitor-prices.json"),"utf8")) as {records:Page[]};
 const pages=raw.records.filter(p=>p.store==="sabaystore"&&!p.blocked&&p.offers?.length&&!/\/login|\/account|\/order|\/reseller|\/creator/i.test(p.url));
 const products=await prisma.product.findMany({where:{supplierOfferId:{not:null},game:{supplierSlug:{not:null}}},select:{id:true,name:true,amount:true,bonus:true,priceUsd:true,costUsd:true,active:true,game:{select:{slug:true,name:true,currencyName:true}}}});
 const rows:any[]=[];
 for(const p of products){
  if(/pubg.*wow|wow.*coin/i.test(`${p.game.slug} ${p.name}`)){rows.push({status:APPLY?"closed":"would-close",reason:"WOW Coins discontinued",productId:p.id,game:p.game.slug,product:p.name});if(APPLY&&p.active)await prisma.product.update({where:{id:p.id},data:{active:false}});continue;}
  const matches=pages.filter(x=>pageMatches(p,x)&&regionMatches(p,x));
  const want=p.amount+p.bonus;
  const offers=matches.flatMap(page=>(page.offers||[]).filter(o=>validOffer(p,o)&&total(o.label)===want).map(o=>({...o,url:page.url})));
  const best=offers.sort((a,b)=>a.price-b.price)[0];
  if(!best){rows.push({status:"no-sabay-match",productId:p.id,game:p.game.slug,product:p.name,currentPrice:p.priceUsd,active:p.active});continue;}
  const costFloor=p.costUsd==null?null:r2(p.costUsd+0.01);
  if(costFloor!=null&&best.price<costFloor){rows.push({status:APPLY?"closed-cost":"would-close-cost",productId:p.id,game:p.game.slug,product:p.name,currentPrice:p.priceUsd,sabayPrice:best.price,cost:p.costUsd,url:best.url,label:best.label});if(APPLY&&p.active)await prisma.product.update({where:{id:p.id},data:{active:false}});continue;}
  if(best.price===p.priceUsd&&p.active){rows.push({status:"already-priced",productId:p.id,game:p.game.slug,product:p.name,price:best.price,url:best.url,label:best.label});continue;}
  rows.push({status:APPLY?"applied":"ready",productId:p.id,game:p.game.slug,product:p.name,currentPrice:p.priceUsd,target:best.price,cost:p.costUsd,url:best.url,label:best.label,soldOut:best.soldOut});
  if(APPLY)await prisma.product.update({where:{id:p.id},data:{priceUsd:best.price,active:true}});
 }
 const output=path.resolve(process.cwd(),"tmp-research",`sabaystore-copy-${APPLY?"applied":"dry-run"}.json`);await fs.writeFile(output,JSON.stringify({generatedAt:new Date().toISOString(),apply:APPLY,rows},null,2));console.log(JSON.stringify({output,counts:rows.reduce((a,r)=>{a[r.status]=(a[r.status]||0)+1;return a},{} as Record<string,number>)},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>prisma.$disconnect());
