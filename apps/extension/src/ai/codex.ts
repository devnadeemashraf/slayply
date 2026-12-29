import { ProviderError, type ProviderClient, type ProviderErrorKind } from "@slayply/providers";
import { z } from "zod";

const catalog = z
  .array(
    z.object({ id: z.string().regex(/^[\w.:-]{1,64}$/), displayName: z.string().min(1).max(120) }),
  )
  .min(1)
  .max(500);
const errors: Record<number, ProviderErrorKind> = {
  401: "auth",
  403: "no_access",
  404: "no_model",
  408: "timeout",
  426: "invalid_request",
  429: "rate_limit",
  503: "network",
};

export function createCodexClient(send: typeof fetch = fetch): Omit<ProviderClient, "id"> {
  async function post(path: string, body: unknown, signal: AbortSignal) {
    const limit = AbortSignal.any([signal, AbortSignal.timeout(240_000)]);
    try {
      const response = await send("http://127.0.0.1:47321/" + path, {
        method: "POST",
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: limit,
      });
      if (!response.ok) throw new ProviderError(errors[response.status] ?? "upstream");
      const text = await response.text();
      if (text.length > 1_000_000) throw new ProviderError("bad_reply");
      return JSON.parse(text) as unknown;
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof ProviderError) throw error;
      throw new ProviderError(
        limit.aborted ? "timeout" : error instanceof SyntaxError ? "bad_reply" : "network",
      );
    }
  }
  return {
    async listModels(_, signal) {
      const parsed = catalog.safeParse(await post("models", {}, signal));
      if (!parsed.success) throw new ProviderError("bad_reply");
      return parsed.data;
    },
    askJson({ system, prompt, schema }, { model, effort, signal }) {
      return post("ask", { model, effort, system, prompt, schema }, signal);
    },
  };
}
