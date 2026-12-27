import { describe, expect, it } from "vitest";
import { createStorage } from "../lib/storage";

describe("clearAllData background-service cleanup", () => {
  it("stops the foreground service before clearing the settings that describe it", async () => {
    const store = new Map<string, string>();
    let stopped = 0;
    const storage = createStorage(
      {
        getItem: async (key) => store.get(key) ?? null,
        setItem: async (key, value) => {
          store.set(key, value);
        },
        removeItem: async (key) => {
          store.delete(key);
        },
        multiRemove: async (keys) => {
          keys.forEach((key) => store.delete(key));
        },
      },
      { stopBackgroundService: async () => { stopped += 1; } },
    );

    await storage.clearAllData();

    expect(stopped).toBe(1);
  });
});
