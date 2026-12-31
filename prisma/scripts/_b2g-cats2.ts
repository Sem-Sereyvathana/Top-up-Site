import { b2gCategories } from "../../lib/bay2game";
async function main() {
  const cats = await b2gCategories();
  for (const c of cats) console.log(c.game_code + " | " + c.name);
}
main();
