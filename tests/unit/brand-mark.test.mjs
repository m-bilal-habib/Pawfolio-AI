// Brand assets built by scripts/build-brand-assets.mjs. The website and clinic app use the hedgehog logo
// (brand-src/pawfolio-ai-logo.jpg, cut out of its cream background); the owner app keeps the ex libris bookplate mark
// (src/components/brand/mark.ts). Run: npm run test:unit. If a file check fails, run: npm run brand:assets
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, it } from "node:test";
import * as mark from "../../src/components/brand/mark.ts";
import sharp from "sharp";
import { LOGO_CROPS, cutOutLogo, packIco } from "../../scripts/build-brand-assets.mjs";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel) => readFileSync(join(ROOT, rel));
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** True for a WebP file (RIFF container with the WEBP tag). */
const isWebp = (buf) => buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP";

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

describe("cutOutLogo", () => {
  // A 40 px cream square with a dark 10 px block in the middle, and a cream "hole" inside the block that does not
  // touch the edge (like the cream on the logo's banner): only cream joined to the edges turns transparent.
  const synthetic = async () => {
    const W = 40;
    const px = Buffer.alloc(W * W * 3);
    for (let y = 0; y < W; y++)
      for (let x = 0; x < W; x++) {
        const inBlock = x >= 15 && x < 25 && y >= 15 && y < 25;
        const hole = x >= 19 && x < 21 && y >= 19 && y < 21;
        const c = inBlock && !hole ? [27, 59, 43] : [254, 248, 233];
        px.set(c, (y * W + x) * 3);
      }
    return sharp(px, { raw: { width: W, height: W, channels: 3 } }).png().toBuffer();
  };

  it("makes the background clear, keeps the artwork and the cream enclosed by it", async () => {
    const out = await cutOutLogo(await synthetic());
    const { data, info } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.channels, 4);
    const alphaAt = (x, y) => data[(y * info.width + x) * 4 + 3];
    assert.equal(alphaAt(0, 0), 0, "corner is transparent");
    assert.equal(alphaAt(10, 30), 0, "background is transparent");
    assert.equal(alphaAt(16, 16), 255, "artwork stays solid");
    assert.equal(alphaAt(19, 19), 255, "enclosed cream stays solid");
    assert.deepEqual([...data.subarray((16 * info.width + 16) * 4, (16 * info.width + 16) * 4 + 3)], [27, 59, 43]);
  });

  it("crops stay inside the 1254 px source", async () => {
    const { width, height } = await sharp(read("brand-src/pawfolio-ai-logo.jpg")).metadata();
    for (const area of Object.values(LOGO_CROPS)) {
      assert.ok(area.left >= 0 && area.top >= 0, JSON.stringify(area));
      assert.ok(area.left + area.width <= width && area.top + area.height <= height, JSON.stringify(area));
    }
  });
});

describe("generated icon files", () => {
  it("the website and clinic app use PNG icons from the hedgehog logo, not the old SVG mark", () => {
    assert.equal(existsSync(join(ROOT, "src/app/icon.svg")), false, "src/app/icon.svg would override icon.png");
    assert.equal(existsSync(join(ROOT, "clinic-app/public/icon.svg")), false);
    assert.equal(read("public/brand/pawfolio-mark.svg").toString(), mark.markSvg({ rule: true }));
  });

  for (const file of [
    "public/brand/pawfolio-ai-logo.webp",
    "public/brand/pawfolio-ai-mascot.webp",
    "clinic-app/src/assets/brand/pawfolio-ai-logo.webp",
    "clinic-app/src/assets/brand/pawfolio-ai-mascot.webp",
  ]) {
    it(`${file} is a small WebP with transparency`, async () => {
      const buf = read(file);
      assert.ok(isWebp(buf), "not a WebP");
      assert.ok(buf.length < 200_000, `${buf.length} bytes`);
      const meta = await sharp(buf).metadata();
      assert.equal(meta.hasAlpha, true);
      const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      assert.equal(data[3], 0, "top-left corner should be transparent");
      assert.ok(info.width >= 256);
    });
  }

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
    ["src/app/icon.png", 192],
    ["clinic-app/public/icon.png", 192],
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

describe("clinic app logo components", () => {
  const src = read("clinic-app/src/components/BrandMark.tsx").toString();

  it("show the generated hedgehog images", () => {
    assert.match(src, /from "@\/assets\/brand\/pawfolio-ai-logo\.webp"/);
    assert.match(src, /from "@\/assets\/brand\/pawfolio-ai-mascot\.webp"/);
    assert.doesNotMatch(src, /PLATE_PATH|<svg/, "the bookplate drawing is gone from the clinic app");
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
  it("clinic app index.html links the PNG favicon and the Apple touch icon", () => {
    const html = read("clinic-app/index.html").toString();
    assert.match(html, /<link rel="icon" type="image\/png" href="\/icon\.png" \/>/);
    assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png" \/>/);
  });

  it("the homepage header and footer show the hedgehog", () => {
    const chrome = read("src/components/landing-lp/chrome.tsx").toString();
    assert.match(chrome, /\/brand\/pawfolio-ai-mascot\.webp/);
    assert.match(chrome, /\/brand\/pawfolio-ai-logo\.webp/);
    assert.doesNotMatch(chrome, /Bookplate|brand\/Logo/);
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
