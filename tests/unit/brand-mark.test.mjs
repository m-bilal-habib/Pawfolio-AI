// The Pawfolio AI logo (ex libris bookplate): its shapes, the SVG it builds, the favicon and app icon files made from
// it by scripts/build-brand-assets.mjs, and the clinic app's copy of the shapes. Run: npm run test:unit
// If a file check fails after changing src/components/brand/mark.ts, run: npm run brand:assets
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, it } from "node:test";
import * as mark from "../../src/components/brand/mark.ts";
import { packIco } from "../../scripts/build-brand-assets.mjs";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel) => readFileSync(join(ROOT, rel));
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Width and height from a PNG's IHDR chunk. */
function pngSize(buf) {
  assert.ok(buf.subarray(0, 8).equals(PNG_SIGNATURE), "not a PNG");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe("mark geometry", () => {
  it("uses the brand palette", () => {
    for (const color of Object.values(mark.BRAND_COLORS)) assert.match(color, /^#[0-9A-F]{6}$/);
    assert.equal(mark.BRAND_COLORS.ink, "#49372D");
    assert.equal(mark.BRAND_COLORS.sage, "#536B55");
  });

  it("keeps every shape inside the 64-unit square", () => {
    assert.equal(mark.MARK_VIEWBOX, "0 0 64 64");
    for (const d of [mark.PLATE_PATH, mark.PLATE_RULE_PATH, ...mark.LEAF_PATHS]) {
      const numbers = d.match(/-?\d*\.?\d+/g).map(Number);
      assert.ok(numbers.every((n) => n >= -64 && n <= 64), d);
    }
    // Paw is drawn in a 20-unit box, then moved and scaled: the toes must land inside the plate.
    const [, tx, ty, s] = /translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)/.exec(mark.PAW_TRANSFORM).map(Number);
    for (const toe of mark.PAW_TOES) {
      const x = tx + toe.cx * s;
      const y = ty + toe.cy * s;
      assert.ok(x > 7 && x < 57 && y > 7 && y < 57, `toe at ${x},${y} leaves the plate`);
    }
  });

  it("has four toes of slightly different size and angle, like a real print", () => {
    assert.equal(mark.PAW_TOES.length, 4);
    assert.equal(new Set(mark.PAW_TOES.map((t) => t.rotate)).size, 4);
    assert.equal(new Set(mark.PAW_TOES.map((t) => `${t.rx}/${t.ry}`)).size > 1, true);
  });
});

describe("markSvg", () => {
  it("builds a standalone SVG with the plate, paw and leaves", () => {
    const svg = mark.markSvg();
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 64 64"/);
    assert.ok(svg.includes(mark.PLATE_PATH));
    assert.ok(svg.includes(mark.PAW_PAD_PATH));
    assert.equal((svg.match(/<ellipse /g) ?? []).length, 4);
    for (const leaf of mark.LEAF_PATHS) assert.ok(svg.includes(leaf));
    assert.ok(svg.endsWith("</svg>"));
  });

  it("adds the inner rule only when asked (it would blur at favicon size)", () => {
    assert.ok(!mark.markSvg().includes(mark.PLATE_RULE_PATH));
    assert.ok(mark.markSvg({ rule: true }).includes(mark.PLATE_RULE_PATH));
  });

  it("centres the mark on a background square at the given scale", () => {
    const svg = mark.markSvg({ background: mark.BRAND_COLORS.ivory, scale: 0.5 });
    assert.match(svg, /<rect width="64" height="64" fill="#F7F4EA"\/>/);
    assert.match(svg, /translate\(16 16\) scale\(0\.5\)/);
  });

  it("draws everything in one colour for the monochrome icon", () => {
    const svg = mark.markSvg({ mono: "#000000" });
    assert.ok(!svg.includes(mark.BRAND_COLORS.cream));
    assert.ok(!svg.includes(mark.BRAND_COLORS.sage));
    assert.ok(svg.includes("#000000"));
  });
});

describe("packIco", () => {
  it("writes a header, one directory entry per image and the images after it", () => {
    const a = Buffer.from("first-image");
    const b = Buffer.from("second");
    const ico = packIco([{ size: 16, png: a }, { size: 256, png: b }]);
    assert.equal(ico.readUInt16LE(2), 1, "type: icon");
    assert.equal(ico.readUInt16LE(4), 2, "image count");
    assert.equal(ico.readUInt8(6), 16);
    assert.equal(ico.readUInt8(6 + 16), 0, "256 px is written as 0");
    const firstOffset = ico.readUInt32LE(6 + 12);
    assert.equal(firstOffset, 6 + 16 * 2);
    assert.equal(ico.readUInt32LE(6 + 8), a.length);
    assert.equal(ico.readUInt32LE(6 + 16 + 12), firstOffset + a.length);
    assert.equal(ico.length, 6 + 32 + a.length + b.length);
  });
});

describe("generated icon files", () => {
  it("SVG icons match the current mark", () => {
    assert.equal(read("src/app/icon.svg").toString(), mark.markSvg());
    assert.equal(read("clinic-app/public/icon.svg").toString(), mark.markSvg());
    assert.equal(read("public/brand/pawfolio-mark.svg").toString(), mark.markSvg({ rule: true }));
  });

  it("website favicon.ico holds 16, 32 and 48 px PNGs", () => {
    const ico = read("src/app/favicon.ico");
    assert.equal(ico.readUInt16LE(2), 1);
    const count = ico.readUInt16LE(4);
    assert.equal(count, 3);
    const sizes = [];
    for (let i = 0; i < count; i++) {
      const at = 6 + 16 * i;
      const length = ico.readUInt32LE(at + 8);
      const offset = ico.readUInt32LE(at + 12);
      const png = ico.subarray(offset, offset + length);
      const { width, height } = pngSize(png);
      assert.equal(width, ico.readUInt8(at));
      assert.equal(height, width);
      sizes.push(width);
    }
    assert.deepEqual(sizes, [16, 32, 48]);
  });

  for (const [file, size] of [
    ["src/app/apple-icon.png", 180],
    ["clinic-app/public/apple-touch-icon.png", 180],
    ["mobile/assets/images/favicon.png", 48],
    ["mobile/assets/images/icon.png", 1024],
    ["mobile/assets/images/splash-icon.png", 256],
    ["mobile/assets/images/brand-mark.png", 216],
    ["mobile/assets/images/android-icon-foreground.png", 512],
    ["mobile/assets/images/android-icon-background.png", 512],
    ["mobile/assets/images/android-icon-monochrome.png", 432],
  ]) {
    it(`${file} is a ${size} px square PNG`, () => {
      assert.deepEqual(pngSize(read(file)), { width: size, height: size });
    });
  }
});

describe("clinic app copy of the mark", () => {
  const src = read("clinic-app/src/components/BrandMark.tsx").toString();
  const constant = (name) => {
    const m = new RegExp(`export const ${name} =\\s*"([^"]+)"`).exec(src);
    assert.ok(m, `${name} missing from the clinic BrandMark`);
    return m[1];
  };

  it("has the same plate, rule, pad and paw position", () => {
    assert.equal(constant("PLATE_PATH"), mark.PLATE_PATH);
    assert.equal(constant("PLATE_RULE_PATH"), mark.PLATE_RULE_PATH);
    assert.equal(constant("PAW_PAD_PATH"), mark.PAW_PAD_PATH);
    assert.equal(constant("PAW_TRANSFORM"), mark.PAW_TRANSFORM);
  });

  it("has the same toes and leaves", () => {
    const toes = [...src.matchAll(/\{ cx: (-?[\d.]+), cy: (-?[\d.]+), rx: (-?[\d.]+), ry: (-?[\d.]+), rotate: (-?[\d.]+) \}/g)].map(
      ([, cx, cy, rx, ry, rotate]) => ({ cx: +cx, cy: +cy, rx: +rx, ry: +ry, rotate: +rotate }),
    );
    assert.deepEqual(toes, mark.PAW_TOES.map((t) => ({ ...t })));
    const leaves = /LEAF_PATHS = \[([\s\S]*?)\]/.exec(src)[1].match(/"([^"]+)"/g).map((s) => s.slice(1, -1));
    assert.deepEqual(leaves, [...mark.LEAF_PATHS]);
  });

  it("uses the same colours", () => {
    assert.match(src, new RegExp(`const INK = "${mark.BRAND_COLORS.ink}"`));
    assert.match(src, new RegExp(`const CREAM = "${mark.BRAND_COLORS.cream}"`));
    assert.match(src, new RegExp(`const SAGE = "${mark.BRAND_COLORS.sage}"`));
  });
});

