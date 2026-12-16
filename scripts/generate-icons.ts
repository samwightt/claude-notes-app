import { readFile } from "node:fs/promises";
import { generateIcons } from "../src/lib/server/pwa-icons";

const files = await generateIcons(await readFile("assets/icon.svg"), "static/icons");
console.log(`Wrote ${files.join(", ")} to static/icons`);
