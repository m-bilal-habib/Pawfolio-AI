"use client";

import Link from "next/link";
import { Menu, ShieldCheck, X } from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import { FOOTER, NAV_LINKS, PORTALS } from "./content";

/** The hedgehog from the Pawfolio AI logo (public/brand, built by scripts/build-brand-assets.mjs). Decorative. */
export function BrandMascot({ className = "" }: { className?: string }) {
  return <Image src="/brand/pawfolio-ai-mascot.webp" alt="" aria-hidden width={480} height={432} sizes="96px" className={`h-auto object-contain ${className}`} />;
}

/** The full logo: hedgehog, paw and the "Pawfolio AI" banner. */
export function BrandLogo({ className = "" }: { className?: string }) {
  return <Image src="/brand/pawfolio-ai-logo.webp" alt="Pawfolio AI" width={720} height={720} sizes="240px" className={`h-auto ${className}`} />;
}

/** Filled paw print used as decoration (the logo itself is BrandLogo). */
export function PawMark({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <ellipse cx="12" cy="16" rx="5.2" ry="4.4" />
      <ellipse cx="5.2" cy="10.2" rx="2.2" ry="2.8" />
      <ellipse cx="9.4" cy="6.2" rx="2.2" ry="2.9" />
      <ellipse cx="14.6" cy="6.2" rx="2.2" ry="2.9" />
      <ellipse cx="18.8" cy="10.2" rx="2.2" ry="2.8" />
    </svg>
  );
}

/**
 * Link to a portal. Both portals are separate single-page apps served through rewrites (see next.config.ts), so they
 * are never prefetched and always open as a full page.
 */
