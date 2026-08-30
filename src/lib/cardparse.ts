import { sanitizeIdentified, type IdentifiedCard } from "./identify";
import { normalizeText } from "./normalize";

/**
 * Rules-based parser for OCR text read off a Hot Wheels card. No AI, no
 * tokens: the printed layout of a card is predictable enough that regexes
 * and keyword lists recover the key fields (model name, series, numbers,
 * year, make). Results prefill the Add form and are confirmed by the user.
 */

/** Known Hot Wheels series (extend freely — matching is normalised). */
const SERIES = [
  "HW J-Imports",
  "HW Turbo",
  "HW Exotics",
  "HW Hatchbacks",
  "HW Modified",
  "HW Speed Graphics",
  "HW Vintage",
  "HW Roadsters",
  "HW Dream Garage",
  "HW City Works",
  "HW Rescue",
  "HW Metro",
  "HW Art Cars",
  "HW Race Day",
  "HW Rally",
  "HW Hot Trucks",
  "HW Screen Time",
  "HW Green Speed",
  "HW Drift",
  "HW Flames",
  "HW Contoured",
  "HW Celebration Racers",
  "HW Wagons",
  "HW Compact Kings",
  "HW Slammed",
  "HW The '80s",
  "HW The '90s",
  "HW Turbo Time",
  "Muscle Mania",
  "Then and Now",
  "Factory Fresh",
  "Retro Racers",
  "Experimotors",
  "Street Beasts",
  "X-Raycers",
  "Baja Blazers",
  "Track Stars",
  "Nightburnerz",
  "Rod Squad",
  "Tooned",
  "Fast Foodie",
  "Super Chromes",
  "Mud Studs",
  "Dino Riders",
  // Premium lines
  "Car Culture",
  "Boulevard",
  "Fast & Furious",
  "Team Transport",
  "Pop Culture",
  "Vintage Racing Club",
  "Real Riders",
] as const;

const PREMIUM_SERIES = new Set(
  [
    "Car Culture",
    "Boulevard",
    "Fast & Furious",
    "Team Transport",
    "Pop Culture",
    "Vintage Racing Club",
    "Real Riders",
  ].map((s) => normalizeText(s)),
);

/** Vehicle makes commonly seen on Hot Wheels cards (normalised keyword → canonical). */
const MAKES: Array<[string, string]> = [
  ["nissan", "Nissan"],
  ["datsun", "Datsun"],
  ["toyota", "Toyota"],
  ["honda", "Honda"],
  ["mazda", "Mazda"],
  ["mitsubishi", "Mitsubishi"],
  ["subaru", "Subaru"],
  ["suzuki", "Suzuki"],
  ["ford", "Ford"],
  ["chevrolet", "Chevrolet"],
  ["chevy", "Chevrolet"],
  ["dodge", "Dodge"],
  ["plymouth", "Plymouth"],
  ["pontiac", "Pontiac"],
  ["buick", "Buick"],
  ["cadillac", "Cadillac"],
  ["oldsmobile", "Oldsmobile"],
  ["jeep", "Jeep"],
  ["tesla", "Tesla"],
  ["porsche", "Porsche"],
  ["volkswagen", "Volkswagen"],
  ["audi", "Audi"],
  ["bmw", "BMW"],
  ["mercedes", "Mercedes-Benz"],
  ["lamborghini", "Lamborghini"],
  ["ferrari", "Ferrari"],
  ["maserati", "Maserati"],
  ["alfa", "Alfa Romeo"],
  ["fiat", "Fiat"],
  ["mclaren", "McLaren"],
  ["aston", "Aston Martin"],
  ["jaguar", "Jaguar"],
  ["lotus", "Lotus"],
  ["mini", "MINI"],
  ["land rover", "Land Rover"],
  ["renault", "Renault"],
  ["peugeot", "Peugeot"],
  ["citroen", "Citroën"],
  ["volvo", "Volvo"],
  ["koenigsegg", "Koenigsegg"],
  ["pagani", "Pagani"],
  ["bugatti", "Bugatti"],
  ["holden", "Holden"],
  ["acura", "Acura"],
  ["lexus", "Lexus"],
  ["infiniti", "Infiniti"],
  ["hyundai", "Hyundai"],
  ["kia", "Kia"],
];

/** Lines that are card boilerplate, never the model name. */
const NOISE = [
  "hot wheels",
  "mattel",
  "made in",
  "warning",
  "choking",
  "hazard",
  "small parts",
  "not for children",
  "keep this address",
  "batteries",
  "el segundo",
  "malaysia",
  "thailand",
  "instant win",
  "collect them all",
  "scan for more",
  "new for",
  "guaranteed for",
  "lifetime",
  "warranty",
  "see back",
  "not the same",
  "without the flame",
  "www",
  "com",
];

function isNoise(line: string): boolean {
  const norm = normalizeText(line);
  if (!norm) return true;
  return NOISE.some((n) => norm.includes(n));
}

