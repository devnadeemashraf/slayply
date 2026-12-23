import type { Route } from "playwright-core";

/**
 * Stands in for Claude's API so the whole panel can be tested without a key or a cost. It answers
 * in Claude's real wire format, from the made-up person and job used in the tests.
 */

const RESUME = {
  name: "Asha Rao",
  headline: "Backend engineer, payments and billing",
  city: "Pune",
  country: "India",
  experience: [
    {
      company: "Northwind Payments",
      title: "Backend Engineer",
      location: "Pune",
      start: "2021-06",
      end: "present",
      scope: "Owned the invoicing service",
      stack: ["Postgres", "Go"],
      achievements: [
        {
          action: "Moved invoicing from MySQL to Postgres while it kept running",
          metric: "",
          result: "No invoice was lost or sent twice",
        },
        {
          action: "Added checks at import",
          metric: "Invoice errors fell from 4% to 0.5%",
          result: "",
        },
      ],
    },
  ],
  projects: [],
  education: [
    {
      institution: "College of Engineering Pune",
      degree: "BTech",
      field: "Computer Engineering",
      start: "2015",
      end: "2019",
    },
  ],
  skills: ["Postgres", "Go"],
};

const JOB = {
  title: "Senior Backend Engineer",
  company: "Tidewater Health",
  location: "Pune, India",
  workMode: "hybrid",
  salary: "",
  requirements: [
    { need: "Has run a production service on Postgres", importance: "must", met: "yes" },
    { need: "Has moved a live system without stopping it", importance: "must", met: "yes" },
    { need: "Writes clearly", importance: "must", met: "partly" },
    { need: "Has worked with health or payments data", importance: "nice", met: "yes" },
    { need: "Kafka", importance: "nice", met: "no" },
  ],
  roleFit: "yes",
  seniorityFit: "close",
  placeFit: "yes",
  dealbreakers: [],
};

const WHY =
  "You are moving billing from a nightly batch to something that runs through the day, on Postgres, without letting a clinic miss a payment. I did a version of that at Northwind Payments: I moved invoicing from MySQL to Postgres while it kept running, and no invoice was lost or sent twice. I also like that a clinic would learn why a claim failed while the patient is still there. That is the kind of detail I want to spend my time on.";
const HARD =
  "At Northwind Payments I moved invoicing from MySQL to Postgres while it kept running. I also added checks at import, and invoice errors fell from 4% to 0.5%. No invoice was lost or sent twice.";

type Draft = { answer: string; missing: string | null };
function draft(question: string, facts: string): Draft {
  if (/^Why/.test(question)) return { answer: WHY, missing: null };
  if (/^Tell us about a system/.test(question)) return { answer: HARD, missing: null };
  if (/^How have you used Kafka/.test(question)) {
    return /ledger/.test(facts)
      ? {
          answer: "I used Kafka at Northwind Payments to send ledger events to the reporting team.",
          missing: null,
        }
      : { answer: "", missing: "Have you used Kafka? If so, where and what for?" };
  }
  return { answer: "", missing: null };
}

export function reply(schema: Record<string, unknown>, prompt: string): unknown {
  // IDs that are really on the person's list, so the citation checks run for real.
  const cited = [...prompt.matchAll(/\b(F\d{2,})\b(?=.*Northwind)/g)].map((match) => match[1]);
  if ("ready" in schema) return { ready: true };
  if ("experience" in schema) return RESUME;
  if ("requirements" in schema) {
    const requirements = JOB.requirements.map((need) => ({
      ...need,
      factIds: need.met === "no" ? [] : cited.slice(0, 1),
    }));
    return { ...JOB, requirements };
  }
  if ("answers" in schema) {
    const questions = [...prompt.matchAll(/<question id="(q\d+)">\n(.*)/g)];
    return {
      answers: questions.map(([, id, text = ""]) => ({
        id,
        factIds: cited,
        options: [],
        ...draft(text, prompt),
      })),
    };
  }
  const answers = [...prompt.matchAll(/<answer id="(q\d+)"/g)];
  return {
    reviews: answers.map(([, id]) => ({ id, unsupported: [], fixes: [], pass: true })),
  };
}

export function fakeClaude(options: { delayMs?: number } = {}) {
  const requests: { headers: Record<string, string>; body: string }[] = [];
  const handle = async (route: Route) => {
    const request = route.request();
    if (request.url().includes("/v1/models")) {
      await route.fulfill({
        json: {
          data: [
            { id: "claude-sonnet-5-6", display_name: "Claude Sonnet 5.6" },
            { id: "claude-opus-5-6", display_name: "Claude Opus 5.6" },
          ],
        },
      });
      return;
    }
    const body = request.postDataJSON();
    requests.push({ headers: request.headers(), body: request.postData() ?? "" });
    if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs));
    const text = JSON.stringify(
      reply(body.output_config.format.schema.properties, body.messages[0].content),
    );
    const events = [
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
      { type: "message_delta", delta: { stop_reason: "end_turn" } },
      { type: "message_stop" },
    ];
    await route.fulfill({
      contentType: "text/event-stream",
      body: events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""),
    });
  };
  return { handle, requests };
}
