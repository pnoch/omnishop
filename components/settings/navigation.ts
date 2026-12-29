export const groups = [
  { key: "account", label: "Account", sections: ["account", "connection"] },
  {
    key: "shipping",
    label: "Shopping & delivery",
    sections: ["shipping", "monitoring"],
  },
  { key: "notifications", label: "Notifications", sections: ["notifications"] },
  { key: "display", label: "Appearance", sections: ["display"] },
  {
    key: "advanced",
    label: "Advanced",
    sections: ["advanced", "data", "about"],
  },
] as const;

const sections = groups.flatMap((group) => [...group.sections]);
export type SettingsSectionKey = (typeof sections)[number];
export type SectionOffsets = Partial<Record<SettingsSectionKey, number>>;

export function parseSection(value: string | undefined) {
  return sections.find((key) => key === value) ?? null;
}

export function groupFor(section: SettingsSectionKey) {
  return (
    groups.find((group) => group.sections.some((key) => key === section)) ??
    groups[0]
  );
}

export function sectionAt(
  offsets: SectionOffsets,
  y: number,
): SettingsSectionKey {
  let current: SettingsSectionKey = "account";
  let nearest = -Infinity;
  for (const key of sections) {
    const offset = offsets[key];
    if (offset != null && offset <= y && offset >= nearest) {
      nearest = offset;
      current = key;
    }
  }
  return current;
}
