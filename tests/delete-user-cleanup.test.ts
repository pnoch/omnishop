import { describe, expect, it, vi, beforeEach } from "vitest";

// Self-mocking ../server/db cannot intercept deleteUserById's internal getDb
// call (ESM closure over the module-local binding), so mock one layer down:
// mysql2/promise (pool) + drizzle-orm/mysql2 (drizzle client) so the real
// getDb() returns a fake db that records every table deleted.

let deleteCall = 0;
let throwOnCall: number | null = 1;
let selectRows: { deviceId: string }[] = [];
let deletedTables: unknown[] = [];

vi.mock("mysql2/promise", () => ({
  default: {
    createPool: vi.fn(() => ({ end: vi.fn(async () => {}) })),
  },
}));

vi.mock("drizzle-orm/mysql2", () => ({
  drizzle: vi.fn(() => ({
    // Device-id lookups return whatever the test staged.
    select: () => ({
      from: () => ({ where: async () => selectRows }),
    }),
    delete: (table: unknown) => {
      deleteCall += 1;
      const call = deleteCall;
      deletedTables.push(table);
      return {
        where: async () => {
          if (call === throwOnCall) throw new Error("boom");
          return [];
        },
      };
    },
  })),
}));

import { deleteUserById, closeDb } from "../server/db";
import { deviceLabels, pushDeliveryLog, users } from "../drizzle/schema";

beforeEach(async () => {
  deleteCall = 0;
  throwOnCall = 1;
  selectRows = [];
  deletedTables = [];
  await closeDb();
  process.env.DATABASE_URL = "mysql://test:test@localhost:3306/test";
});

describe("deleteUserById", () => {
  it("logs revocation cleanup failure and still deletes the user", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await deleteUserById(1);
      expect(err).toHaveBeenCalledWith(
        expect.stringContaining("[Database]"),
        expect.anything(),
        expect.anything()
      );
      // revoked_devices cleanup (fails) + users delete.
      expect(deleteCall).toBe(2);
    } finally {
      err.mockRestore();
      delete process.env.DATABASE_URL;
      await closeDb();
    }
  });

  it("clears the device rows that have no FK to users", async () => {
    throwOnCall = null;
    selectRows = [{ deviceId: "dev-1" }, { deviceId: "dev-1" }];
    try {
      await deleteUserById(1);
      // device labels, push delivery log, revoked devices, then the user.
      expect(deletedTables).toContain(deviceLabels);
      expect(deletedTables).toContain(pushDeliveryLog);
      expect(deletedTables.at(-1)).toBe(users);
      expect(deleteCall).toBe(4);
    } finally {
      delete process.env.DATABASE_URL;
      await closeDb();
    }
  });
});
