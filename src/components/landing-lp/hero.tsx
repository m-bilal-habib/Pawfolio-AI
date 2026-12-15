"use client";

import Image from "next/image";
import { ArrowRight, Check, Clock, Heart, House, Mic, Pill, RefreshCw, ShieldCheck, Stethoscope } from "lucide-react";
import { FACTS, HERO, PHOTOS } from "./content";
import { PawMark, PortalLink, btn } from "./chrome";
import { ScrollSection, useHeroDepth } from "./motion";

const chipIcons = [ShieldCheck, Mic, RefreshCw];
const floatCard =
  "rounded-[18px] border border-lp-cocoa/[.07] bg-lp-cream shadow-[inset_0_1px_0_#fff,0_18px_30px_-16px_rgba(73,55,45,.42)]";

export function Hero() {
  const depth = useHeroDepth();
  return (
    <ScrollSection id="top" aria-labelledby="lp-hero-h" className="relative overflow-hidden bg-lp-butter pt-[clamp(36px,5vw,64px)]">
      <PawMark className="lp-par lp-d3 absolute top-[8%] left-[2.5%] hidden size-7 -rotate-20 text-lp-terra md:block" />
      <PawMark className="lp-par lp-d2 absolute top-[15%] left-[6.5%] hidden size-[18px] rotate-[14deg] text-lp-sage-soft md:block" />
      <PawMark className="lp-par lp-d3 absolute top-[6%] left-[46%] hidden size-[22px] rotate-[24deg] text-lp-terra md:block" />
      <Heart className="lp-par lp-d3 absolute top-[12%] right-[2.5%] hidden size-7 rotate-[14deg] text-lp-terra md:block" aria-hidden />

      <div className="lp-wrap relative flex flex-wrap items-end gap-[clamp(28px,4vw,56px)]">
        <div className="relative z-[2] min-w-0 flex-[1_1_460px] pb-[clamp(16px,4vw,64px)]">
          <p className="lp-kick flex items-center gap-2.5">
            <PawMark className="size-5 -rotate-[14deg] text-lp-terra" />
            {HERO.kicker}
          </p>
          <h1
            id="lp-hero-h"
            className="mt-3.5 font-serif text-[length:clamp(42px,5.4vw,70px)] leading-[1.02] font-bold tracking-[-.02em] text-balance text-lp-cocoa"
          >
            {HERO.titleLead}{" "}
            <span className="relative whitespace-nowrap font-semibold italic">
              {HERO.titleEmphasis}
              <svg
                aria-hidden="true"
                viewBox="0 0 200 14"
                preserveAspectRatio="none"
                className="absolute bottom-[-.1em] left-[2%] h-[.22em] w-[94%] fill-none stroke-lp-terra stroke-[6] [stroke-linecap:round]"
              >
                <path d="M3 10C50 3 140 1 197 7" />
              </svg>
            </span>
          </h1>
          <p className="mt-[22px] max-w-[520px] text-[length:clamp(16px,1.3vw,18px)] leading-relaxed text-lp-cocoa-soft">{HERO.body}</p>
          <div className="mt-[30px] flex flex-wrap gap-3">
            <PortalLink to="clinic" className={btn("dark", "lg")}>
              <Stethoscope className="size-5" aria-hidden />
              {HERO.clinicCta}
            </PortalLink>
            <PortalLink to="owner" className={btn("light", "lg")}>
              <House className="size-5" aria-hidden />
              {HERO.ownerCta}
            </PortalLink>
          </div>
          <p className="mt-3 flex items-center gap-[7px] text-[13.5px] leading-normal text-lp-cocoa-soft">
            <Clock className="size-[15px] flex-none text-lp-moss" aria-hidden />
            {HERO.helper}
          </p>
          <ul className="mt-[26px] flex flex-wrap gap-2.5">
            {HERO.chips.map((chip, i) => {
              const Icon = chipIcons[i] ?? ShieldCheck;
              return (
                <li
                  key={chip}
                  className="inline-flex items-center gap-[7px] rounded-full border border-lp-cocoa/10 bg-lp-cream px-[13px] py-2 text-[13px] font-semibold text-lp-cocoa"
                >
                  <Icon className="size-4 text-lp-moss" aria-hidden />
                  {chip}
                </li>
              );
            })}
          </ul>
        </div>

        <div {...depth} className="relative h-[clamp(460px,46vw,640px)] min-w-0 flex-[1_1_460px]">
          <div aria-hidden="true" className="lp-par lp-d1 absolute top-[12%] right-[-6%] bottom-[2%] left-[8%] rounded-[46%_54%_42%_58%/52%_40%_60%_48%] bg-lp-mist" />
          <div aria-hidden="true" className="lp-par lp-d4 absolute top-[1%] left-[3%] hidden size-[130px] rounded-full border-[2.5px] border-dashed border-lp-terra md:block" />
          <div className="lp-par lp-d1 absolute top-[3%] right-[8%] bottom-0 left-[16%] overflow-hidden rounded-[999px_999px_40px_40px] bg-lp-sun shadow-[0_0_0_8px_#FFF9F2,0_50px_80px_-44px_rgba(73,55,45,.6)]">
            <Image
              src={PHOTOS.heroDog.src}
              alt={PHOTOS.heroDog.alt}
              fill
              priority
              sizes="(min-width: 1024px) 440px, 80vw"
              className="object-cover object-[50%_20%]"
            />
          </div>
          <div className="lp-par lp-d3 absolute bottom-[5%] left-0 z-[2] aspect-square w-[clamp(108px,12vw,168px)] overflow-hidden rounded-full shadow-[0_0_0_7px_#FFF9F2,0_26px_40px_-22px_rgba(73,55,45,.55)]">
            <Image src={PHOTOS.heroCat.src} alt={PHOTOS.heroCat.alt} fill sizes="168px" className="object-cover" />
          </div>

          <div className="lp-par lp-d3 absolute right-[-3%] bottom-[31%] z-[3] md:top-[52%] md:right-auto md:bottom-auto md:left-[-4%]">
            <div className="lp-bob -rotate-[4deg]">
              <div className={`${floatCard} px-3.5 py-3`}>
                <p className="text-[11px] leading-tight font-bold tracking-[.06em] text-lp-cocoa-soft uppercase">SOAP · Bella, 3 yrs</p>
                <p className="mt-[9px] flex items-center gap-[7px] font-display text-[13px] leading-none font-semibold text-lp-cocoa">
                  <span className="rounded-full bg-lp-beige px-2.5 py-[7px]">AI draft</span>
                  <ArrowRight className="size-4 text-lp-terra-ink" aria-hidden />
                  <span className="inline-flex items-center gap-[5px] rounded-full bg-lp-moss px-2.5 py-[7px] text-lp-cream">
                    <Check className="size-3.5 stroke-[3]" aria-hidden />
                    Vet confirmed
                  </span>
                </p>
              </div>
            </div>
          </div>

          <div className="lp-par lp-d3 absolute top-[40%] right-[-5%] z-[3] hidden md:block">
            <div className="lp-bob lp-bob-slow rotate-[3deg]">
              <div className={`${floatCard} flex items-center gap-3 py-3 pr-4 pl-3`}>
                <span className="grid size-10 flex-none place-items-center rounded-xl bg-lp-blush text-lp-cocoa">
                  <Pill className="size-5" aria-hidden />
                </span>
                <span>
                  <b className="block font-display text-sm leading-tight font-semibold text-lp-cocoa">Amoxicillin · 1 ml · 2×/day</b>
                  <span className="mt-[3px] flex items-center gap-[5px] text-[12.5px] font-medium text-lp-cocoa-soft">
                    <Clock className="size-[13px]" aria-hidden />
                    Next dose 8:00 AM
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="lp-par lp-d2 absolute right-0 bottom-[13%] z-[3] md:bottom-[15%]">
            <div className="lp-bob -rotate-2 [animation-delay:-1.5s]">
              <div className={`${floatCard} flex items-center gap-2.5 py-2.5 pr-4 pl-2.5`}>
                <span className="grid size-[38px] flex-none place-items-center rounded-full bg-lp-moss font-display text-[13px] font-bold text-lp-cream">DS</span>
                <span>
                  <b className="block font-display text-sm leading-tight font-semibold text-lp-cocoa">Examined by Dr. Salim</b>
                  <span className="mt-0.5 flex items-center gap-[5px] text-[12.5px] font-medium text-lp-cocoa-soft">
                    Today, 10:40 AM · Verified
                    <Check className="size-[13px] stroke-[3] text-lp-moss" aria-hidden />
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="lp-par lp-d3 absolute top-[12%] left-[-2%] z-[3] hidden md:block">
            <div className="lp-bob lp-bob-slow -rotate-[5deg]">
              <div className="flex items-center gap-2.5 rounded-full bg-lp-cocoa py-[7px] pr-[15px] pl-[7px] text-lp-cream shadow-[0_18px_30px_-16px_rgba(42,33,28,.6)]">
                <span className="grid size-[30px] flex-none place-items-center rounded-full bg-lp-terra text-lp-espresso">
                  <Mic className="size-4" aria-hidden />
                </span>
                <Waveform heights={[9, 19, 13, 22, 11, 17]} className="h-[22px] text-[#F8DFA0]" />
                <span className="font-display text-[12.5px] font-semibold">Recording · اردو</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 90"
        preserveAspectRatio="none"
        className="absolute bottom-[-1px] left-0 z-[4] block h-[clamp(44px,6vw,90px)] w-full"
      >
        <path d="M0 46C200 92 420 96 720 58S1240 0 1440 40V91H0Z" fill="#F7F4EA" />
      </svg>
    </ScrollSection>
  );
}

