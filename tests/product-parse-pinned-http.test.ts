import { once } from "node:events";
import { createServer } from "node:http";
import { expect, it } from "vitest";
import { fetchPinned } from "../server/product-parse";

it("connects to the pinned address and preserves the original HTTP host", async () => {
  const server = createServer((req, res) =>
    res.end(`${req.headers.host}${req.url}`),
  );
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Expected TCP listener");
    const target = `product.invalid:${address.port}/item`;
    const response = await fetchPinned(
      `http://${target}`,
      { signal: AbortSignal.timeout(3000) },
      [{ address: "127.0.0.1", family: 4 }],
    );
    expect(await response.text()).toBe(target);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
