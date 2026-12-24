import type { FormField } from "@slayply/core";
import { renderToStaticMarkup as render } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Row } from "./session.js";
import { Mark, Slots } from "./slots.js";

const row = (ref: string, patch: Partial<Row>, field: Partial<FormField> = {}): Row => ({
  field: {
    ref,
    kind: "text",
    label: `Field ${ref}`,
    help: "",
    options: [],
    search: false,
    required: false,
    maxChars: null,
    hint: "",
    filled: false,
    ...field,
  },
  topic: null,
  status: "waiting",
  from: null,
  value: null,
  note: "",
  key: null,
  basis: [],
  ...patch,
});

describe("Slots", () => {
  it.each([
    ["filled", {}, "filled", "slot-in"],
    ["waiting", {}, "waiting", "from-none"],
    ["writing", {}, "being written", "slot-writing"],
    ["ask", {}, "needs you", "slot-need"],
    ["missing", {}, "needs you", "slot-need"],
    ["held", {}, "needs you", "slot-need"],
    ["refused", { required: true }, "needs you", "slot-need"],
    ["refused", {}, "left blank", "slot-blank"],
    ["blank", {}, "left blank", "slot-blank"],
    ["cleared", {}, "taken off", "slot-cleared"],
  ] as const)("a field that is %s %j says %s", (status, field, words, look) => {
    const html = render(<Slots rows={[row("a", { status }, field)]} onPick={() => undefined} />);
    expect(html).toContain(`aria-label="Field a, ${words}"`);
    expect(html).toContain(look);
  });

  it("colours a filled slot by where its answer came from", () => {
    const html = render(<Mark row={row("a", { status: "filled", from: "saved" })} number={7} />);
    expect(html).toContain("from-saved");
    expect(html).toContain(">7<");
  });

  it("keeps one slot in the tab order", () => {
    const rows = ["a", "b", "c"].map((ref) => row(ref, {}));
    const html = render(<Slots rows={rows} onPick={() => undefined} />);
    expect(html.match(/tabindex="0"/gi)).toHaveLength(1);
    expect(html.match(/tabindex="-1"/gi)).toHaveLength(2);
  });
});
