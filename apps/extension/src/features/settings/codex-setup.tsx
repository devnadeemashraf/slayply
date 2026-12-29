import { Button } from "@slayply/ui";
import { useState } from "react";
import source from "../../ai/slayply-codex.mjs?raw";
import { Good } from "../../panel/parts.js";

const prompt = `Set up my local Slayply connection. Check that Node 24.21+ and the signed-in Codex CLI are available. Never read or print credentials. Save the code below unchanged as slayply-codex.mjs in a new private folder outside any project. Run node slayply-codex.mjs there as a background process and keep it running. Only use 127.0.0.1:47321. If the port is busy, stop and tell me. Verify POST /models with Content-Type application/json, Origin chrome-extension://iljnmipngombklkmmjlfgbgdbnagbnbn and body {}. Tell me how to stop and restart it. Don't send a model prompt or change any security settings.

${source}`;

export function CodexSetup() {
  const [status, setStatus] = useState<"ready" | "copied" | "manual">("ready");
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }
  return (
    <>
      <p>
        Paste the setup prompt into Codex on this computer. It starts a local connection with
        Node.js. Keep it running while you use Slayply.
      </p>
      <p className="aside">
        Codex sends requests to your AI provider. Your Codex usage limits apply.
      </p>
      <div className="actions">
        <Button look="plain" onClick={() => void copy()}>
          Copy setup prompt
        </Button>
      </div>
      {status === "copied" && <Good>Prompt copied. Once Codex is ready, test the connection.</Good>}
      <details open={status === "manual"}>
        <summary>{status === "manual" ? "Copy the prompt below" : "Read the setup prompt"}</summary>
        <textarea
          aria-label="Setup prompt"
          readOnly
          rows={6}
          value={prompt}
          onFocus={(event) => event.target.select()}
        />
      </details>
    </>
  );
}
