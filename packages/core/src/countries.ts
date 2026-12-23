import { plain } from "./text.js";

/**
 * Countries people commonly apply to, with the names and cities job posts use for them. It exists
 * for one reason: "are you authorised to work here?" has a different true answer per country, so a
 * saved answer is only reused for the same country. An unknown place means the person is asked.
 */
const PLACES: Record<string, string[]> = {
  "United States": [
    "united states of america",
    "usa",
    "u s",
    "us",
    "america",
    "new york",
    "nyc",
    "san francisco",
    "los angeles",
    "seattle",
    "austin",
    "boston",
    "chicago",
    "denver",
    "atlanta",
    "miami",
    "washington dc",
    "san diego",
    "san jose",
    "palo alto",
    "mountain view",
    "california",
    "texas",
    "florida",
    "massachusetts",
    "colorado",
    "illinois",
    "virginia",
    "north carolina",
    "pennsylvania",
    "oregon",
    "arizona",
    "utah",
    "ohio",
    "michigan",
    "bay area",
  ],
  "United Kingdom": [
    "uk",
    "u k",
    "great britain",
    "britain",
    "england",
    "scotland",
    "wales",
    "london",
    "manchester",
    "edinburgh",
    "bristol",
    "cambridge uk",
  ],
  India: [
    "bengaluru",
    "bangalore",
    "mumbai",
    "delhi",
    "new delhi",
    "gurgaon",
    "gurugram",
    "noida",
    "hyderabad",
    "pune",
    "chennai",
    "kolkata",
    "ahmedabad",
  ],
  Canada: [
    "toronto",
    "vancouver",
    "montreal",
    "ottawa",
    "calgary",
    "waterloo",
    "ontario",
    "british columbia",
    "quebec",
  ],
  Germany: ["berlin", "munich", "munchen", "hamburg", "frankfurt", "cologne", "stuttgart"],
  France: ["paris", "lyon", "toulouse"],
  Netherlands: ["the netherlands", "holland", "amsterdam", "rotterdam", "utrecht", "eindhoven"],
  Ireland: ["dublin", "cork ireland"],
  Spain: ["madrid", "barcelona", "valencia"],
  Portugal: ["lisbon", "porto"],
  Italy: ["milan", "rome"],
  Switzerland: ["zurich", "geneva", "lausanne"],
  Austria: ["vienna"],
  Belgium: ["brussels"],
  Sweden: ["stockholm", "gothenburg"],
  Denmark: ["copenhagen"],
  Norway: ["oslo"],
  Finland: ["helsinki"],
  Poland: ["warsaw", "krakow", "wroclaw"],
  "Czech Republic": ["czechia", "prague"],
  Romania: ["bucharest"],
  Hungary: ["budapest"],
  Greece: ["athens greece"],
  Estonia: ["tallinn"],
  Ukraine: ["kyiv"],
  Turkey: ["turkiye", "istanbul"],
  Israel: ["tel aviv", "jerusalem", "haifa"],
  "United Arab Emirates": ["uae", "u a e", "dubai", "abu dhabi", "sharjah"],
  "Saudi Arabia": ["ksa", "riyadh", "jeddah"],
  Qatar: ["doha"],
  Kuwait: ["kuwait city"],
  Bahrain: ["manama"],
  Oman: ["muscat"],
  Egypt: ["cairo"],
  "South Africa": ["cape town", "johannesburg"],
  Nigeria: ["lagos", "abuja"],
  Kenya: ["nairobi"],
  Singapore: [],
  Malaysia: ["kuala lumpur"],
  Indonesia: ["jakarta"],
  Philippines: ["the philippines", "manila"],
  Thailand: ["bangkok"],
  Vietnam: ["hanoi", "ho chi minh city"],
  Pakistan: ["karachi", "lahore", "islamabad"],
  Bangladesh: ["dhaka"],
  "Sri Lanka": ["colombo"],
  Nepal: ["kathmandu"],
  China: ["beijing", "shanghai", "shenzhen"],
  "Hong Kong": [],
  Taiwan: ["taipei"],
  Japan: ["tokyo", "osaka"],
  "South Korea": ["korea", "seoul"],
  Australia: ["sydney", "melbourne", "brisbane", "perth"],
  "New Zealand": ["auckland", "wellington"],
  Brazil: ["sao paulo", "rio de janeiro"],
  Mexico: ["mexico city", "guadalajara", "monterrey"],
  Argentina: ["buenos aires"],
  Colombia: ["bogota", "medellin"],
  Chile: ["santiago"],
  Peru: ["lima"],
  "European Union": ["eu"],
};

const LOOKUP: [name: string, country: string][] = Object.entries(PLACES)
  .flatMap(([country, names]) =>
    [plain(country), ...names].map((name): [string, string] => [name, country]),
  )
  .sort((a, b) => b[0].length - a[0].length);

/** Three-letter codes, as some location search boxes write them. Only counted in capitals. */
const CODES: Record<string, string> = {
  GBR: "United Kingdom",
  IND: "India",
  CAN: "Canada",
  DEU: "Germany",
  FRA: "France",
  NLD: "Netherlands",
  IRL: "Ireland",
  ESP: "Spain",
  PRT: "Portugal",
  ITA: "Italy",
  CHE: "Switzerland",
  SWE: "Sweden",
  POL: "Poland",
  SGP: "Singapore",
  AUS: "Australia",
  JPN: "Japan",
  BRA: "Brazil",
  MEX: "Mexico",
  ARE: "United Arab Emirates",
  ISR: "Israel",
};

// "us" is a pronoun far more often than a country, so it only counts when written "US" or "U.S.".
const US_CODE = /\bU\.?S\.?A?\b/;

/** Every country a text names, directly or through a city. */
export function countriesIn(text: string): string[] {
  let rest = ` ${plain(text)} `;
  const found = new Set<string>();
  if (US_CODE.test(text)) found.add("United States");
  for (const code of text.match(/\b[A-Z]{3}\b/g) ?? []) {
    const country = CODES[code];
    if (country) found.add(country);
  }
  for (const [name, country] of LOOKUP) {
    if (name === "us" || name === "u s") continue;
    if (!rest.includes(` ${name} `)) continue;
    found.add(country);
    // "New Mexico City" must not also match a shorter name inside a longer one already used.
    rest = rest.replaceAll(` ${name} `, " | ");
  }
  return [...found];
}

/** The one country a text is about, or `null` when it names none or several. */
export function countryIn(text: string): string | null {
  const found = countriesIn(text);
  return found.length === 1 ? (found[0] ?? null) : null;
}