export function PortalLink({
  to,
  className = "",
  onClick,
  children,
}: {
  to: keyof typeof PORTALS;
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <Link href={PORTALS[to].href} prefetch={false} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}

const BTN_BASE = "lp-btn inline-flex items-center justify-center gap-2 rounded-full text-center font-display font-semibold leading-tight";
const BTN_SIZE = { sm: "min-h-11 px-[18px] text-sm", md: "min-h-12 px-6 text-[15px]", lg: "min-h-[52px] px-6 text-base" } as const;
const BTN_TONE = {
  dark: "bg-lp-cocoa text-lp-cream shadow-[inset_0_-3px_0_rgba(0,0,0,.28)]",
  light: "border-2 border-lp-moss bg-lp-cream text-lp-moss-ink",
  butter: "bg-lp-butter text-lp-cocoa shadow-[inset_0_-3px_0_rgba(0,0,0,.08)]",
  outline: "border-2 border-lp-cream bg-transparent text-lp-cream",
} as const;

/** Button classes: one tone and one size, so no two utilities fight over the same property. */
export function btn(tone: keyof typeof BTN_TONE, size: keyof typeof BTN_SIZE = "md", extra = "") {
  return `${BTN_BASE} ${BTN_SIZE[size]} ${BTN_TONE[tone]} ${extra}`.trim();
}

function Brand({ dark = false }: { dark?: boolean }) {
  return (
    <a href="#top" aria-label="Pawfolio AI home" className="group flex min-h-11 items-center gap-2.5">
      <BrandMascot className="w-12 -rotate-3 transition-transform duration-300 group-hover:rotate-0 motion-reduce:transform-none" />
      <span className="leading-none">
        <span className={`block font-display text-[25px] font-black tracking-[-.01em] ${dark ? "text-lp-cream" : "text-lp-cocoa"}`}>
          Pawfolio <span className={dark ? "text-[#7FD8CC]" : "text-lp-terra-ink"}>AI</span>
        </span>
        <span className={`mt-1 block text-[11px] font-semibold tracking-wide ${dark ? "text-lp-beige/70" : "text-lp-cocoa-soft"}`}>Vet Connect · Care More</span>
      </span>
    </a>
  );
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <header className="sticky top-0 z-50 border-b border-lp-cocoa/10 bg-lp-ivory">
      <div className="lp-wrap flex h-[72px] items-center justify-between gap-5">
        <Brand />
        <nav aria-label="Sections" className="hidden items-center gap-[14px] text-[15px] font-semibold lg:flex">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} className="inline-flex min-h-10 items-center rounded-full px-2 text-lp-cocoa transition-colors hover:text-lp-moss">
              {l.label}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-2.5 lg:flex">
          <PortalLink to="clinic" className={btn("dark", "sm")}>
            {PORTALS.clinic.label}
          </PortalLink>
          <PortalLink to="owner" className={btn("light", "sm")}>
            {PORTALS.owner.label}
          </PortalLink>
        </div>
        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-controls="lp-menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="lp-btn grid size-12 place-items-center rounded-full border border-lp-cocoa/15 bg-lp-cream text-lp-cocoa lg:hidden"
        >
          {open ? <X className="size-[22px]" aria-hidden /> : <Menu className="size-[22px]" aria-hidden />}
        </button>
      </div>
      {open && (
        <div
          id="lp-menu"
          className="absolute inset-x-0 top-full flex flex-col gap-1 border-b border-lp-cocoa/10 bg-lp-ivory px-[clamp(20px,4vw,40px)] pt-2.5 pb-6 shadow-[0_24px_30px_-22px_rgba(13,31,22,.4)] lg:hidden"
        >
          {NAV_LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              onClick={close}
              className="flex min-h-[50px] items-center border-b border-lp-cocoa/[.08] px-1.5 font-display text-[17px] font-semibold text-lp-cocoa"
            >
              {l.label}
            </a>
          ))}
          <PortalLink to="clinic" onClick={close} className={btn("dark", "md", "mt-3")}>
            {PORTALS.clinic.label}
          </PortalLink>
          <PortalLink to="owner" onClick={close} className={btn("light", "md", "mt-1.5")}>
            {PORTALS.owner.label}
          </PortalLink>
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="relative mt-[clamp(56px,6vw,90px)] bg-lp-espresso text-lp-beige">
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 80"
        preserveAspectRatio="none"
        className="absolute top-px left-0 block h-[clamp(36px,5vw,80px)] w-full -translate-y-full"
      >
        <path d="M0 80V44C180 6 360 0 560 22s420 50 620 30S1360 8 1440 20v60Z" fill="#10261A" />
      </svg>
      <div className="lp-wrap pt-[clamp(32px,4vw,52px)]">
        <div className="flex flex-wrap gap-x-14 gap-y-9">
          <div className="flex min-w-0 flex-[2_1_300px] items-start gap-5">
            <BrandLogo className="mt-1 hidden w-[120px] flex-none drop-shadow-[0_10px_14px_rgba(0,0,0,.35)] sm:block" />
            <div>
              <Brand dark />
              <p className="mt-3.5 max-w-[380px] text-[14.5px] leading-relaxed text-[#C4D3C4]">{FOOTER.blurb}</p>
            </div>
          </div>
          <FooterNav title="Explore" links={NAV_LINKS.map((l) => ({ label: l.label, href: l.href }))} />
          <nav aria-label="Portals" className="flex-[1_1_170px]">
            <h3 className="font-display text-[13px] font-semibold tracking-[.1em] text-[#7FD8CC] uppercase">Portals</h3>
            <ul className="mt-2.5 flex flex-col text-[14.5px]">
              <li>
                <PortalLink to="clinic" className="inline-flex min-h-10 items-center text-lp-beige hover:text-[#F8DFA0]">
                  Clinic Login
                </PortalLink>
              </li>
              <li>
                <PortalLink to="clinic" className="inline-flex min-h-10 items-center text-lp-beige hover:text-[#F8DFA0]">
                  Start a clinic
                </PortalLink>
              </li>
              <li>
                <PortalLink to="owner" className="inline-flex min-h-10 items-center text-lp-beige hover:text-[#F8DFA0]">
                  Pet Owner App
                </PortalLink>
              </li>
            </ul>
          </nav>
        </div>
        <p className="mt-8 flex items-start gap-2.5 rounded-2xl bg-[#214232] px-[18px] py-4 text-[13.5px] leading-relaxed text-[#DFE7DA]">
          <ShieldCheck className="mt-px size-[18px] flex-none text-lp-sage-soft" aria-hidden />
          {FOOTER.notice}
        </p>
        <div className="mt-6 flex flex-wrap justify-between gap-x-6 gap-y-2 border-t border-lp-beige/[.12] pt-5 text-[13px] text-[#C4D3C4]">
          <span>© {new Date().getFullYear()} Pawfolio AI</span>
          <span>{FOOTER.credit}</span>
        </div>
        <div aria-hidden="true" className="mt-[clamp(16px,2vw,28px)] overflow-hidden">
          <p className="-mb-[.18em] text-center font-display text-[length:clamp(64px,15vw,216px)] leading-[.8] font-black tracking-[-.03em] whitespace-nowrap text-[#1F4130]">
            Pawfolio
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterNav({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  return (
    <nav aria-label={title} className="flex-[1_1_150px]">
      <h3 className="font-display text-[13px] font-semibold tracking-[.1em] text-[#7FD8CC] uppercase">{title}</h3>
      <ul className="mt-2.5 flex flex-col text-[14.5px]">
        {links.map((l) => (
          <li key={l.href}>
            <a href={l.href} className="inline-flex min-h-10 items-center text-lp-beige hover:text-[#F8DFA0]">
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
