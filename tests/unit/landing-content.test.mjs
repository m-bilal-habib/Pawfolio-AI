// Homepage content and motion maths (src/components/landing-lp): routes, anchors, photos, wording rules and the
// numbers behind tilt and parallax. Pure modules, so no browser is needed. Run: npm run test:unit
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import * as content from "../../src/components/landing-lp/content.ts";
import { clamp, depthOffset, pointerRatio, sectionShift, tiltAngles } from "../../src/components/landing-lp/motion-math.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const LP = join(ROOT, "src/components/landing-lp");
const { ROUTES, SECTION_IDS, NAV_LINKS, PORTALS, HERO, PHOTOS, MOMENTS, FOOTER, TESTIMONIALS, publishableTestimonials } = content;

/** Every string in the content module, for the wording checks. */
function allText(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => allText(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => allText(v, out));
  return out;
}
const TEXT = allText(Object.fromEntries(Object.entries(content).filter(([, v]) => typeof v !== "function")));

describe("homepage routes and anchors", () => {
  it("links to the three real routes", () => {
    assert.deepEqual(ROUTES, { home: "/", clinicLogin: "/clinic/login", owner: "/owner" });
    assert.equal(PORTALS.clinic.href, "/clinic/login");
    assert.equal(PORTALS.owner.href, "/owner");
  });

  it("points every menu link at a section that exists", () => {
    assert.ok(NAV_LINKS.length >= 3);
    for (const link of NAV_LINKS) assert.ok(SECTION_IDS.includes(link.href.slice(1)), `${link.href} has no section`);
  });

  it("renders a section for every id", () => {
    const source = ["hero.tsx", "sections.tsx"].map((f) => readFileSync(join(LP, f), "utf8")).join("\n");
    for (const id of SECTION_IDS) assert.match(source, new RegExp(`id="${id}"`), `no element with id="${id}"`);
  });

  it("opens the owner app with a full page load (no client-side prefetch)", () => {
    const chrome = readFileSync(join(LP, "chrome.tsx"), "utf8");
    assert.match(chrome, /<Link[^>]*prefetch=\{false\}/);
    for (const file of ["hero.tsx", "sections.tsx", "Landing.tsx"]) {
      assert.doesNotMatch(readFileSync(join(LP, file), "utf8"), /href=["'{]\s*["']?\/owner/, `${file} links to /owner directly`);
    }
  });

  it("tells new clinics how to start", () => {
    assert.equal(HERO.helper, "New clinic? Sign in with your email to set up in 2 minutes.");
  });
});

describe("homepage photos", () => {
  const photos = Object.entries(PHOTOS);

  it("has a local file, alt text and a size for every photo", () => {
    assert.ok(photos.length >= 6);
    for (const [key, p] of photos) {
      assert.match(p.src, /^\/landing\/[a-z0-9-]+\.jpg$/, key);
      const file = join(ROOT, "public", p.src);
      assert.ok(existsSync(file), `${p.src} is missing`);
      assert.ok(statSync(file).size < 400 * 1024, `${p.src} is over 400 KB`);
      assert.ok(p.alt.trim().length >= 12, `${key} needs a real alt text`);
      assert.ok(Number.isInteger(p.width) && p.width > 0 && Number.isInteger(p.height) && p.height > 0, `${key} size`);
    }
  });

  it("only uses known photos in the moments strip", () => {
    for (const m of MOMENTS) if (m.kind === "photo") assert.ok(m.photo in PHOTOS, `${m.photo} is not a photo`);
  });

  it("ships the clinic login photos", () => {
    for (const name of ["vet.jpg", "dog.jpg", "cat.jpg"]) {
      const file = join(ROOT, "clinic-app/public/login", name);
      assert.ok(existsSync(file), `${name} is missing`);
      assert.ok(statSync(file).size < 400 * 1024, `${name} is over 400 KB`);
    }
  });
});

describe("homepage wording", () => {
  it("keeps the exact medical-device notice", () => {
    assert.equal(FOOTER.notice, "Decision support software, not a medical device. It does not diagnose, prescribe, or recommend doses.");
  });

  it("has no placeholder or shop copy", () => {
    for (const text of TEXT) {
      assert.doesNotMatch(text, /lorem|ipsum|\btodo\b|\btbd\b|\[[^\]]*\]/i, text);
      assert.doesNotMatch(text, /flash sale|grooming|\bshop\b|add to cart|\bcart\b/i, text);
    }
  });

  it("does not claim that the AI diagnoses", () => {
    for (const text of TEXT) assert.doesNotMatch(text, /\bAI (diagnoses|prescribes)\b/i, text);
  });

  it("ships no made-up testimonials", () => {
    assert.deepEqual(publishableTestimonials(TESTIMONIALS), [...TESTIMONIALS]);
  });
});

describe("publishableTestimonials", () => {
  const good = { audience: "clinic", quote: "We stopped retyping notes.", name: "Dr. Example", detail: "Lahore" };

  it("keeps complete quotes", () => {
    assert.deepEqual(publishableTestimonials([good]), [good]);
  });

  it("drops blank, bracketed and lorem-ipsum entries", () => {
    const bad = [
      { ...good, quote: "   " },
      { ...good, name: "" },
      { ...good, detail: "[city]" },
      { ...good, quote: "Lorem ipsum dolor sit amet" },
      { ...good, name: "[Vet name]" },
    ];
    assert.deepEqual(publishableTestimonials([...bad, good]), [good]);
  });

  it("returns an empty list for no input", () => {
    assert.deepEqual(publishableTestimonials([]), []);
  });
});

describe("motion maths", () => {
  const box = { left: 100, top: 50, width: 200, height: 100 };

  it("clamps", () => {
    assert.equal(clamp(5, 0, 1), 1);
    assert.equal(clamp(-5, 0, 1), 0);
    assert.equal(clamp(0.4, 0, 1), 0.4);
  });

  it("maps the pointer to -0.5..0.5 inside the box", () => {
    assert.deepEqual(pointerRatio(200, 100, box), { x: 0, y: 0 });
    assert.deepEqual(pointerRatio(100, 50, box), { x: -0.5, y: -0.5 });
    assert.deepEqual(pointerRatio(300, 150, box), { x: 0.5, y: 0.5 });
    assert.deepEqual(pointerRatio(9999, -9999, box), { x: 0.5, y: -0.5 });
  });

  it("returns null for an empty box or a bad pointer", () => {
    assert.equal(pointerRatio(1, 1, { ...box, width: 0 }), null);
    assert.equal(pointerRatio(1, 1, { ...box, height: -4 }), null);
    assert.equal(pointerRatio(Number.NaN, 1, box), null);
    assert.equal(pointerRatio(1, Number.POSITIVE_INFINITY, box), null);
  });

  it("tilts a card within its limits", () => {
    assert.deepEqual(tiltAngles({ x: 0.5, y: -0.5 }), { rx: 3.5, ry: 4 });
    assert.deepEqual(tiltAngles({ x: -0.5, y: 0.5 }), { rx: -3.5, ry: -4 });
    assert.deepEqual(tiltAngles({ x: 0.25, y: 0.1 }, 10, 10), { rx: -2, ry: 5 });
    assert.deepEqual(tiltAngles({ x: 4, y: -4 }), { rx: 3.5, ry: 4 });
  });

  it("rests flat without a pointer and never returns -0", () => {
    assert.deepEqual(tiltAngles(null), { rx: 0, ry: 0 });
    const flat = tiltAngles({ x: 0, y: 0 });
    assert.ok(Object.is(flat.rx, 0) && Object.is(flat.ry, 0));
  });

  it("scales hero depth to -1..1", () => {
    assert.deepEqual(depthOffset({ x: 0.5, y: -0.25 }), { mx: 1, my: -0.5 });
    assert.deepEqual(depthOffset(null), { mx: 0, my: 0 });
    assert.ok(Object.is(depthOffset({ x: -0, y: 0 }).mx, 0));
  });

  it("turns section progress into a -1..1 parallax shift", () => {
    assert.equal(sectionShift(0), 1);
    assert.equal(sectionShift(0.5), 0);
    assert.equal(sectionShift(1), -1);
    assert.equal(sectionShift(0.25), 0.5);
    assert.equal(sectionShift(-3), 1);
    assert.equal(sectionShift(7), -1);
    assert.equal(sectionShift(Number.NaN), 0);
    assert.ok(Object.is(sectionShift(0.5), 0));
  });
});
