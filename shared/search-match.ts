const tokenAliases: Record<string, string> = {
  earbud: "earbud",
  earbuds: "earbud",
  earphone: "earbud",
  earphones: "earbud",
  laptop: "laptop",
  laptops: "laptop",
  notebook: "laptop",
  notebooks: "laptop",
  mic: "microphone",
  mics: "microphone",
  microphone: "microphone",
  microphones: "microphone",
};

const unitPatterns: [RegExp, string][] = [
  [/\busb[\s-]*c\b/gi, "usbc"],
  [/\bgraphics\s+cards?\b/gi, "gpu"],
  [/\bvideo\s+cards?\b/gi, "gpu"],
  [/\buninterruptible\s+power\s+suppl(?:y|ies)\b/gi, "ups"],
  [/\bpower[\s-]*banks?\b/gi, "powerbank"],
  [/\b(?:long|good|great|large|big)\s+battery(?:\s+life)?\b/gi, "battery"],
  [/\bcoffee\s+mills?\b/gi, "coffee grinder"],
  [/\bwi[\s-]?fi(?:\s*(\d+e?))?\b/gi, "wifi$1"],
  [
    /\b(?:quiet|noise[\s-]*blocking|noise[\s-]*cancel(?:l)?(?:ing|ation)?|active noise cancel(?:l)?ing|anc|cancel(?:s)? noise|block(?:s)? noise)\b/gi,
    "noisecancelling",
  ],
  [/\bcharging\b/gi, "charger"],
  [/\bpresses\b/gi, "press"],
  [/\b(\d+(?:\.\d+)?)[\s-]*(?:inch(?:es)?|in)\b/gi, "$1in"],
  [/\b(\d+(?:\.\d+)?)\s*(?:gigabytes?|gb)\b/gi, "$1gb"],
  [/\b(\d+(?:\.\d+)?)\s*(?:terabytes?|tb)\b/gi, "$1tb"],
  [/\b(\d+(?:\.\d+)?)\s*(?:megabytes?|mb)\b/gi, "$1mb"],
  [/\b(\d+(?:\.\d+)?)\s*(?:milliamp[\s-]*hours?|mah)\b/gi, "$1mah"],
  [/\b(\d+(?:\.\d+)?)\s*(?:gigahertz|ghz)\b/gi, "$1ghz"],
  [/\b(\d+(?:\.\d+)?)\s*(?:megahertz|mhz)\b/gi, "$1mhz"],
  [/\b(\d+(?:\.\d+)?)\s*(?:hertz|hz)\b/gi, "$1hz"],
  [/\b(\d+(?:\.\d+)?)\s*(?:watts?|w)\b/gi, "$1w"],
  [/\b(\d+(?:\.\d+)?)\s*(?:volt[\s-]*amps?|va)\b/gi, "$1va"],
  [/\b(\d+(?:\.\d+)?)\s*(?:volts?|v)\b/gi, "$1v"],
  [/\b(\d+(?:\.\d+)?)\s*(?:millimeters?|mm)\b/gi, "$1mm"],
  [/\b(\d+(?:\.\d+)?)\s*(?:centimeters?|cm)\b/gi, "$1cm"],
  [/\b(\d+(?:\.\d+)?)\s*(?:revolutions per minute|rpm)\b/gi, "$1rpm"],
  [/\b(\d+(?:\.\d+)?)\s*(?:tops)\b/gi, "$1tops"],
  [/\b(\d+(?:\.\d+)?)\s*(?:megabits per second|mbps)\b/gi, "$1mbps"],
  [/\b(\d+(?:\.\d+)?)\s*gbase(?:-?t)?\b/gi, "$1g"],
  [/\b(\d+(?:\.\d+)?)\s*(?:gigabits?|gbps|gbe|g)\b/gi, "$1g"],
];

export function normalizeSearchText(value: string) {
  let text = value.normalize("NFKC").toLowerCase();
  for (const [pattern, replacement] of unitPatterns)
    text = text.replace(pattern, replacement);
  text = text
    .replace(/\b(\d+) (sfp\+) ports?\b/g, "$1port $2")
    .replace(/\b(\d+)(?:[ -]?ports?\b|x\b)/g, "$1port")
    .replace(/\b(\d+) (?=\d+g\b)/g, "$1port ");
  return text;
}

export function searchTokens(value: string) {
  return (
    normalizeSearchText(value)
      .match(/(?:[\p{L}\p{N}]+(?:\.[\p{L}\p{N}]+)*)\+*/gu)
      ?.map((token) => tokenAliases[token] ?? token) ?? []
  );
}

export function nearToken(a: string, b: string): boolean {
  const longest = Math.max(a.length, b.length);
  if (longest < 4 || Math.abs(a.length - b.length) > (longest >= 8 ? 2 : 1))
    return false;
  const limit = longest >= 8 ? 2 : 1;
  let prev2 = Array.from({ length: b.length + 1 }, (_, i) => i);
  let prev = [...prev2];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        value = Math.min(value, prev2[j - 2] + 1);
      row.push(value);
    }
    prev2 = prev;
    prev = row;
  }
  return prev[b.length] <= limit;
}

export function tokenPrefixAllowed(token: string) {
  return (
    token.length >= 3 &&
    !/^(?:wifi\d+|\d+g|\d+port|\d+(?:\.\d+)?|\d+(?:\.\d+)?[a-z]|sfp\+?)$/.test(
      token,
    )
  );
}

export function tokenMatchesField(
  token: string,
  field: string,
  allowPrefix = true,
): boolean {
  if (field === token) return true;
  if (allowPrefix && tokenPrefixAllowed(token) && field.startsWith(token))
    return true;
  return !/\d/.test(token) && !/\d/.test(field) && nearToken(token, field);
}

export function tokenMatchesAny(
  token: string,
  fields: string[],
  allowPrefix = true,
) {
  return fields.some((field) =>
    tokenMatchesField(token, field, allowPrefix),
  );
}

function codeBoundary(value: string, index: number) {
  const char = value[index];
  return !char || !/[a-z0-9]/i.test(char);
}

export function matchesPartCode(code: string, value: string) {
  const parts = code.trim().match(/[a-z0-9]+/gi);
  if (!parts?.length) return false;
  const pattern = new RegExp(
    parts
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("[\\s\\-./]*"),
    "gi",
  );
  for (const match of value.matchAll(pattern)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (start > 0) {
      if (!codeBoundary(value, start - 1)) continue;
      if (
        /[-/]/.test(value[start - 1]!) &&
        start > 1 &&
        !codeBoundary(value, start - 2)
      )
        continue;
    }
    if (end < value.length) {
      if (!codeBoundary(value, end)) continue;
      if (
        /[-/]/.test(value[end]!) &&
        end + 1 < value.length &&
        !codeBoundary(value, end + 1)
      )
        continue;
    }
    return true;
  }
  return false;
}
