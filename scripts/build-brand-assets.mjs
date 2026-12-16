// Builds the brand images.  npm run brand:assets
//
// Website and clinic app: the Pawfolio AI hedgehog logo (brand-src/pawfolio-ai-logo.jpg). Its cream background is cut
// away (flood fill from the edges, soft edges un-mixed from the cream) so it sits on the forest-green sidebar too.
//   public/brand/pawfolio-ai-logo.webp, public/brand/pawfolio-ai-mascot.webp     website
//   src/app/favicon.ico, src/app/icon.png, src/app/apple-icon.png               website (Next.js file-based icons)
//   clinic-app/src/assets/brand/pawfolio-ai-{logo,mascot}.webp                  clinic app (bundled by Vite)
//   clinic-app/public/icon.png, clinic-app/public/apple-touch-icon.png          clinic app icons
// Owner app (unchanged look): the bookplate mark from src/components/brand/mark.ts.
//   public/brand/pawfolio-mark.svg                                         the mark on its own, for documents
//   mobile/assets/images/{favicon,icon,splash-icon,brand-mark}.png and android-icon-*  owner app (web favicon, app
//                                                                          icons, sign-in screen mark)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import sharp from "sharp";
import { BRAND_COLORS, markSvg } from "../src/components/brand/mark.ts";

const ROOT = resolve(import.meta.dirname, "..");

/** Renders an SVG document (64-unit viewBox) to a square PNG of the given size. */
export async function renderPng(svg, size) {
  return sharp(Buffer.from(svg), { density: (72 * size) / 64 })
    .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** Packs PNG images into one .ico file (PNG-compressed entries, supported by every current browser). */
export function packIco(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, at);
    header.writeUInt8(size >= 256 ? 0 : size, at + 1);
    header.writeUInt8(0, at + 2);
    header.writeUInt8(0, at + 3);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.png)]);
}

/** Canvas colour behind the logo artwork (sampled from its corners). */
const LOGO_BG = [254, 248, 233];
/** Areas of the 1254 px logo: the hedgehog without the name banner, and its face and paw (for favicons). */
export const LOGO_CROPS = { mascot: { left: 150, top: 0, width: 955, height: 860 }, face: { left: 250, top: 120, width: 760, height: 760 } };

/** The logo with its cream background made transparent: pixels joined to the edges and close to the cream fade out. */
export async function cutOutLogo(src, { solid = 14, soft = 40 } = {}) {
  const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info;
  const dist = (p) => Math.hypot(data[p * C] - LOGO_BG[0], data[p * C + 1] - LOGO_BG[1], data[p * C + 2] - LOGO_BG[2]);
  const alpha = new Uint8Array(W * H).fill(255);
  const seen = new Uint8Array(W * H);
  const stack = [];
  for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    seen[p] = 1;
    const d = dist(p);
    if (d >= soft) continue;
    alpha[p] = d <= solid ? 0 : Math.round((255 * (d - solid)) / (soft - solid));
    const x = p % W;
    if (x > 0) stack.push(p - 1);
    if (x < W - 1) stack.push(p + 1);
    if (p >= W) stack.push(p - W);
    if (p < (H - 1) * W) stack.push(p + W);
  }
  const rgba = Buffer.alloc(W * H * 4);
  for (let p = 0; p < W * H; p++) {
    const a = alpha[p] / 255;
    for (let k = 0; k < 3; k++) {
      const v = data[p * C + k];
      rgba[p * 4 + k] = a > 0 && a < 1 ? Math.max(0, Math.min(255, Math.round((v - (1 - a) * LOGO_BG[k]) / a))) : v;
    }
    rgba[p * 4 + 3] = alpha[p];
  }
  return sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}

const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };
/** A square image of one area of the cut-out logo, with transparent padding where the area is not square. */
async function crop(cut, area, size, { background = CLEAR, palette = true } = {}) {
  const part = await sharp(cut).extract(area).png().toBuffer();
  // Palette PNG: the fur detail makes full-colour icons several times larger for no visible gain at icon sizes.
  return sharp(part).resize(size, size, { fit: "contain", background }).png({ compressionLevel: 9, palette, quality: 90 }).toBuffer();
}
const webp = (img, width) => sharp(img).resize({ width }).webp({ quality: 88, alphaQuality: 95 }).toBuffer();

function write(rel, data) {
  const file = join(ROOT, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  console.log(`  ${rel}`);
}

async function main() {
  const tab = markSvg(); // favicons: no inner rule, it would only blur at 16 px
  const large = markSvg({ rule: true });
  const onIvory = (scale) => markSvg({ rule: true, background: BRAND_COLORS.ivory, scale });
  const clear = (scale) => markSvg({ rule: true, background: "none", scale });

  console.log("Brand assets:");
  const cut = await cutOutLogo(join(ROOT, "brand-src/pawfolio-ai-logo.jpg"));
  const mascot = await crop(cut, LOGO_CROPS.mascot, 960, { palette: false });
  const ivory = { r: 250, g: 247, b: 240, alpha: 1 };
  const touch = await sharp(await crop(cut, LOGO_CROPS.face, 150))
    .extend({ top: 15, bottom: 15, left: 15, right: 15, background: ivory })
    .flatten({ background: ivory })
    .png({ compressionLevel: 9, palette: true, quality: 90 })
    .toBuffer();
  write("public/brand/pawfolio-ai-logo.webp", await webp(cut, 720));
  write("public/brand/pawfolio-ai-mascot.webp", await webp(mascot, 480));
  write("src/app/favicon.ico", packIco(await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await crop(cut, LOGO_CROPS.face, size) })))));
  write("src/app/icon.png", await crop(cut, LOGO_CROPS.face, 192));
  write("src/app/apple-icon.png", touch);
  write("public/brand/pawfolio-mark.svg", large);

  write("clinic-app/src/assets/brand/pawfolio-ai-logo.webp", await webp(cut, 480));
  write("clinic-app/src/assets/brand/pawfolio-ai-mascot.webp", await webp(mascot, 256));
  write("clinic-app/public/icon.png", await crop(cut, LOGO_CROPS.face, 192));
  write("clinic-app/public/apple-touch-icon.png", touch);

  write("mobile/assets/images/favicon.png", await renderPng(tab, 48));
  write("mobile/assets/images/icon.png", await renderPng(onIvory(0.7), 1024));
  write("mobile/assets/images/splash-icon.png", await renderPng(clear(1), 256));
  write("mobile/assets/images/brand-mark.png", await renderPng(large, 216)); // 72 pt at 3x
  write("mobile/assets/images/android-icon-foreground.png", await renderPng(clear(0.6), 512));
  write("mobile/assets/images/android-icon-background.png", await renderPng(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${BRAND_COLORS.ivory}"/></svg>`, 512));
  write("mobile/assets/images/android-icon-monochrome.png", await renderPng(markSvg({ rule: true, mono: "#000000", background: "none", scale: 0.6 }), 432));
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