/** Animated recording bars (still when reduced motion is on). */
export function Waveform({ heights, className = "" }: { heights: number[]; className?: string }) {
  return (
    <span aria-hidden="true" className={`lp-bars flex items-center gap-[3px] ${className}`}>
      {heights.map((h, i) => (
        <i key={i} style={{ height: h, animationDelay: `${-((i * 0.27) % 1.2).toFixed(2)}s` }} />
      ))}
    </span>
  );
}

export function Facts() {
  return (
    <section aria-label="Pawfolio at a glance" className="relative pt-[clamp(20px,3vw,40px)]">
      <div className="lp-wrap">
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(220px,1fr))] sm:gap-3.5">
          {FACTS.map((f, i) => (
            <li
              key={f.label}
              className={`lp-rv lp-s${i} flex flex-col items-start gap-1.5 rounded-[22px] border border-lp-cocoa/[.07] bg-lp-cream p-4 sm:flex-row sm:items-center sm:gap-4 sm:px-[22px] sm:py-5`}
            >
              <b className={`flex-none font-serif text-[46px] leading-none font-bold tracking-[-.02em] ${f.value === "0" ? "text-lp-terra-ink" : "text-lp-cocoa"}`}>
                {f.value}
                {f.unit && <span className="text-[22px] tracking-normal"> {f.unit}</span>}
              </b>
              <span className="text-sm leading-snug text-lp-cocoa-soft">{f.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
