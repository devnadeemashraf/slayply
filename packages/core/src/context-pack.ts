import { LIMITS } from "./limits.js";
import { normalizeText } from "./profile.js";
import { tidy } from "./text.js";

export type ParseWarning = { line: number; message: string };

export type ParsedPack = {
  facts: string[];
  stories: string[];
  prefs: Record<string, string>;
  rules: string[];
  warnings: ParseWarning[];
};

// --- Text helpers ---

// --- Parser ---

/** Larger inputs are refused outright: a context pack is notes, not a data dump. */
const MAX_PACK_CHARS = 1_000_000;

/** A longer line is skipped unread: no real note is this long, and it bounds every per-line scan. */
const MAX_LINE_CHARS = 10_000;

const BULLET = /^([ \t]*)(?:[-*]|\d+[.)])[ \t]+(.+)$/;

/**
 * Reads `#`, `##` or `###` followed by a title. Written as a scan, not a regex, so a line made of
 * spaces cannot cause quadratic backtracking. Closing hashes (`## Facts ##`) are dropped, but a
 * hash that is part of the title (`Moved to C#`) is kept.
 */
function parseHeading(line: string): { level: number; name: string } | null {
  let level = 0;
  while (level < line.length && line[level] === "#") level += 1;
  if (level < 1 || level > 3) return null;
  const separator = line[level];
  if (separator !== " " && separator !== "\t") return null;
  let hashes = line.length;
  while (hashes > level && line[hashes - 1] === "#") hashes -= 1;
  const before = line[hashes - 1];
  const hasClosingHashes = hashes < line.length && (before === " " || before === "\t");
  return { level, name: tidy(line.slice(level + 1, hasClosingHashes ? hashes : line.length)) };
}

type Section = "none" | "unknown" | "facts" | "stories" | "prefs" | "rules";

const SECTION_NAMES: Readonly<Record<string, Section>> = {
  facts: "facts",
  stories: "stories",
  story: "stories",
  preferences: "prefs",
  preference: "prefs",
  prefs: "prefs",
  rules: "rules",
};

type Candidate = { text: string; line: number };

function finalizeItems(
  candidates: Candidate[],
  max: number,
  label: string,
  warnings: ParseWarning[],
): string[] {
  const kept: string[] = [];
  const seen = new Set<string>();
  let overflow = 0;
  let firstOverflowLine = 0;
  for (const { text, line } of candidates) {
    if (text.length > LIMITS.factChars) {
      warnings.push({
        line,
        message: `Skipped a ${label} that is too long (${text.length} characters, max ${LIMITS.factChars}).`,
      });
      continue;
    }
    const key = normalizeText(text);
    if (seen.has(key)) {
      warnings.push({ line, message: `Dropped a duplicate ${label}.` });
      continue;
    }
    if (kept.length >= max) {
      overflow += 1;
      if (overflow === 1) firstOverflowLine = line;
      continue;
    }
    seen.add(key);
    kept.push(text);
  }
  if (overflow > 0) {
    warnings.push({
      line: firstOverflowLine,
      message: `${overflow} more ${label}s were left out (limit ${max}).`,
    });
  }
  return kept;
}

/**
 * Reads a context-pack markdown file. It never throws on content: lines it cannot use are
 * reported in `warnings`. See ADR-0007 for the format.
 */
