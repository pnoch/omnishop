// Coarse destination import estimate: VAT/GST plus a category duty rate. This
// is an ESTIMATE for ranking and expectation-setting, not a customs quote.
// Rates are curated, not authoritative; refine with real user feedback.

const COUNTRY_VAT: Record<string, number> = {
  TH: 0.07,
  SG: 0.09,
  MY: 0.1,
  AU: 0.1,
  NZ: 0.15,
  JP: 0.1,
  KR: 0.1,
  IN: 0.18,
  HK: 0,
  PH: 0.12,
  ID: 0.11,
  VN: 0.1,
  TW: 0.05,
  CN: 0.13,
  PK: 0.18,
  BD: 0.15,
  LK: 0.18,
  NP: 0.13,
  KH: 0.1,
  GB: 0.2,
  DE: 0.19,
  FR: 0.2,
  GR: 0.24,
  PL: 0.23,
  CZ: 0.21,
  ES: 0.21,
  IT: 0.22,
  NL: 0.21,
  SE: 0.25,
  NO: 0.25,
  DK: 0.25,
  FI: 0.255,
  IE: 0.23,
  PT: 0.23,
  AT: 0.2,
  BE: 0.21,
  CH: 0.081,
  RO: 0.21,
  HU: 0.27,
  TR: 0.2,
  UA: 0.2,
  RS: 0.2,
  BG: 0.2,
  HR: 0.25,
  SK: 0.23,
  SI: 0.22,
  LT: 0.21,
  LV: 0.21,
  EE: 0.22,
  US: 0,
  CA: 0.13,
  MX: 0.16,
  AE: 0.05,
  SA: 0.15,
  IL: 0.18,
  QA: 0,
  KW: 0,
  ZA: 0.15,
  EG: 0.14,
  KE: 0.16,
  NG: 0.075,
};

// Category → duty rate. Networking/electronics are commonly low or zero under
// ITA; a coarse default covers the rest.
const CATEGORY_DUTY: Record<string, number> = {
  "Networking Switch": 0,
  Router: 0,
  "Single-Board Computer": 0,
  Storage: 0,
  "Network Card": 0,
  "Network Gateway": 0,
  "Wireless Bridge": 0,
  UPS: 0,
  Cooling: 0,
  default: 0.05,
};

export interface ImportEstimate {
  vatRate: number;
  dutyRate: number;
}

export function estimateImportDuty(
  _price: number,
  category: string,
  countryCode: string,
): ImportEstimate | null {
  if (!Object.prototype.hasOwnProperty.call(COUNTRY_VAT, countryCode)) {
    return null;
  }
  const vatRate = COUNTRY_VAT[countryCode]!;
  const dutyRate = Object.prototype.hasOwnProperty.call(CATEGORY_DUTY, category)
    ? CATEGORY_DUTY[category]!
    : CATEGORY_DUTY.default!;
  return { vatRate, dutyRate };
}
