// Integration test for the redesigned homepage and the clinic sign-in page on the production build: starts
// `next start` on a free port and checks what a browser would be served at /, /clinic/login and the photo URLs.
//
// Needs: a production build first (npm run build). Without one the tests are skipped with the reason.
// Run from the repo root: npm run test:integration
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";

const ROOT = resolve(import.meta.dirname, "../..");
const NEXT_BIN = join(ROOT, "node_modules/next/dist/bin/next");
const missing = [
  [join(ROOT, ".next/BUILD_ID"), "the Next.js build"],
  [join(ROOT, "public/clinic-app/index.html"), "the clinic app build"],
].filter(([file]) => !existsSync(file));
const skip = missing.length ? `run npm run build first (missing ${missing.map(([, what]) => what).join(" and ")})` : false;

const freePort = () =>
  new Promise((ok, fail) => {
    const srv = createServer();
    srv.once("error", fail);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => ok(port));
    });
  });

/** fetch with a time limit, so a hung server fails the test instead of stalling the run. */
const get = (url, init = {}) => fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20_000), ...init });

describe("homepage and clinic login on the production build", { skip }, () => {
  let server;
  let base;
  let html = "";

  before(async () => {
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, [NEXT_BIN, "start", "-p", String(port), "-H", "127.0.0.1"], {
      cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_ENV: "production" },
    });
    let log = "";
    server.stdout.on("data", (d) => (log += d));
    server.stderr.on("data", (d) => (log += d));
    const deadline = Date.now() + 60_000;
    for (;;) {
      if (server.exitCode !== null) throw new Error(`next start exited early:\n${log}`);
      try {
        const r = await get(`${base}/`, { signal: AbortSignal.timeout(10_000) });
        if (r.ok) {
          html = await r.text();
          break;
        }
        // A `next dev` running from this folder rewrites .next while it serves pages, which breaks the production build.
        throw Object.assign(new Error(`GET / answered ${r.status}. If a \`next dev\` server is running from this folder, stop it ` +
          `and run npm run build again: it shares the .next folder and overwrites the build.\n${log}`), { fatal: true });
      } catch (err) {
        if (err.fatal) throw err; // otherwise: not listening yet
      }
      if (Date.now() > deadline) throw new Error(`next start did not answer within 60 s:\n${log}`);
      await new Promise((r) => setTimeout(r, 400));
    }
  });

  after(() => {
    server?.kill();
  });

  it("serves the homepage with its heading and title", () => {
    assert.match(html, /<title>[^<]*Pawfolio AI[^<]*<\/title>/);
    assert.match(html, /<h1[^>]*>[\s\S]*?same page\.[\s\S]*?<\/h1>/);
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, "exactly one h1");
  });

  it("shows the hedgehog logo in the header and sets headings in Nunito and text in Inter", async () => {
    const home = /<a[^>]*aria-label="Pawfolio AI home"[^>]*>([\s\S]*?)<\/a>/.exec(html);
    assert.ok(home, "home link missing");
    assert.match(home[1], /<img[^>]*(?:\/|%2F)brand(?:\/|%2F)pawfolio-ai-mascot\.webp/, "the hedgehog is not in the header");
    assert.match(home[1], /Vet Connect · Care More/);
    // next/font serves both fonts from this site; their @font-face rules live in the page's CSS.
    const sheets = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+\.css)"/g)].map((m) => m[1]);
    assert.ok(sheets.length > 0, "no stylesheets");
    let css = "";
    for (const href of sheets) css += await (await get(`${base}${href}`)).text();
    assert.match(css, /font-family:\s*["']?Inter["']?/);
    assert.match(css, /font-family:\s*["']?Nunito["']?/);
    assert.doesNotMatch(css, /font-family:\s*["']?(Spectral|Fraunces|Geist)["']?/, "old fonts are still loaded");
  });

  it("serves the favicon, PNG icon and Apple touch icon", async () => {
    assert.match(html, /<link rel="icon" href="\/favicon\.ico"/);
    assert.match(html, /<link rel="icon" href="\/icon\.png[^"]*" type="image\/png"/);
    assert.doesNotMatch(html, /icon\.svg/, "the old SVG icon is still linked");
    assert.match(html, /<link rel="apple-touch-icon" href="\/apple-icon\.png[^"]*"/);
    const ico = await get(`${base}/favicon.ico`);
    assert.equal(ico.status, 200);
    const bytes = Buffer.from(await ico.arrayBuffer());
    assert.equal(bytes.readUInt16LE(2), 1, "favicon.ico is not an icon file");
    assert.equal(bytes.readUInt16LE(4), 3, "favicon.ico should hold 16, 32 and 48 px");
    const png = await get(`${base}/icon.png`);
    assert.equal(png.status, 200);
    assert.match(png.headers.get("content-type") ?? "", /^image\/png/);
    const logo = await get(`${base}/brand/pawfolio-ai-logo.webp`);
    assert.equal(logo.status, 200);
    assert.match(logo.headers.get("content-type") ?? "", /^image\/webp/);
    const apple = await get(`${base}/apple-icon.png`);
    assert.equal(apple.status, 200);
    assert.match(apple.headers.get("content-type") ?? "", /^image\/png/);
  });

  it("links to the clinic login and the owner app", () => {
    assert.match(html, /href="\/clinic\/login"/);
    assert.match(html, /href="\/owner"/);
  });

  it("has every section the menu points to", () => {
    for (const id of ["top", "how", "clinics", "owners", "safety"]) assert.match(html, new RegExp(`id="${id}"`), id);
    for (const hash of ["#how", "#clinics", "#owners", "#safety"]) assert.match(html, new RegExp(`href="${hash}"`), hash);
  });

  it("shows the medical-device notice and no placeholder copy", () => {
    assert.match(html, /Decision support software, not a medical device\. It does not diagnose, prescribe, or recommend doses\./);
    assert.doesNotMatch(html, /lorem ipsum/i);
  });

  it("serves every homepage photo it references", async () => {
    // next/image writes the path URL-encoded (url=%2Flanding%2F...), plain <img> tags write it as is.
    const srcs = [...new Set([...html.matchAll(/(?:\/|%2F)landing(?:\/|%2F)([a-z0-9-]+\.jpg)/gi)].map((m) => `/landing/${m[1]}`))];
    assert.ok(srcs.length >= 6, `only ${srcs.length} photos referenced`);
    for (const src of srcs) {
      const r = await get(`${base}${src}`);
      assert.equal(r.status, 200, src);
      assert.match(r.headers.get("content-type") ?? "", /^image\/jpeg/, src);
    }
  });

  it("optimises the hero photo through next/image", async () => {
    const m = /\/_next\/image\?url=%2Flanding%2Fhero-dog\.jpg[^"\s]*/.exec(html);
    assert.ok(m, "hero photo is not served through next/image");
    const r = await get(`${base}${m[0].replaceAll("&amp;", "&")}`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get("content-type") ?? "", /^image\//);
  });

  it("serves the clinic sign-in app at /clinic/login without caching the page", async () => {
    const r = await get(`${base}/clinic/login`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get("cache-control") ?? "", /no-cache/);
    const page = await r.text();
    assert.match(page, /<title>Pawfolio AI Clinic<\/title>/);
    assert.match(page, /<div id="root"><\/div>/);
    assert.match(page, /fonts\.googleapis\.com\/css2\?[^"]*family=Inter:/);
    assert.match(page, /fonts\.googleapis\.com\/css2\?[^"]*family=Nunito:/);
    assert.match(page, /fonts\.googleapis\.com\/css2\?[^"]*family=Geist\+Mono/);
    assert.doesNotMatch(page, /Spectral|Fraunces/);
  });

  it("serves the clinic app's hedgehog favicon and Apple touch icon", async () => {
    const page = await (await get(`${base}/clinic/login`)).text();
    const icon = /<link rel="icon" type="image\/png" href="([^"]+)"/.exec(page);
    const touch = /<link rel="apple-touch-icon" href="([^"]+)"/.exec(page);
    assert.ok(icon && touch, "icon links missing");
    const fav = await get(`${base}${icon[1]}`);
    assert.equal(fav.status, 200, icon[1]);
    assert.match(fav.headers.get("content-type") ?? "", /^image\/png/);
    const png = await get(`${base}${touch[1]}`);
    assert.equal(png.status, 200, touch[1]);
    assert.match(png.headers.get("content-type") ?? "", /^image\/png/);
  });

  it("serves the clinic login photos", async () => {
    for (const name of ["vet.jpg", "dog.jpg", "cat.jpg"]) {
      const r = await get(`${base}/clinic-app/login/${name}`);
      assert.equal(r.status, 200, name);
      assert.match(r.headers.get("content-type") ?? "", /^image\/jpeg/, name);
    }
  });

  it("answers an unknown page with 404", async () => {
    const r = await get(`${base}/no-such-page-${Date.now()}`);
    assert.equal(r.status, 404);
  });
});