export function parseContextPack(markdown: string): ParsedPack {
  const empty: ParsedPack = { facts: [], stories: [], prefs: {}, rules: [], warnings: [] };
  if (markdown.length > MAX_PACK_CHARS) {
    return { ...empty, warnings: [{ line: 0, message: "The file is too large (limit 1 MB)." }] };
  }

  const warnings: ParseWarning[] = [];
  const facts: Candidate[] = [];
  const rules: Candidate[] = [];
  const stories: Candidate[] = [];
  const prefs = new Map<string, string>();
  let lastPrefKey: string | null = null;

  let section: Section = "none";
  let sectionLevel = 0;
  let current: Candidate | null = null; // the item a continuation line would extend
  let story: { title: string; body: string[]; line: number } | null = null;

  const flushStory = () => {
    if (story) {
      stories.push({ text: [story.title, ...story.body].join("\n"), line: story.line });
      story = null;
    }
  };
  const targetFor = (s: Section): Candidate[] | null =>
    s === "facts" ? facts : s === "rules" ? rules : s === "stories" ? stories : null;

  const lines = markdown.replace(/^﻿/, "").split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const lineNo = index + 1;
    const raw = (lines[index] ?? "").trimEnd();
    if (raw.trim() === "") continue;
    if (raw.length > MAX_LINE_CHARS) {
      if (section !== "none" && section !== "unknown") {
        warnings.push({
          line: lineNo,
          message: `Skipped a line that is too long (over ${MAX_LINE_CHARS} characters).`,
        });
      }
      continue;
    }

    const heading = parseHeading(raw);
    if (heading) {
      const { level, name } = heading;
      const known = Object.hasOwn(SECTION_NAMES, name.toLowerCase());
      if (section === "stories" && level > sectionLevel && !known) {
        flushStory();
        story = { title: name, body: [], line: lineNo };
        current = null;
        continue;
      }
      flushStory();
      section = known ? (SECTION_NAMES[name.toLowerCase()] ?? "unknown") : "unknown";
      sectionLevel = level;
      current = null;
      lastPrefKey = null;
      continue;
    }

    if (section === "none" || section === "unknown") continue;

    const bullet = BULLET.exec(raw);
    const text = tidy(bullet ? (bullet[2] ?? "") : raw);

    if (section === "stories" && story) {
      story.body.push(text);
      continue;
    }

    const indent = (bullet?.[1] ?? "").replace(/\t/g, "  ").length;
    const continuation = bullet ? indent >= 2 : /^[ \t]/.test(raw);
    if (section === "prefs") {
      if (continuation && lastPrefKey !== null) {
        const grown = `${prefs.get(lastPrefKey) ?? ""} ${text}`.trim();
        if (grown.length > LIMITS.factChars) {
          prefs.delete(lastPrefKey);
          warnings.push({
            line: lineNo,
            message: `Skipped preference "${lastPrefKey.slice(0, 40)}": its value is too long (max ${LIMITS.factChars}).`,
          });
          lastPrefKey = null;
        } else {
          prefs.set(lastPrefKey, grown);
        }
        continue;
      }
      if (!bullet) {
        warnings.push({ line: lineNo, message: "Ignored a line that is not a bullet." });
        continue;
      }
      const colon = text.indexOf(":");
      const key = colon === -1 ? "" : text.slice(0, colon).trim();
      if (key === "") {
        warnings.push({
          line: lineNo,
          message: 'Ignored a preference without a "key: value" form.',
        });
        lastPrefKey = null;
        continue;
      }
      if (key === "__proto__") {
        warnings.push({ line: lineNo, message: 'Ignored a preference named "__proto__".' });
        lastPrefKey = null;
        continue;
      }
      if (prefs.has(key)) {
        warnings.push({ line: lineNo, message: `Ignored a duplicate preference "${key}".` });
        lastPrefKey = null;
        continue;
      }
      if (prefs.size >= LIMITS.maxPrefs || key.length > LIMITS.shortTextChars) {
        warnings.push({
          line: lineNo,
          message: `Skipped preference "${key.slice(0, 40)}" (limit).`,
        });
        lastPrefKey = null;
        continue;
      }
      const value = text.slice(colon + 1).trim();
      if (value.length > LIMITS.factChars) {
        warnings.push({
          line: lineNo,
          message: `Skipped preference "${key.slice(0, 40)}": its value is too long (max ${LIMITS.factChars}).`,
        });
        lastPrefKey = null;
        continue;
      }
      prefs.set(key, value);
      lastPrefKey = key;
      continue;
    }

    const target = targetFor(section);
    if (!target) continue;
    if (continuation && current) {
      current.text = `${current.text} ${text}`;
      continue;
    }
    if (!bullet) {
      warnings.push({ line: lineNo, message: "Ignored a line that is not a bullet." });
      continue;
    }
    current = { text, line: lineNo };
    target.push(current);
  }
  flushStory();

  const result: ParsedPack = {
    facts: finalizeItems(facts, LIMITS.maxFacts, "fact", warnings),
    stories: finalizeItems(stories, LIMITS.maxStories, "story", warnings),
    prefs: Object.fromEntries(prefs),
    rules: finalizeItems(rules, LIMITS.maxRules, "rule", warnings),
    warnings,
  };
  result.warnings.sort((a, b) => a.line - b.line);
  return result;
}
