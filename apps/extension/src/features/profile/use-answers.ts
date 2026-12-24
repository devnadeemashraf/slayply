import { type ContextAnswers, emptyAnswers } from "@slayply/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { dataChanged, usePanel } from "../../panel/services.js";
import { createDraftSaver, type SaveOutcome } from "./draft-saver.js";
import { validateAnswers } from "./questionnaire-state.js";

const SAVE_AFTER_MS = 600;

/** The person's answers, saved by themselves shortly after each change and when the form closes. */
export function useAnswers() {
  const { services } = usePanel();
  const [answers, setAnswers] = useState<ContextAnswers | null>(null);
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null);
  const [saving, setSaving] = useState(false);
  const [saver] = useState(() => createDraftSaver(services.answers));
  const latest = useRef<ContextAnswers | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (!latest.current) return;
    const saved = latest.current;
    const result = await saver.save(saved);
    setOutcome(result);
    // Something typed while this was being written still has its own save to come.
    if (latest.current === saved) setSaving(false);
    if (result.status === "saved" || result.status === "partial") dataChanged();
  }, [saver]);

  useEffect(() => {
    let live = true;
    services.answers.load().then(
      (stored) => {
        if (!live) return;
        const loaded = stored ?? emptyAnswers();
        saver.init(loaded);
        setAnswers(loaded);
      },
      (error: unknown) =>
        live && setOutcome({ status: "error", message: (error as Error).message }),
    );
    return () => {
      live = false;
      void flush();
    };
  }, [services, saver, flush]);

  const change = useCallback(
    (update: (answers: ContextAnswers) => ContextAnswers) => {
      setAnswers((current) => {
        if (!current) return current;
        latest.current = update(current);
        return latest.current;
      });
      setSaving(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
    },
    [flush],
  );
  return {
    answers,
    change,
    flush,
    saving,
    outcome,
    errors: answers ? validateAnswers(answers) : {},
  };
}

/** What to say about the last save. Quiet unless something needs doing. */
export function saveMessage(outcome: SaveOutcome | null): { text: string; bad: boolean } | null {
  if (!outcome || outcome.status === "unchanged") return null;
  if (outcome.status === "saved") return { text: "Saved", bad: false };
  if (outcome.status === "partial" || outcome.status === "invalid") {
    return { text: "Saved, except the ones marked below.", bad: true };
  }
  return { text: outcome.message, bad: true };
}
