import { b2gProducts } from "../../lib/bay2game";

async function main() {
  for (const gc of ["hok", "pubgm"]) {
    const list = await b2gProducts(gc);
    console.log(gc, "count=", list.length, "sample=", list.slice(0, 3).map(x => x.product_code + "=" + x.sell_price).join(", "));
  }
}
main();
