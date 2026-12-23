import { type Agent, agent } from "../page/agent.js";

declare global {
  // Lives in the extension's isolated world, so the page itself cannot see or call it.
  var slayplyAgent: Agent | undefined;
}

export default defineUnlistedScript(() => {
  globalThis.slayplyAgent ??= agent;
});
