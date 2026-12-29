import type { FormField } from "./form.js";
import { plain } from "./text.js";

/** Known from the profile and typed in as they are. */
export const IDENTITY_TOPICS = [
  "firstName",
  "lastName",
  "middleName",
  "fullName",
  "email",
  "phone",
  "linkedin",
  "github",
  "website",
  "city",
  "country",
  "address",
  "postalCode",
  "currentCompany",
  "currentTitle",
  "school",
  "degree",
  "fieldOfStudy",
] as const;

/** The same on every form once answered, so they are asked once and remembered. */
export const REPEATED_TOPICS = [
  "noticePeriod",
  "startDate",
  "salary",
  "relocation",
  "heardFrom",
  "workedHereBefore",
] as const;

/** Personal or legal. Only ever filled with an answer the person saved; never sent to the AI. */
export const SENSITIVE_TOPICS = [
  "workAuthorized",
  "sponsorship",
  "gender",
  "transgender",
  "race",
  "hispanic",
  "veteran",
  "disability",
  "orientation",
  "pronouns",
  "birthDate",
  "nationality",
  "exportControl",
  "criminalRecord",
  "consent",
] as const;

export type IdentityTopic = (typeof IDENTITY_TOPICS)[number];
export type RepeatedTopic = (typeof REPEATED_TOPICS)[number];
export type SensitiveTopic = (typeof SENSITIVE_TOPICS)[number];
export type Topic =
  | IdentityTopic
  | RepeatedTopic
  | SensitiveTopic
  | "resume"
  | "coverLetter"
  | "otherFile"
  /** Everything else: the questions worth writing an answer to. */
  | "question";

type Rule = [topic: Topic, label: RegExp];

const CONSENT =
  /\b(i (have read|agree|consent|acknowledge|confirm|certify|understand|accept|authorize|authorise|attest|declare)|by (checking|submitting|clicking|selecting|ticking)|privacy (policy|notice|statement)|terms (of|and)|arbitrat\w*|gdpr|data (protection|processing)|sms|whatsapp|text messag\w*|consent|talent (pool|community|network)|future (job |career )?(opportunities|openings|roles)|signature|certif(y|ication) (that|of)|confirm (that|you)|(true|accurate|correct) and (complete|accurate|correct|your own)|ai (policy|usage|use)|(use|used|using|help from|assistance of) (of )?(ai|chatgpt|generative ai|artificial intelligence|llms?))\b/;

// Order matters: the first match wins, and personal or legal topics come before anything broader.
const LABEL_RULES: Rule[] = [
  ["sponsorship", /\b(sponsor\w*|immigration support|h ?1 ?b)\b/],
  ["exportControl", /\b(itar|export control\w*|export regulation\w*|u s person|us person)\b/],
  [
    "workAuthorized",
    /\b(authori[sz](ed|ation) to work|right to work|legally (authori[sz]ed|entitled|able|allowed|permitted|eligible)|eligible to work|entitled to work|work (authori[sz]ation|permit|visa|eligibility)|visa status|permission to work)\b/,
  ],
  ["transgender", /\btrans(gender)?\b/],
  ["orientation", /\b(sexual orientation|lgbtq\w*)\b/],
  ["pronouns", /\bpronouns?\b/],
  ["gender", /\b(gender|sex)\b/],
  ["hispanic", /\b(hispanic|latin[oax]\w*)\b(?!.*\b(race|ethnicity)\b)/],
  ["race", /\b(race|racial|ethnic\w*)\b/],
  ["veteran", /\b(veteran|military (status|service)|armed forces)\b/],
  ["disability", /\b(disabilit\w+|disabled)\b/],
  [
    "birthDate",
    /\b(date of birth|birth ?date|birthday|dob|how old are you|your age|over 18|18 years|at least 18)\b/,
  ],
  ["nationality", /\b(nationality|citizenship|citizens?|permanent residen\w+)\b/],
  ["criminalRecord", /\b(criminal|convicted|felony|conviction)\b/],
  [
    "workedHereBefore",
    /\b((ever|previously|currently) (worked|been employed|employed|work)\b.*\b(for|at|by|with)\b|former employee|interviewed (at|with) .* before|previously (applied|interviewed))\b/,
  ],
  ["consent", CONSENT],
  [
    "heardFrom",
    /\b(how|where) did you (first )?(hear|find|learn)\b|\b(referral source|source of application|how you heard)\b/,
  ],
  [
    "salary",
    /\b(minimum|min|lowest|acceptable|desired|expected|target|current|previous|last|past|starting|required) (?:\w+ ){0,3}(salary|compensation|pay|ctc)\b|\b(salary|compensation|pay) (would you|are you|do you|history|requested|desired|expected|minimum)\b|^(salary|annual salary|monthly salary)\b/,
  ],
  [
    "salary",
    /\b(salary|compensation|pay) (expectation\w*|requirement\w*|range|target)\b|\b(expected|desired|target) (annual |base |total )?(salary|compensation|pay|ctc)\b|\bwhat are your (salary|compensation)\b/,
  ],
  ["noticePeriod", /\bnotice period\b/],
  [
    "startDate",
    /\b(earliest|available|availability|when (can|could|would) you|preferred|desired)\b.*\b(start|begin|join)\b|\b(start date|availability)$/,
  ],
  ["relocation", /\b(relocat\w+)\b/],
  ["linkedin", /\blinked ?in\b/],
  ["github", /\bgit ?hub\b/],
  ["resume", /^(your |upload |attach )*(resume|cv|resume cv|cv resume|curriculum vitae)\b/],
  ["coverLetter", /\bcover(ing)? letter\b/],
  [
    "website",
    /^(your |personal |other |link to |url (to|of) )*(website|portfolio|personal site|blog|homepage)( (url|link|website|site|optional))*$/,
  ],
  ["email", /^(your |confirm |personal |work |contact )*e ?mail( address| id)?$/],
  [
    "phone",
    /^(your |mobile |cell |contact |telephone |primary )*(phone|mobile|telephone|cell)( ?number| no)?$/,
  ],
  ["middleName", /\bmiddle name\b/],
  [
    "firstName",
    /^(your |legal |preferred )*(first|given|fore) ?names?\b|^preferred name$|\bnickname\b/,
  ],
  ["lastName", /^(your |legal )*(last|family|sur) ?names?\b/],
  [
    "fullName",
    /^(your |full |legal |complete |candidate |applicant )*names?( as .*| first last)?$/,
  ],
  ["postalCode", /\b(zip|postal|post ?code|pincode|pin code)\b/],
  [
    "country",
    /^(your |current |home )*country( of residence| region| you live in| code)?$|\bcountry (do you|are you) (currently )?(live|reside|based)/,
  ],
  [
    "city",
    /^(your |current |home |candidate )*(location|city|town)( city| city state| and .*| country)?$|\bwhere are you (currently )?(based|located|living)\b|\b(city|location) (do you|are you) (currently )?(live|reside|based|located)\b/,
  ],
  ["address", /^(your |home |mailing |street |current |residential )*address( line)?( 1)?$/],
  [
    "currentCompany",
    /^(your |current |most recent |present |or |previous |last )*(company|employer|organi[sz]ation)( name)?$/,
  ],
  [
    "currentTitle",
    /^(your |current |most recent |present |or |previous |last )*(job |role )?title$|^(current|most recent) (role|position)$/,
  ],
  ["school", /^(school|university|college|institution|school or university)( name| attended)?$/],
  ["degree", /^(degree|highest (degree|level of education).*|level of education)$/],
  ["fieldOfStudy", /^(discipline|field of study|major|area of study)$/],
];

