import { renderToStaticMarkup as render } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, Check, nextIndex, SelectField, Switch, Tabs, TextField } from "./index.js";

describe("Button", () => {
  it("does not submit a form unless asked to", () => {
    expect(render(<Button>Undo</Button>)).toContain('type="button"');
    expect(render(<Button type="submit">Fill it</Button>)).toContain('type="submit"');
  });
});

describe("fields", () => {
  it("ties the label, hint and error to the control", () => {
    const html = render(<TextField label="City" hint="Where you live" error="Too long" />);
    const id = /<input[^>]* id="([^"]+)"/.exec(html)?.[1];
    expect(html).toContain(`for="${id}"`);
    expect(html).toContain(`aria-describedby="${id}-hint ${id}-error"`);
    expect(html).toContain('aria-invalid="true"');
  });

  it("adds no empty references when there is nothing to describe", () => {
    const html = render(
      <SelectField label="Tone">
        <option>Crisp</option>
      </SelectField>,
    );
    expect(html).not.toContain("aria-describedby");
    expect(html).not.toContain("aria-invalid");
  });

  it("wraps a checkbox in its own label", () => {
    expect(render(<Check>Remember this</Check>)).toMatch(/^<label.*checkbox.*Remember this/);
  });
});

describe("Switch", () => {
  it("says whether it is on", () => {
    const html = render(
      <Switch checked onChange={() => undefined}>
        LinkedIn
      </Switch>,
    );
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
  });
});

describe("Tabs", () => {
  it("keeps one tab in the tab order and names the panel it controls", () => {
    const tabs = [
      { id: "apply", label: "Apply" },
      { id: "jobs", label: "Jobs" },
    ];
    const html = render(
      <Tabs label="Sections" tabs={tabs} active="jobs" onSelect={() => undefined} />,
    );
    expect(html.match(/tabindex="0"/gi)).toHaveLength(1);
    expect(html).toContain('aria-controls="panel-jobs"');
  });

  it.each([
    ["ArrowRight", 3, 0],
    ["ArrowLeft", 0, 3],
    ["Home", 2, 0],
    ["End", 0, 3],
    ["a", 1, null],
  ])("%s from %i moves to %s", (key, from, to) => {
    expect(nextIndex(4, from, key)).toBe(to);
  });
});
