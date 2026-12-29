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

const WHY = [
  "I want to help you pay clinics through the day instead of once a night.",
  "I've moved billing while people depended on it. At Northwind Payments that meant taking invoicing from MySQL to Postgres with customers still being billed, and nothing got lost or sent twice.",
  "I'd start with the claims that fail. Telling a clinic why, while the patient is still in the building, is the part I'd most like to get right.",
];
// The curly quote and the long dash are there on purpose: the panel has to type them out.
const HARD = [
  "I moved our invoicing to a new database while customers were still being billed.",
  "Northwind Payments ran invoicing on MySQL, and stopping it wasn’t an option — a missed invoice is somebody's money.",
  "So I took it across to Postgres in the background. I also added checks at import, because bad data was the bigger risk.",
  "Nothing was lost or sent twice, and invoice errors fell from 4% to 0.5%.",
];
const DEEPER =
  "The order mattered more than the speed. Checks went in first, so anything wrong showed up before it reached a customer.";

type Draft = { paragraphs: string[]; missing: string | null };
function draft(question: string, facts: string): Draft {
  if (/^Cover letter/.test(question) && facts.includes("reliable invoices"))
    return { paragraphs: WHY, missing: null };
  if (/^Why/.test(question)) {
    const [reason = "", proof = "", point = ""] = WHY;
    const deeper = /asked for more depth/.test(facts);
    return {
      paragraphs: deeper ? [reason, `${proof} ${DEEPER}`, point] : WHY,
      missing: null,
    };
  }
  if (/^Tell us about a system/.test(question)) return { paragraphs: HARD, missing: null };
  if (/^How have you used Kafka/.test(question)) {
    return /ledger/.test(facts)
      ? {
          paragraphs: [
            "I used Kafka at Northwind Payments to send ledger events to the reporting team.",
          ],
          missing: null,
        }
      : { paragraphs: [], missing: "Have you used Kafka? If so, where and what for?" };
  }
  return { paragraphs: [], missing: null };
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
