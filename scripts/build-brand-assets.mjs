// Builds every favicon and app icon from the logo shapes in src/components/brand/mark.ts, so the website, the clinic
// app and the owner app all show the same bookplate mark. Run after changing the mark:  npm run brand:assets
//
// Writes (and overwrites):
//   src/app/icon.svg, src/app/favicon.ico, src/app/apple-icon.png          website (Next.js file-based icons)
//   public/brand/pawfolio-mark.svg                                         the mark on its own, for documents
//   clinic-app/public/icon.svg, clinic-app/public/apple-touch-icon.png     clinic app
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
  write("src/app/icon.svg", tab);
  write("src/app/favicon.ico", packIco(await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await renderPng(tab, size) })))));
  write("src/app/apple-icon.png", await renderPng(onIvory(0.74), 180));
  write("public/brand/pawfolio-mark.svg", large);

  write("clinic-app/public/icon.svg", tab);
  write("clinic-app/public/apple-touch-icon.png", await renderPng(onIvory(0.74), 180));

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
