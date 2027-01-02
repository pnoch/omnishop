import { expect, it } from "vitest";
import { createStorage } from "../lib/storage";
import {
  addVehicle,
  parseSavedVehicles,
  removeVehicle,
  SAVED_VEHICLES_KEY,
  savedVehicleLabel,
  vehicleFromValues,
} from "../lib/saved-vehicles";

it("normalizes, deduplicates and cleans saved vehicles", () => {
  const vehicle = vehicleFromValues({
    Year: " 2018 ",
    Make: "Volvo",
    Model: "XC90  T8",
  });
  expect(vehicle).toEqual({
    id: "2018|volvo|xc90 t8",
    year: "2018",
    make: "Volvo",
    model: "XC90 T8",
  });
  expect(savedVehicleLabel(vehicle!)).toBe("2018 Volvo XC90 T8");
  expect(vehicleFromValues({ Year: "18", Make: "Volvo", Model: "XC90" })).toBeUndefined();
  expect(
    parseSavedVehicles(
      JSON.stringify([
        { year: "2018", make: "Volvo", model: "XC90" },
        { year: "2018", make: "volvo", model: " xc90 " },
        { year: "bad", make: "Volvo", model: "XC90" },
        null,
      ]),
    ),
  ).toEqual([{ id: "2018|volvo|xc90", year: "2018", make: "Volvo", model: "XC90" }]);
  const first = vehicle!;
  const second = vehicleFromValues({ Year: "2017", Make: "Toyota", Model: "Camry" })!;
  expect(addVehicle(addVehicle([first], second), first).map((v) => v.id)).toEqual([
    first.id,
    second.id,
  ]);
  expect(removeVehicle([first, second], first.id)).toEqual([second]);
});

it("persists saved vehicles, keeps eight and clears them with account data", async () => {
  const map = new Map<string, string>();
  const db = createStorage({
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => {
      map.set(k, v);
    },
    removeItem: async (k) => {
      map.delete(k);
    },
    multiRemove: async (keys) => {
      keys.forEach((k) => map.delete(k));
    },
  });
  for (let i = 0; i < 10; i++)
    await db.addSavedVehicle({
      Year: String(2010 + i),
      Make: "Ford",
      Model: "Focus",
    });
  expect(await db.getSavedVehicles()).toHaveLength(8);
  expect((await db.getSavedVehicles())[0]?.year).toBe("2019");
  await db.addSavedVehicle({ Year: "2015", Make: "Ford", Model: "Focus" });
  expect((await db.getSavedVehicles())[0]?.year).toBe("2015");
  expect((await db.getSavedVehicles()).filter((v) => v.year === "2015")).toHaveLength(1);
  const id = (await db.getSavedVehicles())[0]!.id;
  expect((await db.removeSavedVehicle(id)).some((v) => v.id === id)).toBe(false);
  await db.clearAccountData();
  expect(await db.getSavedVehicles()).toEqual([]);
  expect(map.has(SAVED_VEHICLES_KEY)).toBe(false);
});