function cleanModelLine(line: string): string {
  let s = line
    .replace(/[|_~=*«»®©™[\]{}<>]/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9')]+$/g, "");

  let tokens = s.split(" ").filter(Boolean);
  const mostlyUppercase = (parts: string[]) => {
    const joined = parts.join("");
    const letters = joined.replace(/[^A-Za-z]/g, "");
    return (
      letters.length > 0 &&
      letters.replace(/[a-z]/g, "").length / letters.length > 0.7
    );
  };
  // Leading debris: stray numbers/fractions ("25 NISSAN SILVIA") and, on a
  // mostly-uppercase line, lowercase words bleeding in ("for '96 NISSAN…").
  while (
    tokens.length > 1 &&
    (/^[0-9]{1,3}([/\\][0-9]+)?\+?$/.test(tokens[0]) ||
      (mostlyUppercase(tokens.slice(1)) && /^[a-z]+[\])]?$/.test(tokens[0])))
  ) {
    tokens = tokens.slice(1);
  }
  // Trailing debris: short lowercase tokens on an uppercase line
  // ("SILVIA (S13) z") and lone single digits ("TYPE X 3" from the 3+ age
  // mark — multi-digit endings like "SS 396" are kept).
  while (
    tokens.length > 1 &&
    ((mostlyUppercase(tokens.slice(0, -1)) &&
      /^[a-z]{1,2}$/.test(tokens[tokens.length - 1])) ||
      /^\d\+?$/.test(tokens[tokens.length - 1]))
  ) {
    tokens = tokens.slice(0, -1);
  }
  s = tokens.join(" ");

  // Parenthetical chassis codes are letters+digits (S13, R32, A80…); an
  // all-digit code starting with 5 is almost always a misread S.
  s = s.replace(/\(5(\d{2})\)/g, "(S$1)");
  // A word-initial T followed by 2+ digits is a misread 1 ("T80SX" → 180SX).
  s = s.replace(/\bT(\d{2,})/g, "1$1");
  return s;
}

export function parseCardText(rawText: string): IdentifiedCard {
  const text = rawText ?? "";
  const norm = normalizeText(text);
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 1);

  // --- numbers -------------------------------------------------------------
  // Mainline number, e.g. "84/250" (denominator 200-300 across years)
  const mainlineMatch = text.match(/\b(\d{1,3})\s*[/\\]\s*(2[0-9]{2}|300)\b/);
  const mainline_number = mainlineMatch
    ? `${Number.parseInt(mainlineMatch[1], 10)}/${mainlineMatch[2]}`
    : null;

  // Series number, e.g. "4/10" (small denominator, not the mainline match)
  let series_number: string | null = null;
  for (const m of text.matchAll(/\b(\d{1,2})\s*[/\\]\s*(\d{1,2})\b/g)) {
    const num = Number.parseInt(m[1], 10);
    const den = Number.parseInt(m[2], 10);
    if (den >= 2 && den <= 20 && num >= 1 && num <= den) {
      series_number = `${num}/${den}`;
      break;
    }
  }

  // Collector number, e.g. "#084"
  const collectorMatch = text.match(/#\s*(\d{1,3})\b/);
  const collector_number = collectorMatch ? collectorMatch[1] : null;

  // Year: the "NEW FOR 20xx" badge names the release year outright; else
  // the © line; else any standalone 20xx.
  let release_year: number | null = null;
  const newForMatch = text.match(/new\s*[-–—]*\s*for\s*[-–—]*\s*(20\d{2})/i);
  const copyrightMatch = text.match(/[©(][cC©]?[)\s]*((?:19|20)\d{2})/);
  if (newForMatch) {
    release_year = Number.parseInt(newForMatch[1], 10);
  } else if (copyrightMatch) {
    release_year = Number.parseInt(copyrightMatch[1], 10);
  } else {
    const yearMatch = text.match(/\b(20[0-4]\d)\b/);
    if (yearMatch) release_year = Number.parseInt(yearMatch[1], 10);
  }

  // --- series --------------------------------------------------------------
  let series_name: string | null = null;
  for (const s of SERIES) {
    if (norm.includes(normalizeText(s))) {
      series_name = s;
      break;
    }
  }

  // --- manufacturer --------------------------------------------------------
  let manufacturer: string | null = null;
  for (const [keyword, canonical] of MAKES) {
    // Word-boundary match on the normalised text ("mini" shouldn't hit "aluminium")
    if (new RegExp(`\\b${keyword}\\b`).test(norm)) {
      manufacturer = canonical;
      break;
    }
  }

  // --- model name ----------------------------------------------------------
  // Best candidate: a non-noise line containing the make; fallback: the
  // longest mostly-alphabetic non-noise line.
  let model_name: string | null = null;
  if (manufacturer) {
    const makeNorm = MAKES.find(([, c]) => c === manufacturer)![0];
    const candidates = lines.filter(
      (l) =>
        !isNoise(l) &&
        new RegExp(`\\b${makeNorm}\\b`).test(normalizeText(l)),
    );
    if (candidates.length > 0) {
      model_name = cleanModelLine(
        candidates.sort((a, b) => b.length - a.length)[0],
      );
    }
  }
  if (!model_name) {
    const candidates = lines
      .filter((l) => !isNoise(l))
      .map((l) => cleanModelLine(l))
      .filter((l) => {
        const letters = (l.match(/[A-Za-z]/g) ?? []).length;
        return l.length >= 5 && letters >= 4 && letters / l.length > 0.5;
      })
      // Skip lines that are just the series name
      .filter((l) => !series_name || normalizeText(l) !== normalizeText(series_name));
    if (candidates.length > 0) {
      model_name = candidates.sort((a, b) => b.length - a.length)[0];
    }
  }

  // --- flags & confidence --------------------------------------------------
  const flags: Record<string, boolean> = {};
  if (mainline_number) flags.is_mainline = true;
  if (series_name && PREMIUM_SERIES.has(normalizeText(series_name))) {
    flags.is_premium = true;
  }

  const found = [
    model_name,
    series_name,
    mainline_number ?? series_number ?? collector_number,
    release_year,
  ].filter(Boolean).length;
  const confidence: IdentifiedCard["confidence"] =
    found >= 3 ? "high" : found === 2 ? "medium" : "low";

  return sanitizeIdentified({
    model_name,
    manufacturer,
    release_year,
    series_name,
    collector_number,
    series_number,
    mainline_number,
    colour: null, // colour isn't printed on the card — needs eyes (or AI)
    category: null,
    flags,
    confidence,
  });
}