describe("owner app icon settings", () => {
  const app = JSON.parse(read("mobile/app.json").toString()).expo;
  const splash = app.plugins.find((p) => Array.isArray(p) && p[0] === "expo-splash-screen")[1];

  it("uses the generated icons, not Expo's template ones", () => {
    assert.equal(app.icon, "./assets/images/icon.png");
    assert.equal(app.ios?.icon, undefined, "an ios.icon would replace icon.png on iPhones");
    assert.equal(app.web.favicon, "./assets/images/favicon.png");
    for (const file of [app.icon, app.web.favicon, splash.image, ...Object.values(app.android.adaptiveIcon).filter((v) => v.startsWith("./"))]) {
      assert.ok(existsSync(join(ROOT, "mobile", file)), `${file} is missing`);
    }
  });

  it("puts the icon and splash on the brand ivory", () => {
    assert.equal(app.name, "Pawfolio");
    assert.equal(app.android.adaptiveIcon.backgroundColor, mark.BRAND_COLORS.ivory);
    assert.equal(splash.backgroundColor, mark.BRAND_COLORS.ivory);
  });
});

describe("website and clinic app point at the icons", () => {
  it("clinic app index.html links the SVG favicon and the Apple touch icon", () => {
    const html = read("clinic-app/index.html").toString();
    assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\/icon\.svg" \/>/);
    assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png" \/>/);
  });

  it("no source file still shows the old square paw logo", () => {
    // The old header logo was a paw on a coloured rounded square; the mark replaced it everywhere.
    const files = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (/\.tsx$/.test(entry.name)) files.push(p);
      }
    };
    walk(join(ROOT, "src/components/landing-lp"));
    walk(join(ROOT, "clinic-app/src/pages"));
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      assert.doesNotMatch(text, /size-\[38px\] place-items-center rounded-xl/, relative(ROOT, file));
    }
  });
});
