// Homepage copy, routes and photos. Plain data with no JSX and no "@/" imports, so the unit tests in tests/unit can load
// this file directly with node --test. Every product statement here must be true of Pawfolio today.

export const ROUTES = { home: "/", clinicLogin: "/clinic/login", owner: "/owner" } as const;

/** Section anchors used by the navigation and the footer. */
export const SECTION_IDS = ["top", "how", "clinics", "owners", "safety"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export const NAV_LINKS: readonly { label: string; href: `#${SectionId}` }[] = [
  { label: "How It Works", href: "#how" },
  { label: "For Clinics", href: "#clinics" },
  { label: "For Pet Owners", href: "#owners" },
  { label: "Safety", href: "#safety" },
];

export const PORTALS = {
  clinic: { label: "Clinic Login", href: ROUTES.clinicLogin },
  owner: { label: "Pet Owner Login", href: ROUTES.owner },
} as const;

export const HERO = {
  kicker: "AI drafts, the veterinarian decides",
  titleLead: "The exam room and home, finally on the",
  titleEmphasis: "same page.",
  body:
    "Vets talk through the consultation in English or Urdu and Pawfolio drafts the SOAP note. Once the vet confirms it, pet parents get the dose schedule, vaccine reminders and visit PDF at home.",
  clinicCta: "Clinic Login / Start a Clinic",
  ownerCta: "Pet Owner Login",
  helper: "New clinic? Sign in with your email to set up in 2 minutes.",
  chips: ["AI drafts, the vet decides", "English & اردو", "Live clinic ↔ owner sync"],
} as const;

export type Photo = { src: string; alt: string; width: number; height: number };

/** Free-licence Unsplash photos stored in public/landing. Swap any file for the clinic's own photos. */
export const PHOTOS = {
  heroDog: { src: "/landing/hero-dog.jpg", alt: "A smiling black and white dog sitting against a sunny yellow backdrop", width: 1000, height: 1250 },
  heroCat: { src: "/landing/hero-cat.jpg", alt: "A ginger and white cat sitting on a mustard backdrop", width: 520, height: 520 },
  doors: { src: "/landing/doors.jpg", alt: "A tabby cat and a tricolour puppy resting together on sunny grass", width: 1300, height: 1000 },
  owner: { src: "/landing/owner.jpg", alt: "A pet parent kissing her smiling golden retriever on a forest path", width: 1100, height: 1100 },
  vet: { src: "/landing/vet.jpg", alt: "A veterinarian in a white coat examining a black and tan dachshund", width: 1000, height: 1100 },
  ctaDog: { src: "/landing/cta-dog.jpg", alt: "A smiling yellow Labrador looking up at the camera", width: 520, height: 520 },
  ctaCat: { src: "/landing/cta-cat.jpg", alt: "An Abyssinian cat with golden eyes in a green garden", width: 520, height: 520 },
  puppy: { src: "/landing/m-puppy.jpg", alt: "A golden retriever puppy on a teal lead walking across an autumn lawn", width: 600, height: 600 },
  toller: { src: "/landing/m-toller.jpg", alt: "A copper-coated retriever smiling in a meadow", width: 600, height: 600 },
  orangeCat: { src: "/landing/m-orange.jpg", alt: "A ginger and white cat with green eyes", width: 600, height: 600 },
  greyCat: { src: "/landing/m-grey.jpg", alt: "A grey British Shorthair cat with amber eyes", width: 600, height: 600 },
  kitten: { src: "/landing/m-kitten.jpg", alt: "A cream kitten with blue eyes walking through grass", width: 600, height: 600 },
} as const satisfies Record<string, Photo>;

export const FACTS = [
  { value: "2", unit: "", label: "languages for dictation: English and Urdu" },
  { value: "1", unit: "", label: "shared record from the exam room to home" },
  { value: "0", unit: "", label: "notes saved without a vet's confirmation" },
  { value: "2", unit: "min", label: "to set up a clinic with one email" },
] as const;

export const DOORS = {
  kicker: "two doors, one record",
  title: "Pick your door. Both open onto the same history.",
  body:
    "Clinics write the medical record and pet parents live with it. Pawfolio keeps both on one verified history, so what the vet confirms in the exam room is exactly what shows up on the phone at home.",
  clinic: {
    title: "For veterinary clinics",
    body: "One clinic login, a profile for every vet on duty, the AI Scribe and one global patient history.",
  },
  owner: {
    title: "For pet parents",
    body: "Book visits, follow every dose at home and keep vaccines and SOAP PDFs in your pocket.",
  },
} as const;

export type LoopIcon = "mic" | "soap" | "shield" | "pill" | "folder";
export const CARE_LOOP: readonly { step: string; title: string; body: string; icon: LoopIcon; tag?: string }[] = [
  { step: "01", title: "Record visit", body: "Voice or upload, in English or Urdu.", icon: "mic" },
  { step: "02", title: "AI drafts SOAP", body: "Structured notes, medicines and follow-ups.", icon: "soap" },
  { step: "03", title: "Vet confirms", body: "The doctor on duty reviews and signs.", icon: "shield", tag: "Doctor on duty" },
  { step: "04", title: "Home care plan", body: "Dose schedule and reminders, synced live.", icon: "pill", tag: "8:00 AM" },
  { step: "05", title: "Lifetime record", body: "Vaccines, visit history and SOAP PDFs.", icon: "folder", tag: "SOAP PDF" },
];

/** The consultation story: one example visit, from dictation to the plan at home (no real patient or doctor). */
export const STORY = {
  kicker: "one visit, start to finish",
  title: "Watch a consultation become care at home.",
  body: "Scroll to follow an example visit: the vet speaks, Pawfolio drafts, the vet confirms, and the family gets a calm plan.",
  steps: ["1 · Spoken", "2 · Verified", "3 · At home"],
  transcript: [
    { lang: "URDU", text: "“Do din se khaansi hai, khana theek kha rahi hai.”" },
    { lang: "ENGLISH", text: "“Temp 38.9. Amoxicillin 1 ml, twice a day for 7 days.”" },
  ],
  tokens: ["cough · 2 days", "38.9 °C", "1 ml · 2×/day"],
  soap: [
    { key: "S", text: "Cough for 2 days; eating normally." },
    { key: "O", text: "Temp 38.9 °C; mild throat sensitivity." },
    { key: "A", text: "Vet's assessment: suspected kennel cough." },
    { key: "P", text: "Amoxicillin 1 ml, 2×/day for 7 days. Recheck Friday." },
  ],
  home: [
    { icon: "pill", title: "Amoxicillin · 1 ml", detail: "8:00 AM and 8:00 PM · 7 days" },
    { icon: "calendar", title: "Recheck with the same doctor", detail: "Friday, 10:30 AM" },
    { icon: "syringe", title: "Rabies booster", detail: "Reminder set for March" },
    { icon: "download", title: "Visit SOAP PDF", detail: "Ready to download" },
  ],
} as const;

export const SAFETY = {
  kicker: "our safety promise",
  title: "AI drafts. The veterinarian decides.",
  body: "Pawfolio never diagnoses on its own. Every SOAP note, medicine and vaccine stays a draft until a licensed vet reviews and confirms it.",
  points: [
    "Nothing enters the record without a vet's confirmation.",
    "Every visit is signed by the doctor on duty.",
    "Monday's notes and another doctor's Friday follow-up share one history.",
  ],
} as const;

export const CAPABILITIES = {
  kicker: "what's inside",
  titleLead: "Built for modern",
  titleEmphasis: "veterinary care",
  body: "Four tools on one shared record, so nobody types the same visit twice.",
  scribe: { title: "Voice-to-SOAP Scribe", body: "Turns spoken consultations into verified SOAP notes and auto-created pet profiles." },
  hub: { title: "Multi-Doctor Clinic Hub", body: "One clinic login with instant doctor switching and shared patient histories." },
  booking: { title: "Live Booking & Sync", body: "Pet owners book visits; clinics confirm or suggest a new time in real time." },
  companion: { title: "Pet Parent Companion", body: "Clear daily medication logs, vaccine alerts and downloadable SOAP PDFs." },
} as const;

export type Audience = "clinic" | "owner";

/** What each side gets, shown in the "two views" section. */
export const VIEWS: Record<Audience, { tab: string; points: readonly string[] }> = {
  clinic: {
    tab: "For clinics",
    points: [
      "Dictate while you examine, in English or Urdu.",
      "Switch between the clinic's doctors without signing out.",
      "Confirm or suggest a new time for every booking request.",
    ],
  },
  owner: {
    tab: "For pet parents",
    points: [
      "See today's doses with the exact times to give them.",
      "Get a reminder before each vaccine is due.",
      "Download the visit PDF the vet confirmed.",
    ],
  },
};

export type Testimonial = { audience: Audience; quote: string; name: string; detail: string };

/**
 * Real quotes from partner clinics and pet parents. Leave the list empty until a quote is approved for publishing:
 * an empty list shows the product points only, never invented praise.
 */
export const TESTIMONIALS: readonly Testimonial[] = [];

/** Drops unfinished entries: blank fields or bracketed placeholders such as "[Dr. Full Name]". */
export function publishableTestimonials(list: readonly Testimonial[]): Testimonial[] {
  const ready = (s: string) => s.trim().length > 0 && !/[[\]]/.test(s) && !/lorem ipsum/i.test(s);
  return list.filter((t) => ready(t.quote) && ready(t.name) && ready(t.detail));
}

export const CTA = {
  kicker: "your next visit",
  title: "Ready to give every pet one clear record?",
  body: "Clinics sign in with one email and are set up in about two minutes. Pet parents open the app to book visits and follow every dose.",
  clinicCta: "Start / Sign In as a Clinic",
  ownerCta: "Open Pet Owner App",
  chips: ["Visit verified by the vet", "Vaccine reminder sent", "New time suggested · 4:30 PM"],
} as const;

export type Moment =
  | { kind: "photo"; photo: keyof typeof PHOTOS; caption: string }
  | { kind: "note"; tone: "sage" | "blush"; title: string; detail: string };

export const MOMENTS: readonly Moment[] = [
  { kind: "photo", photo: "toller", caption: "Rusty" },
  { kind: "note", tone: "sage", title: "Visit 14 verified", detail: "Signed by the doctor on duty" },
  { kind: "photo", photo: "orangeCat", caption: "Mano" },
  { kind: "photo", photo: "greyCat", caption: "Smoky" },
  { kind: "note", tone: "blush", title: "Rabies booster due", detail: "Reminder set for March" },
  { kind: "photo", photo: "kitten", caption: "Laila" },
];

export const FOOTER = {
  blurb: "Veterinary records software for clinics and pet parents in Pakistan. One shared, verified medical record from the exam room to home.",
  notice: "Decision support software, not a medical device. It does not diagnose, prescribe, or recommend doses.",
  credit: "Photos: Unsplash · Made for vet clinics and pet parents in Pakistan",
} as const;
