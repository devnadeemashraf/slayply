import { describe, expect, it } from "vitest";
import { typed } from "./index.js";

describe("typed", () => {
  it.each([
    ["a long dash", "It worked — mostly.", "It worked, mostly."],
    ["a long dash with no spaces", "It worked—mostly.", "It worked, mostly."],
    ["a pair of dashes", "The team – six of us – shipped it.", "The team, six of us, shipped it."],
    ["a double hyphen", "It worked -- mostly. It ran--fast.", "It worked, mostly. It ran, fast."],
    ["a spaced hyphen", "It worked - mostly.", "It worked, mostly."],
    ["a dash after a full stop", "Done. — Then we slept.", "Done. Then we slept."],
    ["a range", "10–20 people, 2019 — 2021", "10-20 people, 2019-2021"],
    ["a compound", "a front‑end, Paris–Lyon route", "a front-end, Paris-Lyon route"],
    ["curly quotes", "“It’s fine,” I said…", '"It\'s fine," I said...'],
    ["odd spaces and invisible marks", "one\u00A0two\u200B three\uFEFF", "one two three"],
    ["markdown", "## Why\n**Billing** in `Go`", "Why\nBilling in Go"],
    ["bullets", "• one\n- two\n* three", "one\ntwo\nthree"],
    ["arrows", "MySQL → Postgres", "MySQL to Postgres"],
    ["emoji", "Shipped it 🚀👩🏽‍💻 today", "Shipped it today"],
  ])("replaces %s", (_, from, to) => expect(typed(from)).toBe(to));

  it.each([
    "I moved a front-end team to C++ and .NET, and errors fell from 4% to 0.5%.",
    "Señor Núñez, Zoë, 東京, Привет",
    "می‌خواهم",
    "We ran git push --force once. Once.",
    "Slayply™ © 2026",
    "Dear Acme team,\n\nHello.\n\nBest,\nAsha Rao",
    "It was -5 degrees at 9:30.",
  ])("leaves alone: %s", (text) => expect(typed(text)).toBe(text));

  it("changes nothing the second time", () => {
    const once = typed("“One” — two… \n\n\n\n• three -- four , five");
    expect(typed(once)).toBe(once);
  });
});