// The page's own field names, used only when the label settles nothing.
const HINT_RULES: Rule[] = [
  ["firstName", /\b(given name|first ?name|fname)\b/],
  ["lastName", /\b(family name|last ?name|lname)\b/],
  ["email", /\be ?mail\b/],
  ["phone", /\b(tel|phone|mobile)\b/],
  ["linkedin", /\blinkedin\b/],
  ["github", /\bgithub\b/],
  ["salary", /\b(expected salary|salary expectation)\b/],
  ["resume", /\b(resume|cv)\b/],
  ["coverLetter", /\bcover ?letter\b/],
];

export function isDialCode(field: Pick<FormField, "label" | "hint">): boolean {
  return (
    /^(?:(?:phone|mobile|telephone) )?(?:country (?:calling )?|dial(?:l?ing)? |calling )code$/.test(
      plain(field.label),
    ) || /\btel-country-code\b/.test(field.hint)
  );
}

/** What a field is about. Legal and personal topics win every tie, so they never reach the AI. */
export function topicOf(field: Pick<FormField, "kind" | "label" | "help" | "hint">): Topic {
  const label = plain(field.label).replace(/ (required|optional)$/, "");
  const hint = plain(field.hint.replace(/([a-z])([A-Z])/g, "$1 $2"));

  if (isDialCode(field)) return "phone";
  if (field.kind === "file") {
    // An "autofill from resume" box lets the site guess, and it would overwrite what Slayply fills.
    if (/\b(auto ?fill|parse|import)\b/.test(label)) return "otherFile";
    if (/cover/.test(`${label} ${hint}`)) return "coverLetter";
    if (/\b(resume|cv|curriculum)\b/.test(`${label} ${hint}`)) return "resume";
    return "otherFile";
  }
  for (const [topic, pattern] of LABEL_RULES) {
    if (!pattern.test(label)) continue;
    // A long text box asking about consent culture or pay strategy is a question, not a form entry.
    if (field.kind === "longtext" && !isEntry(topic)) continue;
    return topic;
  }
  // A lone tick box is an agreement of some kind; ticking it is the person's decision.
  if (field.kind === "check") return "consent";
  if (field.kind === "email") return "email";
  if (field.kind === "tel") return "phone";
  if (field.kind === "longtext") return "question";
  for (const [topic, pattern] of HINT_RULES) if (pattern.test(hint)) return topic;
  return "question";
}

const isEntry = (topic: Topic): boolean =>
  !["consent", "gender", "race", "disability", "veteran", "resume"].includes(topic);

const SENSITIVE: ReadonlySet<string> = new Set(SENSITIVE_TOPICS);
const IDENTITY: ReadonlySet<string> = new Set(IDENTITY_TOPICS);
const REPEATED: ReadonlySet<string> = new Set(REPEATED_TOPICS);

export const isSensitive = (topic: Topic): topic is SensitiveTopic => SENSITIVE.has(topic);
export const isIdentity = (topic: Topic): topic is IdentityTopic => IDENTITY.has(topic);
export const isRepeated = (topic: Topic): topic is RepeatedTopic => REPEATED.has(topic);
