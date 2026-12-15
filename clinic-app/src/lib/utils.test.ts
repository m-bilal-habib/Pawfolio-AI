import { describe, expect, it } from "vitest";
import { DETAIL_LIMIT, excerpt } from "./utils";

describe("excerpt", () => {
  const cut = (s: string) => s.slice(0, DETAIL_LIMIT);

  it("ends a detail the database cut mid-word on the last whole word", () => {
    const full = "Bella presented with mild itching and redness on both ears for three days, most likely a yeast ear infection caused by trapped moisture after bathing.";
    const stored = cut(full);
    expect(stored.endsWith("caused by t")).toBe(true);
    expect(excerpt(stored)).toBe("Bella presented with mild itching and redness on both ears for three days, most likely a yeast ear infection caused by…");
  });

  it("drops a trailing comma or dash before the ellipsis", () => {
    const stored = cut(`${"word ".repeat(22)}ending, more text after this point`);
    expect(excerpt(stored)).toMatch(/\w…$/);
    expect(excerpt(stored)).not.toMatch(/[,\s]…$/);
  });

  it("keeps short details and full sentences unchanged", () => {
    expect(excerpt("Rabies booster given.")).toBe("Rabies booster given.");
    const sentence = `${"a".repeat(DETAIL_LIMIT - 1)}.`;
    expect(excerpt(sentence)).toBe(sentence);
  });

  it("handles one long word and empty values", () => {
    expect(excerpt("x".repeat(DETAIL_LIMIT))).toBe(`${"x".repeat(DETAIL_LIMIT)}…`);
    expect(excerpt("")).toBe("");
    expect(excerpt(null)).toBe("");
    expect(excerpt(undefined)).toBe("");
  });
});
