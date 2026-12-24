import { describe, expect, it } from "vitest";
import { goTo, type Place } from "./nav.js";

const start: Place = { tab: "apply", screens: {} };

describe("goTo", () => {
  it("opens a screen in another tab in one step", () => {
    expect(goTo(start, "settings", "ai")).toEqual({ tab: "settings", screens: { settings: "ai" } });
  });

  it("keeps each tab's screen while another tab is open", () => {
    const deep = goTo(start, "profile", "skills");
    const away = goTo(deep, "apply");
    expect(goTo(away, "profile")).toEqual({ tab: "profile", screens: { profile: "skills" } });
  });

  it("goes back to the first page when the open tab is chosen again", () => {
    const deep = goTo(goTo(start, "jobs", "job-1"), "profile", "skills");
    expect(goTo(deep, "profile")).toEqual({ tab: "profile", screens: { jobs: "job-1" } });
  });
});
