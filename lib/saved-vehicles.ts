export const SAVED_VEHICLES_KEY = "saved_vehicles";
export const MAX_SAVED_VEHICLES = 8;
export const RECENT_VEHICLE_SEARCHES_KEY = "recent_vehicle_searches";
export const MAX_RECENT_VEHICLE_SEARCHES = 4;

export interface SavedVehicle {
  id: string;
  year: string;
  make: string;
  model: string;
}

export interface VehicleValues {
  Year?: string;
  Make?: string;
  Model?: string;
}

export interface VehicleSearchValues extends VehicleValues {
  "Part name"?: string;
}

export interface RecentVehicleSearch extends SavedVehicle {
  partName: string;
}

function clean(value: string | undefined) {
  return value?.trim().replace(/\s+/g, " ") ?? "";
}

export function savedVehicleId(year: string, make: string, model: string) {
  return [year, make, model]
    .map((part) => part.trim().toLowerCase())
    .join("|");
}

export function vehicleFromValues(
  values: VehicleValues,
): SavedVehicle | undefined {
  const year = clean(values.Year);
  const make = clean(values.Make);
  const model = clean(values.Model);
  if (
    !/^\d{4}$/.test(year) ||
    Number(year) < 1886 ||
    Number(year) > new Date().getFullYear() + 2 ||
    !make ||
    !model
  )
    return undefined;
  return {
    id: savedVehicleId(year, make, model),
    year,
    make,
    model,
  };
}

export function savedVehicleLabel(vehicle: SavedVehicle) {
  return `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
}

export function parseSavedVehicles(raw: string | null): SavedVehicle[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const result: SavedVehicle[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const vehicle = vehicleFromValues({
      Year: "year" in item && typeof item.year === "string" ? item.year : "",
      Make: "make" in item && typeof item.make === "string" ? item.make : "",
      Model: "model" in item && typeof item.model === "string" ? item.model : "",
    });
    if (!vehicle || seen.has(vehicle.id)) continue;
    seen.add(vehicle.id);
    result.push(vehicle);
    if (result.length === MAX_SAVED_VEHICLES) break;
  }
  return result;
}

export function addVehicle(
  list: SavedVehicle[],
  vehicle: SavedVehicle,
): SavedVehicle[] {
  return [
    vehicle,
    ...list.filter((item) => item.id !== vehicle.id),
  ].slice(0, MAX_SAVED_VEHICLES);
}

export function removeVehicle(
  list: SavedVehicle[],
  id: string,
): SavedVehicle[] {
  return list.filter((item) => item.id !== id);
}

export function vehicleSearchFromValues(
  values: VehicleSearchValues,
): RecentVehicleSearch | undefined {
  const vehicle = vehicleFromValues(values);
  const partName = clean(values["Part name"]);
  if (!vehicle || !partName) return undefined;
  return {
    ...vehicle,
    id: `${vehicle.id}|${partName.toLowerCase()}`,
    partName,
  };
}

export function recentVehicleSearchLabel(vehicle: RecentVehicleSearch) {
  return `${savedVehicleLabel(vehicle)} · ${vehicle.partName}`;
}

export function parseRecentVehicleSearches(
  raw: string | null,
): RecentVehicleSearch[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const result: RecentVehicleSearch[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const entry = vehicleSearchFromValues({
      Year: "year" in item && typeof item.year === "string" ? item.year : "",
      Make: "make" in item && typeof item.make === "string" ? item.make : "",
      Model: "model" in item && typeof item.model === "string" ? item.model : "",
      "Part name":
        "partName" in item && typeof item.partName === "string"
          ? item.partName
          : "",
    });
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    result.push(entry);
    if (result.length === MAX_RECENT_VEHICLE_SEARCHES) break;
  }
  return result;
}

export function addRecentVehicleSearch(
  list: RecentVehicleSearch[],
  entry: RecentVehicleSearch,
): RecentVehicleSearch[] {
  return [
    entry,
    ...list.filter((item) => item.id !== entry.id),
  ].slice(0, MAX_RECENT_VEHICLE_SEARCHES);
}

export function removeRecentVehicleSearch(
  list: RecentVehicleSearch[],
  id: string,
): RecentVehicleSearch[] {
  return list.filter((item) => item.id !== id);
}
