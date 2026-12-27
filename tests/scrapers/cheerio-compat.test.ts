import { load } from "cheerio";
import { expect, it } from "vitest";

it("selects a positional match and traverses nested text with the patched DOM adapter", () => {
  const $ = load("<main><p>one</p><p>two <b>&amp; three</b></p></main>");
  expect($("main > p:eq(1)").text()).toBe("two & three");
});
