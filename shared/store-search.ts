import { storePriceRange, webQuery, type WebLink } from "./web-discovery";
import { searchTokens, tokenMatchesAny } from "./search-match";
import { convertPrice } from "./src/currency";

export const storeCategories = [
  "coffee maker",
  "USB-C cable",
  "robot vacuum",
  "power bank",
  "wireless mouse",
  "mechanical keyboard",
  "earbuds",
  "air fryer",
  "USB-C hub",
  "headphones",
  "speaker",
  "docking station",
  "electric kettle",
  "wireless charger",
  "mouse pad",
  "coffee grinder",
  "wireless keyboard",
  "USB-C adapter",
  "french press",
  "drip kettle",
  "pour over",
  "gaming headset",
  "microphone",
  "pressure cooker",
  "cordless vacuum",
  "monitor stand",
  "USB-C charger",
  "coffee scale",
  "food dehydrator",
  "travel mug",
  "air purifier",
  "power station",
  "power strip",
  "portable SSD",
  "monitor",
  "portable monitor",
  "travel router",
  "humidifier",
  "toothbrush",
  "water flosser",
  "blender",
  "dash camera",
  "smartwatch",
] as const;
export type StoreCategory = (typeof storeCategories)[number];

export const storeModelIds = [
  "keychron-k2",
  "keychron-k6",
  "keychron-k8",
  "keychron-q1",
  "keychron-q3",
  "keychron-q6",
  "keychron-v1",
  "keychron-v3",
  "keychron-v6",
  "keychron-m3",
  "fellow-stagg-ekg",
  "fellow-aiden",
  "fellow-ode",
  "fellow-opus",
  "hario-v60",
  "cosori-turboblaze",
  "roborock-q7",
  "roborock-s8",
  "roborock-qrevo",
  "jlab-go-air",
  "jlab-epic-air",
  "jlab-jbuds",
  "jlab-jbuddies",
  "jlab-rewind",
  "baseus-picogo",
  "satechi-snap-hub",
  "spigen-ef323mq",
  "keychron-k1",
  "keychron-k3",
  "keychron-k4",
  "keychron-k5",
  "keychron-k10",
  "keychron-k12",
  "keychron-k13",
  "keychron-q2",
  "keychron-q4",
  "keychron-q5",
  "keychron-m2",
  "keychron-m4",
  "keychron-m6",
  "fellow-clara",
  "jlab-jbuds-lux-anc",
  "jlab-epic-air-sport-anc",
  "jlab-studio-pro-anc",
  "jlab-go-pop-anc",
  "roborock-saros-10",
  "ugreen-nexode-65w",
  "ugreen-revodok-105",
  "ugreen-magflow",
  "tribit-stormbox-blast-2",
  "tribit-stormbox-lava",
  "tribit-xsound-go",
  "melgeek-o2",
  "fellow-carter",
  "keychron-j2",
  "keychron-g6",
  "levoit-eleva-300x",
  "levoit-core-300s",
  "levoit-vital-200s",
  "ecoflow-river-2-pro",
  "jackery-explorer-1000-v2",
  "gl-inet-beryl-ax",
  "sabrent-rocket-nano",
  "arzopa-z1fc",
  "blendtec-total-blender",
  "instantpot-duo-6qt",
  "instantpot-vortex-6qt",
  "kospet-tank-t3",
  "viofo-a119m-pro",
  "burst-pro-2-toothbrush",
  "levoit-oasimist",
  "soundcore-q30",
  "soundcore-liberty-4-nc",
] as const;
export type StoreModelId = (typeof storeModelIds)[number];

export type StoreModelDefinition = {
  terms: readonly string[];
  category: StoreCategory;
  host: string;
  query: string;
};

