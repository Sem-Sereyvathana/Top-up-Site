// Parse Kiraga FF-KH page: all bundleproducts + plain products, inner components.
import fs from 'node:fs';
const h = fs.readFileSync('data/_kirahk.html', 'utf8');
const startI = h.indexOf('bundleproducts');
const seg = h.slice(startI, startI + 60000).replace(/\\"/g, '"');
const recs = [...seg.matchAll(/\{"id":(\d+),"title":"([^"]+)","icon":"[^"]*","status":"public","priority":(\d+),"price":([0-9.]+),"regularPrice":[0-9.]+,"salePrice":[0-9.]+,"walletQuote":\{[^}]*\}[^{]*?"products":\[([^\]]*)\]/g)];
console.log('bundles found:', recs.length);
for (const r of recs) {
  const inner = [...r[5].matchAll(/"title":"([^"]+)","icon":"[^"]*","status":"public","priority":\d+,"price":([0-9.]+)/g)];
  const sum = inner.reduce((a, x) => a + parseFloat(x[2]), 0);
  const list = inner.map(x => x[1] + ' $' + x[2]).join(' + ');
  console.log(`bundle ${r[1].padEnd(5)} ${r[2].padEnd(28)} sells $${r[4]} | ${list} (sum $${sum.toFixed(2)})`);
}
// plain products (products: array) — the regular catalog
const plain = [...seg.matchAll(/\{"id":(\d+),"title":"([^"]+)","icon":"[^"]*","status":"public","priority":\d+,"price":([0-9.]+)/g)];
console.log('\nplain records (may overlap bundles):');
for (const p of plain.slice(0, 40)) console.log(`  ${p[1].padEnd(5)} ${p[2].padEnd(30)} $${p[3]}`);
