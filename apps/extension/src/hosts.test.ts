import { PROVIDER_IDS, providerOrigin } from "@slayply/providers";
import { describe, expect, it } from "vitest";
import { OPTIONAL_HOSTS } from "./hosts.js";

describe("OPTIONAL_HOSTS", () => {
  it.each(PROVIDER_IDS)("lets the person allow %s", (id) => {
    expect(OPTIONAL_HOSTS).toContain(`${providerOrigin(id)}/*`);
  });
});