export const storeModels: Record<StoreModelId, StoreModelDefinition> = {
  "keychron-k2": {
    terms: ["keychron k2"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron K2",
  },
  "keychron-k6": {
    terms: ["keychron k6"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron K6",
  },
  "keychron-k8": {
    terms: ["keychron k8"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron K8",
  },
  "keychron-q1": {
    terms: ["keychron q1"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron Q1",
  },
  "keychron-q3": {
    terms: ["keychron q3"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron Q3",
  },
  "keychron-q6": {
    terms: ["keychron q6"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron Q6",
  },
  "keychron-v1": {
    terms: ["keychron v1"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron V1",
  },
  "keychron-v3": {
    terms: ["keychron v3"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron V3",
  },
  "keychron-v6": {
    terms: ["keychron v6"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron V6",
  },
  "keychron-m3": {
    terms: ["keychron m3"],
    category: "wireless mouse",
    host: "www.keychron.com",
    query: "Keychron M3",
  },
  "fellow-stagg-ekg": {
    terms: ["fellow stagg ekg", "stagg ekg"],
    category: "electric kettle",
    host: "fellowproducts.com",
    query: "Stagg EKG",
  },
  "fellow-aiden": {
    terms: ["fellow aiden", "aiden precision coffee maker"],
    category: "coffee maker",
    host: "fellowproducts.com",
    query: "Aiden Precision Coffee Maker",
  },
  "fellow-ode": {
    terms: ["fellow ode", "ode brew grinder", "ode grinder"],
    category: "coffee grinder",
    host: "fellowproducts.com",
    query: "Ode Brew Grinder",
  },
  "fellow-opus": {
    terms: ["fellow opus", "opus grinder", "opus 2 grinder"],
    category: "coffee grinder",
    host: "fellowproducts.com",
    query: "Opus Grinder",
  },
  "hario-v60": {
    terms: ["hario v60", "v60 dripper"],
    category: "pour over",
    host: "www.hario-usa.com",
    query: "V60 Pour Over",
  },
  "cosori-turboblaze": {
    terms: ["cosori turboblaze", "turboblaze air fryer"],
    category: "air fryer",
    host: "cosori.com",
    query: "TurboBlaze Air Fryer",
  },
  "roborock-q7": {
    terms: ["roborock q7"],
    category: "robot vacuum",
    host: "us.roborock.com",
    query: "Roborock Q7",
  },
  "roborock-s8": {
    terms: ["roborock s8"],
    category: "robot vacuum",
    host: "us.roborock.com",
    query: "Roborock S8",
  },
  "roborock-qrevo": {
    terms: ["roborock qrevo"],
    category: "robot vacuum",
    host: "us.roborock.com",
    query: "Roborock Qrevo",
  },
  "jlab-go-air": {
    terms: ["jlab go air", "go air pop", "go air sport"],
    category: "earbuds",
    host: "www.jlab.com",
    query: "JLab Go Air",
  },
  "jlab-epic-air": {
    terms: ["jlab epic air", "epic air anc"],
    category: "earbuds",
    host: "www.jlab.com",
    query: "JLab Epic Air",
  },
  "jlab-jbuds": {
    terms: ["jlab jbuds", "jbuds mini", "jbuds anc"],
    category: "earbuds",
    host: "www.jlab.com",
    query: "JLab JBuds",
  },
  "jlab-jbuddies": {
    terms: ["jlab jbuddies", "jbuddies"],
    category: "headphones",
    host: "www.jlab.com",
    query: "JLab JBuddies",
  },
  "jlab-rewind": {
    terms: ["jlab rewind"],
    category: "headphones",
    host: "www.jlab.com",
    query: "JLab Rewind",
  },
  "baseus-picogo": {
    terms: ["baseus picogo", "picogo power bank"],
    category: "power bank",
    host: "www.baseus.com",
    query: "Baseus PicoGo Power Bank",
  },
  "satechi-snap-hub": {
    terms: ["satechi snap hub", "satechi usb-c snap hub"],
    category: "USB-C hub",
    host: "satechi.net",
    query: "USB-C Snap Hub",
  },
  "spigen-ef323mq": {
    terms: ["spigen ef323mq", "ef323mq"],
    category: "wireless charger",
    host: "www.spigen.com",
    query: "EF323MQ",
  },
  "keychron-k1": {
    terms: ["keychron k1"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron K1",
  },
  "keychron-k3": {
    terms: ["keychron k3"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron K3",
  },
  "keychron-k4": {
    terms: ["keychron k4"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron K4",
  },
  "keychron-k5": {
    terms: ["keychron k5"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron K5",
  },
  "keychron-k10": {
    terms: ["keychron k10"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron K10",
  },
  "keychron-k12": {
    terms: ["keychron k12"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron K12",
  },
  "keychron-k13": {
    terms: ["keychron k13"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron K13",
  },
  "keychron-q2": {
    terms: ["keychron q2"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron Q2",
  },
  "keychron-q4": {
    terms: ["keychron q4"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron Q4",
  },
  "keychron-q5": {
    terms: ["keychron q5"],
    category: "wireless keyboard",
    host: "www.keychron.com",
    query: "Keychron Q5",
  },
  "keychron-m2": {
    terms: ["keychron m2"],
    category: "wireless mouse",
    host: "www.keychron.com",
    query: "Keychron M2",
  },
  "keychron-m4": {
    terms: ["keychron m4"],
    category: "wireless mouse",
    host: "www.keychron.com",
    query: "Keychron M4",
  },
  "keychron-m6": {
    terms: ["keychron m6"],
    category: "wireless mouse",
    host: "www.keychron.com",
    query: "Keychron M6",
  },
  "fellow-clara": {
    terms: ["fellow clara", "clara french press"],
    category: "french press",
    host: "fellowproducts.com",
    query: "Clara French Press",
  },
  "jlab-jbuds-lux-anc": {
    terms: ["jlab jbuds lux anc", "jbuds lux anc"],
    category: "headphones",
    host: "www.jlab.com",
    query: "JBuds Lux ANC",
  },
  "jlab-epic-air-sport-anc": {
    terms: ["jlab epic air sport anc", "epic air sport anc"],
    category: "earbuds",
    host: "www.jlab.com",
    query: "Epic Air Sport ANC",
  },
  "jlab-studio-pro-anc": {
    terms: ["jlab studio pro anc", "studio pro anc"],
    category: "headphones",
    host: "www.jlab.com",
    query: "Studio Pro ANC",
  },
  "jlab-go-pop-anc": {
    terms: ["jlab go pop anc", "go pop anc"],
    category: "earbuds",
    host: "www.jlab.com",
    query: "Go Pop ANC",
  },
  "roborock-saros-10": {
    terms: ["roborock saros 10", "saros 10"],
    category: "robot vacuum",
    host: "us.roborock.com",
    query: "Roborock Saros 10",
  },
  "ugreen-nexode-65w": {
    terms: ["ugreen nexode 65w", "nexode 65w"],
    category: "USB-C charger",
    host: "www.ugreen.com",
    query: "Nexode 65W",
  },
  "ugreen-revodok-105": {
    terms: ["ugreen revodok 105", "revodok 105"],
    category: "USB-C hub",
    host: "www.ugreen.com",
    query: "Revodok 105",
  },
  "ugreen-magflow": {
    terms: ["ugreen magflow", "magflow"],
    category: "power bank",
    host: "www.ugreen.com",
    query: "MagFlow Power Bank",
  },
  "tribit-stormbox-blast-2": {
    terms: ["tribit stormbox blast 2", "stormbox blast 2"],
    category: "speaker",
    host: "www.tribit.com",
    query: "StormBox Blast 2",
  },
  "tribit-stormbox-lava": {
    terms: ["tribit stormbox lava", "stormbox lava"],
    category: "speaker",
    host: "www.tribit.com",
    query: "StormBox Lava",
  },
  "tribit-xsound-go": {
    terms: ["tribit xsound go", "xsound go"],
    category: "speaker",
    host: "www.tribit.com",
    query: "XSound Go",
  },
  "melgeek-o2": {
    terms: ["melgeek o2", "o2 tri-mode wireless mechanical keyboard"],
    category: "wireless keyboard",
    host: "www.melgeek.com",
    query: "MelGeek O2",
  },
  "fellow-carter": {
    terms: ["fellow carter", "carter carry travel mug", "carter travel mug"],
    category: "travel mug",
    host: "fellowproducts.com",
    query: "Carter Carry Travel Mug",
  },
  "keychron-j2": {
    terms: ["keychron j2"],
    category: "wireless keyboard",
    host: "keychron.com.au",
    query: "Keychron J2",
  },
  "keychron-g6": {
    terms: ["keychron g6"],
    category: "wireless mouse",
    host: "keychron.com.au",
    query: "Keychron G6",
  },
  "levoit-eleva-300x": {
    terms: ["levoit eleva 300x", "eleva 300x"],
    category: "air purifier",
    host: "levoit.com",
    query: "Eleva 300X",
  },
  "levoit-core-300s": {
    terms: ["levoit core 300s", "core 300s"],
    category: "air purifier",
    host: "levoit.com",
    query: "Core 300S",
  },
  "levoit-vital-200s": {
    terms: ["levoit vital 200s", "vital 200s"],
    category: "air purifier",
    host: "levoit.com",
    query: "Vital 200S",
  },
  "ecoflow-river-2-pro": {
    terms: ["ecoflow river 2 pro", "river 2 pro"],
    category: "power station",
    host: "us.ecoflow.com",
    query: "RIVER 2 Pro",
  },
  "jackery-explorer-1000-v2": {
    terms: ["jackery explorer 1000 v2", "explorer 1000 v2"],
    category: "power station",
    host: "www.jackery.com",
    query: "Explorer 1000 v2",
  },
  "gl-inet-beryl-ax": {
    terms: ["gl inet beryl ax", "beryl ax", "gl-mt3000"],
    category: "travel router",
    host: "www.gl-inet.com",
    query: "Beryl AX",
  },
  "sabrent-rocket-nano": {
    terms: ["sabrent rocket nano", "rocket nano"],
    category: "portable SSD",
    host: "sabrent.com",
    query: "Rocket nano",
  },
  "arzopa-z1fc": {
    terms: ["arzopa z1fc", "z1fc"],
    category: "portable monitor",
    host: "www.arzopa.com",
    query: "Z1FC",
  },
  "blendtec-total-blender": {
    terms: ["blendtec total blender", "total blender"],
    category: "blender",
    host: "www.blendtec.com",
    query: "Total Blender",
  },
  "instantpot-duo-6qt": {
    terms: ["instant pot duo 6qt", "duo 6qt"],
    category: "pressure cooker",
    host: "instantpot.com",
    query: "Duo 6QT",
  },
  "instantpot-vortex-6qt": {
    terms: ["instant pot vortex 6qt", "vortex 6qt"],
    category: "air fryer",
    host: "instantpot.com",
    query: "Vortex 6QT",
  },
  "kospet-tank-t3": {
    terms: ["kospet tank t3", "tank t3"],
    category: "smartwatch",
    host: "kospet.com",
    query: "TANK T3",
  },
  "viofo-a119m-pro": {
    terms: ["viofo a119m pro", "a119m pro"],
    category: "dash camera",
    host: "www.viofo.com",
    query: "A119M Pro",
  },
  "burst-pro-2-toothbrush": {
    terms: ["burst pro 2.0 sonic toothbrush", "pro 2.0 sonic toothbrush"],
    category: "toothbrush",
    host: "burstoralcare.com",
    query: "Pro 2.0 Sonic Toothbrush",
  },
  "levoit-oasimist": {
    terms: ["levoit oasimist", "oasimist"],
    category: "humidifier",
    host: "levoit.com",
    query: "OasisMist",
  },
  "soundcore-q30": {
    terms: ["soundcore q30", "q30"],
    category: "headphones",
    host: "us.soundcore.com",
    query: "Q30",
  },
  "soundcore-liberty-4-nc": {
    terms: ["soundcore liberty 4 nc", "liberty 4 nc"],
    category: "earbuds",
    host: "us.soundcore.com",
    query: "Liberty 4 NC",
  },
};

export const storeHosts: Record<StoreCategory, string[]> = {
  "coffee maker": ["www.hario-usa.com", "fellowproducts.com", "www.hario.co.uk"],
  "USB-C cable": [
    "www.baseus.com",
    "satechi.net",
    "www.nativeunion.com",
    "www.ugreen.com",
    "eu.baseus.com",
    "ugreen.com.sg",
    "spigen.com.sg",
  ],
  "power bank": [
    "www.baseus.com",
    "www.nativeunion.com",
    "www.ugreen.com",
    "uk.baseus.com",
    "eu.baseus.com",
    "baseus.com.au",
    "ugreen.com.sg",
  ],
  "robot vacuum": ["us.roborock.com", "uk.roborock.com", "ca.roborock.com"],
  "wireless mouse": [
    "www.keychron.com",
    "satechi.net",
    "www.keychron.uk",
    "keychron.com.au",
  ],
  "mechanical keyboard": [
    "www.keychron.com",
    "www.melgeek.com",
    "www.keychron.uk",
    "keychron.com.au",
  ],
  earbuds: [
    "www.jlab.com",
    "us.soundcore.com",
    "uk.soundcore.com",
    "ca.soundcore.com",
    "eu.soundcore.com",
    "au.soundcore.com",
  ],
  "air fryer": ["cosori.com", "instantpot.com"],
  "USB-C hub": [
    "satechi.net",
    "www.baseus.com",
    "www.ugreen.com",
    "uk.baseus.com",
    "eu.baseus.com",
    "baseus.com.au",
    "ugreen.com.sg",
  ],
  headphones: [
    "www.jlab.com",
    "us.soundcore.com",
    "uk.soundcore.com",
    "ca.soundcore.com",
    "eu.soundcore.com",
  ],
  speaker: [
    "www.tribit.com",
    "www.jlab.com",
    "us.soundcore.com",
    "uk.soundcore.com",
    "ca.soundcore.com",
    "eu.soundcore.com",
    "au.soundcore.com",
  ],
  "docking station": [
    "www.baseus.com",
    "satechi.net",
    "www.ugreen.com",
    "uk.baseus.com",
    "eu.baseus.com",
    "baseus.com.au",
    "ugreen.com.sg",
  ],
  "electric kettle": [
    "fellowproducts.com",
    "cosori.com",
    "www.hario-usa.com",
    "www.hario.co.uk",
  ],
  "wireless charger": [
    "www.nativeunion.com",
    "satechi.net",
    "www.spigen.com",
    "www.ugreen.com",
    "uk.baseus.com",
    "eu.baseus.com",
    "baseus.com.au",
    "ugreen.com.sg",
  ],
  "mouse pad": ["www.keychron.com"],
  "coffee grinder": [
    "fellowproducts.com",
    "www.hario-usa.com",
    "www.hario.co.uk",
  ],
  "wireless keyboard": [
    "www.keychron.com",
    "satechi.net",
    "www.melgeek.com",
    "www.keychron.uk",
    "keychron.com.au",
  ],
  "USB-C adapter": ["satechi.net", "baseus.com.au", "ugreen.com.sg"],
  "french press": ["fellowproducts.com"],
  "drip kettle": ["www.hario-usa.com", "www.hario.co.uk"],
  "pour over": ["www.hario-usa.com", "fellowproducts.com", "www.hario.co.uk"],
  "gaming headset": ["www.jlab.com"],
  microphone: ["www.jlab.com"],
  "pressure cooker": ["cosori.com", "instantpot.com"],
  "cordless vacuum": ["us.roborock.com"],
  "monitor stand": ["satechi.net"],
  "USB-C charger": [
    "www.baseus.com",
    "satechi.net",
    "www.nativeunion.com",
    "www.spigen.com",
    "www.ugreen.com",
    "ugreen.com.sg",
    "spigen.com.sg",
  ],
  "coffee scale": ["www.hario-usa.com", "www.hario.co.uk"],
  "food dehydrator": ["cosori.com"],
  "travel mug": ["fellowproducts.com"],
  "air purifier": ["levoit.com", "levoit.co.uk", "levoit.ca"],
  "power station": [
    "us.ecoflow.com",
    "ca.ecoflow.com",
    "uk.ecoflow.com",
    "eu.ecoflow.com",
    "au.ecoflow.com",
    "www.jackery.com",
    "ca.jackery.com",
    "au.jackery.com",
  ],
  "power strip": ["www.baseus.com", "baseus.com.au", "ugreen.com.sg"],
  "portable SSD": ["sabrent.com"],
  monitor: ["www.arzopa.com", "ca.arzopa.com"],
  "portable monitor": ["www.arzopa.com", "ca.arzopa.com"],
  "travel router": ["www.gl-inet.com"],
  humidifier: ["levoit.com", "levoit.co.uk", "levoit.ca"],
  toothbrush: ["burstoralcare.com"],
  "water flosser": ["burstoralcare.com"],
  blender: ["www.blendtec.com"],
  "dash camera": ["www.viofo.com"],
  smartwatch: ["kospet.com"],
};

const categoryHostQueries: Partial<
  Record<StoreCategory, Record<string, string>>
> = {
  "power strip": {
    "www.baseus.com": "powerstrip",
    "baseus.com.au": "powerstrip",
  },
};

export function storeCategoryQuery(category: StoreCategory, host: string) {
  return categoryHostQueries[category]?.[host] ?? category;
}

const multiPartSuffixes = new Set([
  "co.uk",
  "org.uk",
  "com.au",
  "co.nz",
  "co.jp",
  "com.sg",
  "com.my",
  "com.hk",
  "co.kr",
  "co.th",
  "com.tw",
]);

const suffixRegions: Record<string, string> = {
  "co.uk": "uk",
  "org.uk": "uk",
  "com.au": "au",
  "co.nz": "nz",
  "co.jp": "jp",
  "com.sg": "sg",
  "com.my": "my",
  "com.hk": "hk",
  "co.kr": "kr",
  "co.th": "th",
  "com.tw": "tw",
};

export function storeHostVendor(host: string) {
  const normalized = host.toLowerCase();
  const parts = normalized.split(".");
  const lastTwo = parts.slice(-2).join(".");
  const base =
    parts[multiPartSuffixes.has(lastTwo) ? parts.length - 3 : parts.length - 2] ??
    "";
  if (normalized === "us.roborock.com") return base;
  const suffixRegion = suffixRegions[lastTwo];
  if (suffixRegion) return `${base}-${suffixRegion}`;
  if (parts.at(-1) === "uk") return `${base}-uk`;
  if (parts.at(-1) === "ca") return `${base}-ca`;
  if (parts[0] === "uk") return `${base}-uk`;
  if (parts[0] === "eu") return `${base}-eu`;
  if (parts[0] === "ca") return `${base}-ca`;
  if (parts[0] === "au") return `${base}-au`;
  if (parts[0] === "us") return `${base}-us`;
  return base;
}

export function storeHostMeta(host: string) {
  if (
    host.endsWith(".co.uk") ||
    host.endsWith(".uk") ||
    host.startsWith("uk.")
  )
    return {
      country: "United Kingdom",
      countryCode: "GB",
      region: "Europe",
      currency: "GBP",
    };
  if (host.startsWith("eu."))
    return {
      country: "Europe",
      countryCode: "EU",
      region: "Europe",
      currency: "EUR",
    };
  if (host.startsWith("ca.") || host.endsWith(".ca"))
    return {
      country: "Canada",
      countryCode: "CA",
      region: "North America",
      currency: "CAD",
    };
  if (host.startsWith("au.") || host.endsWith(".com.au"))
    return {
      country: "Australia",
      countryCode: "AU",
      region: "Asia-Pacific",
      currency: "AUD",
    };
  if (host.endsWith(".com.sg"))
    return {
      country: "Singapore",
      countryCode: "SG",
      region: "Asia-Pacific",
      currency: "SGD",
    };
  return {
    country: "United States",
    countryCode: "US",
    region: "North America",
    currency: "USD",
  };
}

export const storeSources = storeCategories.flatMap((category) =>
  storeHosts[category].map((host) => {
    const distributorId = `retail-${storeHostVendor(host)}`;
    return {
      host,
      category,
      distributorId,
      ...storeHostMeta(host),
      prefix: `${distributorId}-${category.toLowerCase().replaceAll(" ", "-")}-`,
    };
  }),
);

export type StoreIdentity = {
  source: (typeof storeSources)[number];
  productId: string;
  variantId?: string;
};

const storeNumber = /^[1-9]\d{0,15}$/;

function safeStoreNumber(value: string) {
  return storeNumber.test(value) && Number.isSafeInteger(Number(value));
}

export function storeIdentity(key: string): StoreIdentity | undefined {
  const source = storeSources.find((s) => key.startsWith(s.prefix));
  if (!source) return;
  const match = /^([1-9]\d{0,15})(?:-v([1-9]\d{0,15}))?$/.exec(
    key.slice(source.prefix.length),
  );
  if (
    !match ||
    !safeStoreNumber(match[1]!) ||
    (match[2] && !safeStoreNumber(match[2]))
  )
    return;
  return {
    source,
    productId: match[1]!,
    ...(match[2] ? { variantId: match[2] } : {}),
  };
}

export function storeSource(key: string) {
  return storeIdentity(key)?.source;
}

export function storeVariantKey(key: string, variantId: string) {
  const identity = storeIdentity(key);
  if (!identity || identity.variantId || !safeStoreNumber(variantId))
    return;
  return `${key}-v${variantId}`;
}

function tokens(text: string): string[] {
  return searchTokens(
    text
      .replace(/\b(maker|cable|vacuum|bank|keyboard|earbud|fryer|hub|headphone|station|kettle|charger|pad|grinder|adapter|press|headset|microphone|cooker|stand|monitor|strip)s\b/gi, "$1")
      .replace(/\b(burr|brew)\s+grinder\b/gi, "$1 coffee grinder")
      .replace(/\bpowerstrip\b/gi, "power strip")
      .replace(/\b(?:portable|external)\s+ssd\b/gi, "external ssd")
      .replace(/\bdash\s*cam(?:era)?s?\b/gi, "dash camera")
      .replace(/\belectric\s+toothbrushes?\b/gi, "toothbrush")
      .replace(/\bmice\b/gi, "mouse")
      .replace(/\brobotic\b/gi, "robot"),
  );
}

export function matchesStoreCategory(title: string, category: StoreCategory) {
  const words = tokens(title);
  return tokens(category).every((word) =>
    tokenMatchesAny(word, words, false),
  );
}

const storeAccessoryPattern =
  /\b(?:replacement|clips?|filters?|bags?|brushes?|spare|accessories|cases?|covers?|sleeves?|enclosures?|modules?|warranty|sanitizers?|mystery\s+box|charging\s+cords?|tips?|lanyards?|straps?|shower\s*heads?|filtration\s+mesh|press\s+(?:shaft|handle)|agitation\s+stick|refills?|for use with|compatible with)\b/i;
const storeAccessorySuffix =
  /(?:,|\s)(?:removable\s+water\s+tank|water\s+tank|thermal\s+carafe\s*(?:\+|&|and)?\s*lid|carafe\s+lid|lid)\s*$/i;

export function isStoreAccessoryTitle(title: string) {
  return (
    storeAccessoryPattern.test(title) ||
    storeAccessorySuffix.test(title) ||
    /\b(?:tray|rack)\s*$/i.test(title)
  );
}

function storeMatchTitle(row: Pick<WebLink, "host" | "title">) {
  return row.title.replace(
    /\b(?:upgraded?\s+from|replaces?|compatible\s+with|for\s+use\s+with)\b.*$/i,
    " ",
  );
}

function storeBrand(row: Pick<WebLink, "host">) {
  return storeHostVendor(row.host).replace(/products$/, "");
}

function modelWords(row: Pick<WebLink, "host" | "title">) {
  return tokens(`${storeBrand(row)} ${storeMatchTitle(row)}`);
}

function modelSequences(row: Pick<WebLink, "host" | "title">) {
  const brand = storeBrand(row);
  const base = brand.split("-")[0]!;
  const brands = base && base !== brand ? [brand, base] : [brand];
  return brands.map((name) => tokens(`${name} ${storeMatchTitle(row)}`));
}

function includesSequence(words: string[], term: string[]) {
  if (!term.length) return false;
  for (let start = 0; start <= words.length - term.length; start += 1)
    if (
      term.every((word, offset) =>
        tokenMatchesAny(word, [words[start + offset]!]),
      )
    )
      return true;
  return false;
}

type StoreSearchPlan = {
  categories: readonly StoreCategory[];
  models: readonly StoreModelId[];
  words: string[];
  categoryWords: Set<string>;
  extra: string[];
};

function storePlan(
  categories: readonly StoreCategory[],
  models: readonly StoreModelId[],
  words: string[],
): StoreSearchPlan {
  const categoryWords = new Set(categories.flatMap((category) => tokens(category)));
  const modelWords = new Set(
    models.flatMap((id) =>
      storeModels[id].terms.flatMap((term) => tokens(term)),
    ),
  );
  return {
    categories,
    models,
    words,
    categoryWords,
    extra: words.filter(
      (word) => !categoryWords.has(word) && !modelWords.has(word),
    ),
  };
}

function rowMatchesModel(
  row: Pick<WebLink, "host">,
  sequences: string[][],
  modelId: StoreModelId,
  plan: StoreSearchPlan,
) {
  const model = storeModels[modelId];
  if (
    row.host.replace(/^www\./, "") !== model.host.replace(/^www\./, "")
  )
    return false;
  return model.terms.some((term) => {
    const termWords = tokens(term);
    if (!sequences.some((words) => includesSequence(words, termWords)))
      return false;
    const termSet = new Set(termWords);
    const residual = plan.words.filter(
      (word) => !termSet.has(word) && !plan.categoryWords.has(word),
    );
    return residual.every((word) =>
      sequences.some((words) => tokenMatchesAny(word, words)),
    );
  });
}

export function storeCategoriesFor(terms: string): StoreCategory[] {
  if (!webQuery(terms)) return [];
  const words = tokens(terms);
  const matched = storeCategories.filter((category) =>
    tokens(category).every((word) => tokenMatchesAny(word, words, false)),
  );
  return matched
    .filter((category) => {
      const categoryWords = tokens(category);
      return !matched.some((other) => {
        if (other === category) return false;
        const otherWords = tokens(other);
        return (
          otherWords.length > categoryWords.length &&
          categoryWords.every((word) => otherWords.includes(word))
        );
      });
    })
    .slice(0, 3);
}

export function storeModelIdsFor(terms: string): StoreModelId[] {
  if (!webQuery(terms)) return [];
  const words = tokens(terms);
  return storeModelIds.filter((id) =>
    storeModels[id].terms.some((term) =>
      tokens(term).every((word) => words.includes(word)),
    ),
  );
}

export function storeModel(id: StoreModelId) {
  return storeModels[id];
}

export function storeSearchRequest(terms: string) {
  if (!webQuery(terms))
    return { categories: [] as StoreCategory[], models: [] as StoreModelId[] };
  const categories = storeCategoriesFor(terms);
  const models = storeModelIdsFor(terms).filter(
    (id) => !categories.includes(storeModels[id].category),
  );
  return { categories, models };
}

export function storeCategory(terms: string) {
  return storeCategoriesFor(terms)[0];
}

export function storeSearchParams(
  categories: readonly StoreCategory[],
  models: readonly StoreModelId[] = [],
) {
  const unique = [...new Set(categories)].slice(0, 3);
  const uniqueModels = [...new Set(models)]
    .filter((id) => !unique.includes(storeModels[id].category))
    .slice(0, 3);
  if (!unique.length && !uniqueModels.length) return null;
  if (!unique.length) return { models: uniqueModels } as const;
  if (unique.length === 1)
    return {
      category: unique[0],
      ...(uniqueModels.length ? { models: uniqueModels } : {}),
    } as const;
  return {
    categories: unique,
    ...(uniqueModels.length ? { models: uniqueModels } : {}),
  } as const;
}

export function mergeStoreResults(lists: WebLink[][]): WebLink[] {
  const out: WebLink[] = [];
  const seen = new Set<string>();
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let index = 0; index < longest; index += 1) {
    for (const list of lists) {
      const item = list[index];
      if (!item) continue;
      const key = item.store?.trackingKey ?? item.url;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

const matchingFillers = new Set([
  "best",
  "top",
  "good",
  "great",
  "recommended",
  "cheap",
  "cheaper",
  "cheapest",
  "affordable",
  "inexpensive",
  "budget",
  "deal",
  "option",
  "only",
  "show",
  "first",
  "lowest",
  "price",
  "buy",
  "purchase",
  "online",
  "please",
  "looking",
  "find",
  "for",
  "with",
  "and",
  "the",
  "a",
  "an",
  "me",
  "my",
  "need",
  "want",
  "am",
  "on",
  "i",
  "under",
  "below",
  "less",
  "than",
  "up",
  "to",
  "delivered",
  "shipping",
  "shipped",
  "via",
  "forwarded",
  "from",
  "in",
  "of",
  "is",
  "are",
]);

export function matchingStoreLinks(
  rows: WebLink[],
  terms: string,
  lowest = false,
  stockOnly = false,
  categories: readonly StoreCategory[] = [],
  models: readonly StoreModelId[] = [],
) {
  const segments = terms
    .split(/\s+(?:and|&|\+)\s+/i)
    .map((segment) => segment.trim())
    .filter(Boolean);
  const segmentPlans =
    segments.length > 1
      ? segments.map((segment) => {
          const request = storeSearchRequest(segment);
          if (!request.categories.length && !request.models.length) return null;
          return storePlan(
            request.categories,
            request.models,
            tokens(segment).filter((word) => !matchingFillers.has(word)),
          );
        })
      : null;
  const plans: StoreSearchPlan[] =
    segmentPlans?.every((plan): plan is StoreSearchPlan => !!plan)
      ? segmentPlans
      : [
          (() => {
            const request = storeSearchRequest(terms);
            const selectedModels = models.length ? models : request.models;
            const selectedCategories = categories.length
              ? categories
              : selectedModels.length
                ? request.categories
                : [];
            return storePlan(
              selectedCategories,
              selectedModels,
              tokens(terms).filter((word) => !matchingFillers.has(word)),
            );
          })(),
        ];
  const scoped = plans.some(
    (plan) => plan.categories.length || plan.models.length,
  );
  return rows
    .filter((row) => {
      if (stockOnly && !row.store?.available) return false;
      if (isStoreAccessoryTitle(row.title)) return false;
      const words = modelWords(row);
      const sequences = modelSequences(row);
      if (!scoped)
        return plans[0]!.words.every((word) =>
          tokenMatchesAny(word, words),
        );
      const rowCategory = row.store?.trackingKey
        ? storeSource(row.store.trackingKey)?.category
        : undefined;
      return plans.some((plan) => {
        const categoryMatches = plan.categories.some((category) =>
          rowCategory
            ? rowCategory === category &&
              tokens(rowCategory).every((word) =>
                tokenMatchesAny(word, words, false),
              )
            : tokens(category).every((word) =>
                tokenMatchesAny(word, words, false),
              ),
        );
        if (
          categoryMatches &&
          plan.extra.every((word) => tokenMatchesAny(word, words))
        )
          return true;
        return plan.models.some((id) =>
          rowMatchesModel(row, sequences, id, plan),
        );
      });
    })
    .sort((a, b) => {
      const stock = Number(!!b.store?.available) - Number(!!a.store?.available);
      if (stock || !lowest) return stock;
      const amount = (row: WebLink) => {
        const price = storePriceRange(row.store);
        return price
          ? (convertPrice(price.min, price.currency, "USD") ?? Infinity)
          : Infinity;
      };
      return amount(a) - amount(b);
    })
    .slice(0, 6);
}
