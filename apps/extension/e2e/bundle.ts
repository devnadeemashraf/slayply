import { build } from "vite";

/** Bundles one source file into a plain script, the way the extension injects it. */
export async function bundleAgent(): Promise<string> {
  const entry = new URL("./agent-entry.ts", import.meta.url).pathname.replace(/^\/([A-Z]:)/i, "$1");
  const result = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      minify: false,
      lib: { entry, name: "slayplyBundle", formats: ["iife"], fileName: "agent" },
    },
  });
  const [output] = Array.isArray(result) ? result : [result];
  if (!output || !("output" in output)) throw new Error("The page agent did not build");
  return output.output[0].code;
}
