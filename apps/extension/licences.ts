import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const FONTS = at("../../packages/ui/src/fonts/");

/** Other people's code that ends up in the built extension. Tools and test helpers do not. */
export const BUNDLED = ["react", "react-dom", "scheduler", "idb", "pdfjs-dist", "zod", "wxt"];

/** Where a package is installed. `scheduler` comes with react-dom, so it is found beside it. */
function folderOf(name: string): string {
  const own = at(`./node_modules/${name}`);
  if (existsSync(own)) return realpathSync(own);
  return join(dirname(realpathSync(at("./node_modules/react-dom"))), name);
}

function licenceOf(name: string): string {
  const folder = folderOf(name);
  const { version, license } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
  const file = readdirSync(folder).find((entry) => /^licen[cs]e/i.test(entry));
  const text = file
    ? readFileSync(join(folder, file), "utf8").trim()
    : `Released under the ${license} licence. The package does not carry its text.`;
  return `${name} ${version} (${license})\n\n${text}`;
}

/** The licence texts that have to travel with the extension, as one file. */
export function licences(): string {
  const fonts = readdirSync(FONTS)
    .filter((name) => name.endsWith(".txt"))
    .map(
      (name) =>
        `${name.replace(/^OFL-|\.txt$/g, "").replaceAll("-", " ")} (typeface)\n\n${readFileSync(join(FONTS, name), "utf8").trim()}`,
    );
  const own = `Slayply\n\n${readFileSync(at("../../LICENSE"), "utf8").trim()}`;
  return `${[own, ...BUNDLED.map(licenceOf), ...fonts].join(`\n\n${"-".repeat(72)}\n\n`)}\n`;
}
