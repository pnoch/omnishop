import { expect, it, vi } from "vitest";
import { createStorage } from "../lib/storage";
it("isolates local history, serializes promotion, caps it and wipes it on logout or reset", async () => {
  const map = new Map<string, string>();
  let profile = "guest";
  const onChange = vi.fn();
  const db = createStorage(
    {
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
    },
    { recentProfile: async () => profile, onChange },
  );
  await Promise.all(
    Array.from({ length: 14 }, (_, i) => db.recordRecentProduct(String(i))),
  );
  await db.recordRecentProduct("7");
  expect(await db.getRecentProductIds()).toEqual([
    "7",
    "13",
    "12",
    "11",
    "10",
    "9",
    "8",
    "6",
    "5",
    "4",
    "3",
    "2",
  ]);
  expect(onChange).not.toHaveBeenCalled();
  profile = "account:1";
  expect(await db.getRecentProductIds()).toEqual([]);
  await db.recordRecentProduct("private");
  profile = "account:2";
  expect(await db.getRecentProductIds()).toEqual([]);
  await db.clearAccountData();
  profile = "account:1";
  expect(await db.getRecentProductIds()).toEqual([]);
  await db.recordRecentProduct("new");
  await db.clearAllData();
  expect(await db.getRecentProductIds()).toEqual([]);
});
it("uses bundled photos only for identified product IDs", async () => {
  const { shoppingPhoto } = await import("../lib/shopping-photos");
  expect(shoppingPhoto("mikrotik-crs804-4ddq-hrm")).toMatch(
    /^data:image\/webp;base64,/,
  );
  expect(shoppingPhoto("mikrotik-crs804-4ddq-hrm-case")).toBeUndefined();
});
