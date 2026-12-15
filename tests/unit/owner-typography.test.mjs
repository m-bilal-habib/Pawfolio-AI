// Owner app fonts (mobile/src/typography.ts): which font file each text style gets, and that every screen uses the
// brand Text and TextInput. Run: npm run test:unit
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, it } from "node:test";
import { GEIST, HEADING_FONT, HEADING_MIN_SIZE, brandFontOverride, fontFamilyFor, weightNumber } from "../../mobile/src/typography.ts";

const ROOT = resolve(import.meta.dirname, "../..");

describe("weightNumber", () => {
  it("reads numeric strings, numbers and keywords", () => {
    assert.equal(weightNumber("800"), 800);
    assert.equal(weightNumber(600), 600);
    assert.equal(weightNumber("bold"), 700);
    assert.equal(weightNumber("normal"), 400);
  });
  it("treats missing or unknown weights as regular", () => {
    for (const w of [undefined, null, "", "heavy", "0", "5000", Number.NaN]) assert.equal(weightNumber(w), 400, String(w));
  });
});

describe("fontFamilyFor", () => {
  it("sets extra-bold text at heading size in Poetsen One", () => {
    assert.equal(fontFamilyFor({ weight: "800", size: HEADING_MIN_SIZE }), HEADING_FONT);
    assert.equal(fontFamilyFor({ weight: "900", size: 46 }), HEADING_FONT);
  });
  it("keeps small extra-bold labels in Geist", () => {
    assert.equal(fontFamilyFor({ weight: "800", size: HEADING_MIN_SIZE - 1 }), GEIST[700]);
    assert.equal(fontFamilyFor({ weight: "800" }), GEIST[700], "no size given: not a heading");
    assert.equal(fontFamilyFor({ weight: "900", size: 12 }), GEIST[800]);
  });
  it("never sets a lighter weight in the heading face, however large", () => {
    assert.equal(fontFamilyFor({ weight: "700", size: 50 }), GEIST[700]);
  });
  it("maps each weight to the nearest loaded Geist file", () => {
    assert.equal(fontFamilyFor({}), GEIST[400]);
    assert.equal(fontFamilyFor({ weight: "300" }), GEIST[400]);
    assert.equal(fontFamilyFor({ weight: "500" }), GEIST[500]);
    assert.equal(fontFamilyFor({ weight: "600" }), GEIST[600]);
    assert.equal(fontFamilyFor({ weight: "bold" }), GEIST[700]);
  });
});

describe("brandFontOverride", () => {
  it("leaves text alone until the fonts are ready (system fonts keep their weights)", () => {
    assert.equal(brandFontOverride({ fontWeight: "800", fontSize: 24 }, null, false), null);
  });
  it("picks the file and resets the weight so phones do not fake a bold on top", () => {
    assert.deepEqual(brandFontOverride({ fontWeight: "800", fontSize: 24 }, null, true), { fontFamily: HEADING_FONT, fontWeight: "normal" });
    assert.deepEqual(brandFontOverride({}, null, true), { fontFamily: GEIST[400], fontWeight: "normal" });
  });
  it("respects a font a screen chose itself, and text nested in it", () => {
    assert.equal(brandFontOverride({ fontFamily: "monospace", fontWeight: "700" }, null, true), null);
    assert.equal(brandFontOverride({ fontWeight: "700" }, { fontFamily: "monospace" }, true), null);
  });
  it("lets nested text without its own weight or size inherit the parent's font", () => {
    assert.equal(brandFontOverride({ color: "red" }, { fontWeight: "800", fontSize: 24 }, true), null);
  });
  it("combines nested text's own size with the parent's weight", () => {
    // A small run inside a heading stays bold but drops to Geist.
    assert.deepEqual(brandFontOverride({ fontSize: 14 }, { fontWeight: "800", fontSize: 24 }, true), { fontFamily: GEIST[700], fontWeight: "normal" });
    // A bold run inside body text.
    assert.deepEqual(brandFontOverride({ fontWeight: "700" }, { fontSize: 15 }, true), { fontFamily: GEIST[700], fontWeight: "normal" });
  });
});

describe("owner app screens use the brand Text and TextInput", () => {
  it("no file imports Text or TextInput straight from react-native", () => {
    const offenders = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(entry.name) && entry.name !== "BrandText.tsx") {
          const imports = readFileSync(p, "utf8").match(/import\s*\{[^}]*\}\s*from\s*'react-native'/g) ?? [];
          for (const statement of imports) {
            const names = statement.replace(/^import\s*\{|\}\s*from[\s\S]*$/g, "").split(",").map((s) => s.trim());
            if (names.includes("Text") || names.includes("TextInput")) offenders.push(relative(ROOT, p));
          }
        }
      }
    };
    walk(join(ROOT, "mobile/src"));
    assert.deepEqual(offenders, [], "import Text and TextInput from components/BrandText instead");
  });
});
