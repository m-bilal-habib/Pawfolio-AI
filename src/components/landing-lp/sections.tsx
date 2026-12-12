"use client";

import Image from "next/image";
import {
  ArrowRight,
  Bell,
  CalendarCheck,
  Check,
  Download,
  FileText,
  FolderHeart,
  Heart,
  House,
  Mic,
  Pill,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Syringe,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useState, type CSSProperties } from "react";
import {
  CAPABILITIES,
  CARE_LOOP,
  CTA,
  DOORS,
  MOMENTS,
  PHOTOS,
  SAFETY,
  STORY,
  TESTIMONIALS,
  VIEWS,
  publishableTestimonials,
  type Audience,
  type LoopIcon,
} from "./content";
import { PawMark, PortalLink, btn } from "./chrome";
import { Waveform } from "./hero";
import { ScrollSection, StoryProgress, useTilt } from "./motion";

const card = "rounded-3xl border border-lp-cocoa/[.07] bg-lp-cream";
const badge =
  "flex items-center gap-2 rounded-full bg-lp-cream py-[9px] pr-3.5 pl-[9px] font-display text-[13px] font-extrabold text-lp-cocoa shadow-[0_16px_26px_-14px_rgba(73,55,45,.42)]";

/* ---------------------------------------------------------------- two doors */

export function Doors() {
  const tilt = useTilt();
  return (
    <ScrollSection id="owners" aria-labelledby="lp-doors-h" className="relative py-[clamp(56px,8vw,104px)]">
      <div className="lp-wrap flex flex-wrap items-center gap-[clamp(32px,5vw,64px)]">
        <div className="relative h-[clamp(320px,33vw,450px)] min-w-0 flex-[1_1_440px]">
          <div aria-hidden="true" className="lp-par lp-d1 absolute top-[8%] right-0 bottom-0 left-[8%] rounded-[52%_48%_44%_56%/48%_54%_46%_52%] bg-lp-mist" />
          <div className="absolute top-0 right-[6%] bottom-[6%] left-0 overflow-hidden rounded-[48%_52%_56%_44%/54%_46%_54%_46%] shadow-[0_40px_70px_-40px_rgba(73,55,45,.55)]">
            <Image src={PHOTOS.doors.src} alt={PHOTOS.doors.alt} fill sizes="(min-width: 1024px) 520px, 90vw" className="object-cover object-[62%_55%]" />
          </div>
          <div className="lp-par lp-d3 absolute top-[6%] left-[-2%] z-[2]">
            <div className={`lp-bob -rotate-[5deg] ${badge}`}>
              <span className="grid size-7 place-items-center rounded-full bg-lp-moss text-lp-cream">
                <Stethoscope className="size-[15px]" aria-hidden />
              </span>
              Clinic · Dr. Ali on duty
            </div>
          </div>
          <div className="lp-par lp-d2 absolute right-0 bottom-[2%] z-[2]">
            <div className={`lp-bob lp-bob-slow rotate-[4deg] ${badge}`}>
              <span className="grid size-7 place-items-center rounded-full bg-lp-blush text-lp-cocoa">
                <House className="size-[15px]" aria-hidden />
              </span>
              Home · 2 doses today
            </div>
          </div>
          <PawMark className="lp-par lp-d3 absolute top-0 right-[4%] size-6 rotate-20 text-lp-terra" />
        </div>
        <div className="min-w-0 flex-[1_1_440px]">
          <p className="lp-kick lp-rv">{DOORS.kicker}</p>
          <h2 id="lp-doors-h" className="lp-h2 lp-rv lp-s1 mt-2.5">
            {DOORS.title}
          </h2>
          <p className="lp-rv lp-s2 mt-4 max-w-[560px] text-[16.5px] leading-[1.65] text-lp-cocoa-soft">{DOORS.body}</p>
          <div className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
            <article {...tilt} className={`lp-tilt lp-rv lp-s2 flex flex-col gap-2.5 p-[22px] ${card}`}>
              <span className="grid size-[50px] place-items-center rounded-2xl bg-lp-moss text-lp-cream shadow-[inset_0_-3px_0_rgba(0,0,0,.15)]">
                <Stethoscope className="size-6" aria-hidden />
              </span>
              <h3 className="mt-1 font-display text-[19px] leading-tight font-extrabold">{DOORS.clinic.title}</h3>
              <p className="flex-1 text-[14.5px] leading-normal text-lp-cocoa-soft">{DOORS.clinic.body}</p>
              <PortalLink to="clinic" className={btn("dark", "sm", "mt-1.5 self-start")}>
                Clinic Login
                <ArrowRight className="size-4" aria-hidden />
              </PortalLink>
            </article>
            <article {...tilt} className={`lp-tilt lp-rv lp-s3 flex flex-col gap-2.5 p-[22px] ${card}`}>
              <span className="grid size-[50px] place-items-center rounded-2xl bg-lp-blush text-lp-cocoa shadow-[inset_0_-3px_0_rgba(0,0,0,.06)]">
                <House className="size-6" aria-hidden />
              </span>
              <h3 className="mt-1 font-display text-[19px] leading-tight font-extrabold">{DOORS.owner.title}</h3>
              <p className="flex-1 text-[14.5px] leading-normal text-lp-cocoa-soft">{DOORS.owner.body}</p>
              <PortalLink to="owner" className={btn("light", "sm", "mt-1.5 self-start")}>
                Pet Owner Login
                <ArrowRight className="size-4" aria-hidden />
              </PortalLink>
            </article>
          </div>
        </div>
      </div>
    </ScrollSection>
  );
}

/* ---------------------------------------------------------------- care loop */

const loopArt: Record<LoopIcon, { bg: string; dot: string; Icon: LucideIcon }> = {
  mic: { bg: "bg-lp-butter", dot: "bg-lp-cocoa text-lp-butter", Icon: Mic },
  soap: { bg: "bg-lp-blush", dot: "", Icon: FileText },
  shield: { bg: "bg-[#DDE7D9]", dot: "bg-lp-moss text-lp-cream", Icon: ShieldCheck },
  pill: { bg: "bg-[#FBE7C2]", dot: "bg-lp-terra text-lp-espresso", Icon: Pill },
  folder: { bg: "bg-[#EFE4D6]", dot: "bg-lp-cocoa text-lp-butter", Icon: FolderHeart },
};

const SOAP_BARS: [string, number][] = [
  ["S", 54],
  ["O", 40],
  ["A", 47],
  ["P", 34],
];

function LoopArt({ icon, tag }: { icon: LoopIcon; tag?: string }) {
  const art = loopArt[icon];
  if (icon === "soap") {
    return (
      <div className={`grid h-[118px] place-items-center rounded-[18px] ${art.bg}`}>
        <div className="grid -rotate-[4deg] gap-1.5 rounded-xl bg-lp-cream px-3 py-2.5 font-display text-[11px] font-black text-lp-moss shadow-[0_8px_16px_-8px_rgba(73,55,45,.4)]">
          {SOAP_BARS.map(([k, w]) => (
            <span key={k} className="flex items-center gap-[7px]">
              {k}
              <i className={`block h-1.5 rounded ${k === "P" ? "bg-lp-terra" : "bg-[#EADCC8]"}`} style={{ width: w }} />
            </span>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className={`relative flex h-[118px] items-center justify-center gap-2.5 rounded-[18px] ${art.bg}`}>
      <span className={`grid size-14 place-items-center rounded-full shadow-[inset_0_-3px_0_rgba(0,0,0,.2)] ${art.dot}`}>
        <art.Icon className="size-[26px]" aria-hidden />
      </span>
      {icon === "mic" && <Waveform heights={[12, 26, 18, 28, 14]} className="h-[30px] text-lp-terra" />}
      {tag && (
        <span className="absolute right-2.5 bottom-2.5 rounded-full bg-lp-cream px-[9px] py-[5px] font-display text-[11px] font-extrabold text-lp-moss-ink">
          {tag}
        </span>
      )}
    </div>
  );
}

export function CareLoop() {
  const tilt = useTilt();
  return (
    <ScrollSection id="how" aria-labelledby="lp-how-h" className="relative mx-[clamp(8px,1.5vw,20px)] rounded-[clamp(28px,4vw,56px)] bg-lp-beige py-[clamp(56px,7vw,92px)]">
      <PawMark className="lp-par lp-d3 absolute top-[12%] left-[5%] hidden size-[26px] -rotate-[18deg] text-lp-terra md:block" />
      <Heart className="lp-par lp-d2 absolute top-[10%] right-[6%] hidden size-7 rotate-[10deg] text-lp-moss md:block" aria-hidden />
      <div className="lp-wrap">
        <div className="lp-rv mx-auto max-w-[680px] text-center">
          <p className="lp-kick">how it works</p>
          <h2 id="lp-how-h" className="lp-h2 mt-2.5">
            The connected care loop
          </h2>
          <p className="mt-3.5 text-[17px] leading-relaxed text-lp-cocoa-soft">
            Five steps, one record. Every visit takes the same path from the exam room to the pet&apos;s home.
          </p>
        </div>
        <ol className="mt-11 grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-[18px]">
          {CARE_LOOP.map((s, i) => (
            <li key={s.step} {...tilt} className={`lp-tilt lp-rv lp-s${i} ${card} px-3.5 pt-3.5 pb-[22px]`}>
              <LoopArt icon={s.icon} tag={s.tag} />
              <p className="mx-1.5 mt-4 font-display text-xs font-black tracking-[.08em] text-lp-terra-ink">STEP {s.step}</p>
              <h3 className="mx-1.5 mt-1 font-display text-[19px] leading-tight font-extrabold">{s.title}</h3>
              <p className="mx-1.5 mt-1.5 text-sm leading-normal text-lp-cocoa-soft">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </ScrollSection>
  );
}

/* ---------------------------------------------------------------- consultation story */

// Each value below appears once --p passes a point in the story (see StoryProgress). In CSS: clamp(0, (p - start) * k, 1).
const after = (start: number, k = 8, floor = 0) => `clamp(${floor}, (var(--p) - ${start}) * ${k}, 1)`;
const homeIcons = { pill: Pill, calendar: CalendarCheck, syringe: Syringe, download: Download } as const;
const homeTint = ["bg-lp-blush", "bg-[#E6EEE3] text-lp-moss-ink", "bg-[#FBE7C2]", "bg-[#EFE4D6]"];

export function Story() {
  const tilt = useTilt();
  return (
    <ScrollSection
      aria-labelledby="lp-story-h"
      className="relative mx-[clamp(8px,1.5vw,20px)] mt-[clamp(14px,2vw,24px)] overflow-hidden rounded-[clamp(28px,4vw,56px)] bg-lp-forest py-[clamp(56px,7vw,96px)]"
    >
      <PawMark className="lp-par lp-d2 absolute -top-[30px] -right-10 size-[220px] rotate-[22deg] text-[#2C3C30]" />
      <div className="lp-wrap relative">
        <div className="lp-rv mx-auto max-w-[760px] text-center">
          <p className="lp-kick text-[#BFD3B8]">{STORY.kicker}</p>
          <h2 id="lp-story-h" className="lp-h2 mt-2.5 text-lp-cream">
            {STORY.title}
          </h2>
          <p className="mt-3.5 text-[17px] leading-relaxed text-[#D5DFD1]">{STORY.body}</p>
        </div>
        <StoryProgress className="mt-9">
          <div aria-hidden="true" className="mx-auto max-w-[860px]">
            <div className="relative h-1.5 overflow-hidden rounded-md bg-lp-cream/[.14]">
              <div className="absolute inset-y-0 left-0 rounded-md bg-lp-sage-soft" style={{ width: "calc(var(--p) * 100%)" }} />
            </div>
            <div className="mt-2.5 flex justify-between font-display text-[13px] font-extrabold text-[#CFDCCB]">
              {STORY.steps.map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
          </div>

          <div className="mt-[26px] flex flex-wrap items-stretch gap-6">
            <article {...tilt} className="lp-tilt relative z-[3] min-w-0 flex-[1_1_300px] rounded-[26px] bg-lp-cream p-6">
              <div className="flex items-center justify-between gap-2.5">
                <h3 className="flex items-center gap-2.5 font-display text-base leading-tight font-extrabold">
                  <span className="grid size-9 flex-none place-items-center rounded-full bg-lp-cocoa text-lp-butter">
                    <Mic className="size-[17px]" aria-hidden />
                  </span>
                  In the exam room
                </h3>
                <span className="rounded-full bg-lp-blush px-2.5 py-[5px] text-xs font-bold text-[#8E4A2F]">Rec 02:14</span>
              </div>
              <Waveform
                heights={[14, 30, 22, 44, 18, 36, 52, 26, 40, 16, 34, 48, 20, 38, 28, 46, 18, 30]}
                className="mt-5 mb-4 h-14 justify-center gap-[5px] text-lp-terra"
              />
              <div className="flex flex-col gap-2.5">
                {STORY.transcript.map((t) => (
                  <p key={t.lang} className="rounded-[16px_16px_16px_4px] bg-lp-ivory px-[13px] py-2.5 text-sm leading-normal">
                    <b className="block font-display text-[10.5px] font-black tracking-[.08em] text-lp-moss">{t.lang}</b>
                    {t.text}
                  </p>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {STORY.tokens.map((token, i) => {
                  const start = 0.06 + i * 0.04;
                  const end = 0.5 + i * 0.04;
                  const distance = 330 - i * 35;
                  const flight = `clamp(0, (var(--p) - ${start}) * 3, 1)`;
                  const style: CSSProperties = {
                    transform: `translate(calc(${flight} * var(--fx) * ${distance}px), calc(${flight} * var(--fy) * 150px))`,
                    opacity: `clamp(0, (${end} - var(--p)) * 6, 1)`,
                  };
                  return (
                    <span
                      key={token}
                      className="relative inline-flex rounded-full border-[1.5px] border-dashed border-[#CDB79C] px-[11px] py-1.5 font-display text-[12.5px] font-extrabold text-lp-cocoa-soft"
                    >
                      {token}
                      <span
                        aria-hidden="true"
                        style={style}
                        className="absolute -inset-[1.5px] flex items-center justify-center rounded-full bg-lp-terra text-lp-espresso shadow-[0_8px_16px_-8px_rgba(73,55,45,.5)]"
                      >
                        {token}
                      </span>
                    </span>
                  );
                })}
              </div>
            </article>

            <article
              {...tilt}
              className="lp-tilt relative z-[2] flex min-w-0 flex-[1_1_300px] flex-col rounded-[26px] bg-lp-cream p-6"
              style={{ opacity: `calc(.7 + .3 * ${after(0.1, 4)})` }}
            >
              <div className="flex items-center justify-between gap-2.5">
                <h3 className="flex items-center gap-2.5 font-display text-base leading-tight font-extrabold">
                  <span className="grid size-9 flex-none place-items-center rounded-xl bg-lp-blush text-lp-cocoa">
                    <FileText className="size-[17px]" aria-hidden />
                  </span>
                  SOAP note · Bella
                </h3>
                <span
                  className="rounded-full bg-lp-beige px-2.5 py-[5px] text-xs font-bold text-lp-cocoa"
                  style={{ opacity: `calc(1 - ${after(0.58)})` }}
                >
                  AI draft
                </span>
              </div>
              <ul className="mt-[18px] flex flex-1 flex-col gap-2.5">
                {STORY.soap.map((row, i) => (
                  <li key={row.key} className="flex items-start gap-3" style={{ opacity: after(0.26 + i * 0.06, 8, 0.15) }}>
                    <b className="grid size-[30px] flex-none place-items-center rounded-[10px] bg-[#E6EEE3] font-display text-sm font-black text-lp-moss-ink">
                      {row.key}
                    </b>
                    <span className="pt-[5px] text-sm leading-snug">{row.text}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-[18px] flex items-center justify-between gap-2.5 border-t border-dashed border-[#E2D3BF] pt-3.5">
                <span className="text-[12.5px] text-lp-cocoa-soft">Doctor on duty</span>
                <span
                  className="inline-flex -rotate-6 items-center gap-1.5 rounded-xl border-[2.5px] border-lp-moss px-[11px] py-[7px] font-display text-[12.5px] font-black tracking-[.05em] text-lp-moss-ink uppercase"
                  style={{ opacity: after(0.58), scale: `calc(1.5 - .5 * ${after(0.58)})` }}
                >
                  <Check className="size-3.5 stroke-[3]" aria-hidden />
                  Verified · Dr. Salim
                </span>
              </div>
            </article>

            <article
              {...tilt}
              className="lp-tilt relative min-w-0 flex-[1_1_300px] rounded-[26px] bg-lp-butter p-6"
              style={{ opacity: `calc(.7 + .3 * ${after(0.5, 4)})` }}
            >
              <h3 className="flex items-center gap-2.5 font-display text-base leading-tight font-extrabold">
                <span className="grid size-9 flex-none place-items-center rounded-xl bg-lp-moss text-lp-cream">
                  <House className="size-[17px]" aria-hidden />
                </span>
                At home · Bella&apos;s plan
              </h3>
              <ul className="mt-[18px] flex flex-col gap-[9px]">
                {STORY.home.map((item, i) => {
                  const Icon = homeIcons[item.icon];
                  const shown = after(0.6 + i * 0.08, 10);
                  return (
                    <li
                      key={item.title}
                      className="flex items-center gap-3 rounded-[14px] bg-lp-cream px-3 py-2.5"
                      style={{ opacity: shown, translate: `0 calc((1 - ${shown}) * 14px)` }}
                    >
                      <span className={`grid size-[34px] flex-none place-items-center rounded-[10px] text-lp-cocoa ${homeTint[i]}`}>
                        <Icon className="size-[17px]" aria-hidden />
                      </span>
                      <span>
                        <b className="block font-display text-sm leading-tight font-extrabold">{item.title}</b>
                        <span className="text-[12.5px] text-lp-cocoa-soft">{item.detail}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p
                className="mt-3.5 flex items-center gap-2 font-display text-[13px] font-extrabold text-lp-moss-ink"
                style={{ opacity: after(0.9, 12) }}
              >
                <RefreshCw className="size-4" aria-hidden />
                Synced to the owner app
              </p>
            </article>
          </div>
        </StoryProgress>
      </div>
    </ScrollSection>
  );
}

/* ---------------------------------------------------------------- safety */

export function Safety() {
  const tilt = useTilt();
  return (
    <ScrollSection id="safety" aria-labelledby="lp-safety-h" className="relative pt-[clamp(56px,7vw,96px)] pb-[clamp(40px,5vw,72px)]">
      <div className="lp-wrap">
        <div className="lp-rv flex flex-wrap overflow-hidden rounded-[clamp(26px,3vw,38px)] bg-[#E9DCCB] shadow-[0_30px_60px_-40px_rgba(73,55,45,.5)]">
          <div className="relative min-w-0 flex-[1_1_440px] overflow-hidden bg-lp-cocoa p-[clamp(30px,4.5vw,60px)] text-lp-cream">
            <PawMark className="lp-par lp-d2 absolute -top-[22px] -right-[26px] size-40 rotate-[24deg] text-[#553F34]" />
            <span className="relative grid size-14 place-items-center rounded-[18px] bg-lp-butter text-lp-cocoa shadow-[inset_0_-4px_0_rgba(0,0,0,.08)]">
              <ShieldCheck className="size-7" aria-hidden />
            </span>
            <p className="lp-kick relative mt-[22px] text-[#F3D3BD]">{SAFETY.kicker}</p>
            <h2 id="lp-safety-h" className="lp-h2 relative mt-2 text-[length:clamp(30px,3.4vw,44px)] text-white">
              {SAFETY.title}
            </h2>
            <p className="relative mt-4 max-w-[520px] text-[16.5px] leading-[1.65] text-[#EFE5DA]">{SAFETY.body}</p>
            <ul className="relative mt-[22px] flex flex-col gap-3 text-[15px] leading-snug">
              {SAFETY.points.map((p) => (
                <li key={p} className="flex items-start gap-2.5">
                  <span className="grid size-6 flex-none place-items-center rounded-full bg-lp-terra text-lp-espresso">
                    <Check className="size-3.5 stroke-[3]" aria-hidden />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
            <div className="relative mt-[30px] flex flex-wrap gap-3">
              <PortalLink to="clinic" className={btn("butter")}>
                Open Clinic Portal
                <ArrowRight className="size-4" aria-hidden />
              </PortalLink>
              <PortalLink to="owner" className={btn("outline")}>
                Open Owner App
              </PortalLink>
            </div>
          </div>
          <div className="relative min-h-[clamp(400px,40vw,540px)] min-w-0 flex-[1_1_400px]">
            <Image src={PHOTOS.owner.src} alt={PHOTOS.owner.alt} fill sizes="(min-width: 1024px) 560px, 100vw" className="object-cover object-[42%_50%]" />
            <div className="lp-par lp-d3 absolute right-[clamp(16px,3vw,32px)] bottom-[clamp(16px,3vw,32px)] w-[min(330px,calc(100%-32px))]">
              <div {...tilt} className="lp-tilt rounded-[22px] bg-lp-cream p-[18px] text-lp-cocoa">
                <div className="flex items-center justify-between gap-2.5">
                  <b className="font-display text-[15px] font-extrabold">Bella · today&apos;s visit</b>
                  <span className="inline-flex items-center gap-[5px] rounded-full bg-lp-moss px-2.5 py-[5px] font-display text-xs font-extrabold text-lp-cream">
                    <Check className="size-3 stroke-[3]" aria-hidden />
                    Verified
                  </span>
                </div>
                <ul className="mt-3.5 flex flex-col gap-2.5 text-[13.5px] leading-snug">
                  <li className="flex items-center gap-2.5">
                    <Pill className="size-[18px] text-lp-terra-ink" aria-hidden />
                    Amoxicillin · 1 ml · 2×/day · 7 days
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Bell className="size-[18px] text-lp-terra-ink" aria-hidden />
                    Next dose · 8:00 PM
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Stethoscope className="size-[18px] text-lp-moss" aria-hidden />
                    Confirmed by Dr. Salim · 10:46 AM
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ScrollSection>
  );
}

/* ---------------------------------------------------------------- capabilities */

function CapIcon({ Icon, tone }: { Icon: LucideIcon; tone: string }) {
  return (
    <span className={`grid size-14 place-items-center rounded-[18px] shadow-[inset_0_-4px_0_rgba(0,0,0,.12)] ${tone}`}>
      <Icon className="size-[26px]" aria-hidden />
    </span>
  );
}

export function Capabilities() {
  const tilt = useTilt();
  const capCard = "lp-tilt lp-rv rounded-[28px] bg-lp-cream";
  return (
    <ScrollSection
      id="clinics"
      aria-labelledby="lp-caps-h"
      className="relative mx-[clamp(8px,1.5vw,20px)] overflow-hidden rounded-[clamp(28px,4vw,56px)] bg-lp-beige py-[clamp(56px,7vw,96px)]"
    >
      <PawMark className="lp-par lp-d3 absolute top-[9%] right-[6%] hidden size-[26px] rotate-[18deg] text-lp-terra md:block" />
      <Heart className="lp-par lp-d2 absolute top-[11%] left-[5%] hidden size-7 -rotate-[10deg] text-lp-moss md:block" aria-hidden />
      <div className="lp-wrap">
        <div className="lp-rv mx-auto max-w-[700px] text-center">
          <p className="lp-kick">{CAPABILITIES.kicker}</p>
          <h2 id="lp-caps-h" className="lp-h2 mt-2.5">
            {CAPABILITIES.titleLead} <span className="text-lp-terra-ink">{CAPABILITIES.titleEmphasis}</span>
          </h2>
          <p className="mt-3.5 text-[17px] leading-relaxed text-lp-cocoa-soft">{CAPABILITIES.body}</p>
        </div>

        <div className="mt-11 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <article {...tilt} className={`${capCard} flex flex-wrap items-center gap-6 p-7 sm:col-span-2`}>
            <div className="min-w-0 flex-[1_1_230px]">
              <CapIcon Icon={Mic} tone="bg-lp-terra text-lp-espresso" />
              <h3 className="mt-[18px] font-display text-[22px] leading-tight font-extrabold">{CAPABILITIES.scribe.title}</h3>
              <p className="mt-2 text-[15px] leading-normal text-lp-cocoa-soft">{CAPABILITIES.scribe.body}</p>
            </div>
            <div aria-hidden="true" className="flex min-w-0 flex-[1_1_260px] flex-col gap-2.5 rounded-[20px] bg-lp-ivory p-4">
              <div className="flex items-center gap-2.5">
                <span className="grid size-[30px] flex-none place-items-center rounded-full bg-lp-cocoa text-lp-butter">
                  <Mic className="size-[15px]" />
                </span>
                <Waveform heights={[10, 22, 14, 26, 12, 20, 24, 9, 18, 22]} className="h-[26px] flex-1 text-lp-terra" />
                <span className="font-display text-xs font-extrabold text-[#8E4A2F]">02:14</span>
              </div>
              <div className="grid gap-[7px] rounded-[14px] bg-lp-cream px-3.5 py-3 text-[13px] leading-snug">
                {STORY.soap.map((row) => (
                  <span key={row.key} className="flex gap-[9px]">
                    <b className="font-display font-black text-lp-moss">{row.key}</b>
                    {row.text.split(";")[0].replace(/\.$/, "")}
                  </span>
                ))}
              </div>
              <span className="self-start rounded-full bg-lp-blush px-[11px] py-1.5 font-display text-xs font-extrabold text-lp-cocoa">
                Draft · waiting for Dr. Salim
              </span>
            </div>
          </article>

          <article {...tilt} className={`${capCard} lp-s1 flex flex-col gap-2.5 p-7`}>
            <CapIcon Icon={Users} tone="bg-lp-moss text-lp-cream" />
            <h3 className="mt-2 font-display text-[22px] leading-tight font-extrabold">{CAPABILITIES.hub.title}</h3>
            <p className="text-[15px] leading-normal text-lp-cocoa-soft">{CAPABILITIES.hub.body}</p>
            <div aria-hidden="true" className="mt-auto grid gap-2 pt-2">
              <span className="flex items-center gap-2.5 rounded-[14px] bg-[#EEF3EC] px-3 py-[9px] shadow-[inset_0_0_0_2px_#536B55]">
                <span className="grid size-[30px] flex-none place-items-center rounded-full bg-lp-moss font-display text-[11px] font-black text-lp-cream">DS</span>
                <b className="flex-1 font-display text-sm font-extrabold">Dr. Salim</b>
                <span className="font-display text-[11.5px] font-extrabold text-lp-moss-ink">On duty</span>
              </span>
              <span className="flex items-center gap-2.5 rounded-[14px] bg-lp-ivory px-3 py-[9px]">
                <span className="grid size-[30px] flex-none place-items-center rounded-full bg-lp-terra font-display text-[11px] font-black text-lp-espresso">DA</span>
                <b className="flex-1 font-display text-sm font-extrabold">Dr. Ali</b>
                <span className="text-[11.5px] font-semibold text-lp-cocoa-soft">Tap to switch</span>
              </span>
            </div>
          </article>

          <article {...tilt} className={`${capCard} flex flex-col gap-2.5 p-7`}>
            <CapIcon Icon={RefreshCw} tone="bg-[#F6D98B] text-lp-espresso" />
            <h3 className="mt-2 font-display text-[22px] leading-tight font-extrabold">{CAPABILITIES.booking.title}</h3>
            <p className="text-[15px] leading-normal text-lp-cocoa-soft">{CAPABILITIES.booking.body}</p>
            <ol aria-hidden="true" className="mt-auto grid gap-2 pt-2 text-[13.5px]">
              <li className="flex items-center gap-2.5">
                <span className="size-2.5 flex-none rounded-full bg-[#CDB79C]" />
                Owner requests Sat, 4:00 PM
              </li>
              <li className="flex items-center gap-2.5">
                <span className="size-2.5 flex-none rounded-full bg-lp-terra" />
                Clinic suggests 4:30 PM
              </li>
              <li className="flex items-center gap-2.5">
                <span className="-mx-1 grid size-[18px] flex-none place-items-center rounded-full bg-lp-moss text-lp-cream">
                  <Check className="size-[11px] stroke-[3.4]" />
                </span>
                <b className="font-display font-extrabold">Confirmed on both sides</b>
              </li>
            </ol>
          </article>

          <article {...tilt} className={`${capCard} lp-s1 flex flex-wrap overflow-hidden sm:col-span-2`}>
            <div className="relative min-h-[260px] min-w-0 flex-[1_1_260px]">
              <Image src={PHOTOS.puppy.src} alt={PHOTOS.puppy.alt} fill sizes="(min-width: 1024px) 380px, 90vw" className="object-cover object-[50%_85%]" />
              <span className="absolute top-3.5 left-3.5 rounded-full bg-lp-cream px-[11px] py-1.5 font-display text-[12.5px] font-extrabold">Coco · 4 mos</span>
            </div>
            <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-2.5 p-7">
              <CapIcon Icon={Smartphone} tone="bg-lp-sage-soft text-lp-forest" />
              <h3 className="mt-2 font-display text-[22px] leading-tight font-extrabold">{CAPABILITIES.companion.title}</h3>
              <p className="text-[15px] leading-normal text-lp-cocoa-soft">{CAPABILITIES.companion.body}</p>
              <div aria-hidden="true" className="mt-1.5 grid gap-2">
                <span className="flex items-center gap-2.5 rounded-[14px] bg-lp-ivory px-3 py-[9px] text-[13.5px]">
                  <span className="grid size-[22px] flex-none place-items-center rounded-full bg-lp-moss text-lp-cream">
                    <Check className="size-3 stroke-[3.4]" />
                  </span>
                  Dewormer given · 8:00 AM
                </span>
                <span className="flex items-center gap-2.5 rounded-[14px] bg-lp-ivory px-3 py-[9px] text-[13.5px]">
                  <span className="grid size-[22px] flex-none place-items-center rounded-full bg-lp-blush text-lp-cocoa">
                    <Bell className="size-3" />
                  </span>
                  Second puppy vaccine · next week
                </span>
              </div>
            </div>
          </article>
        </div>
      </div>
    </ScrollSection>
  );
}

/* ---------------------------------------------------------------- two views (and real quotes, once approved) */

export function Views() {
  const tilt = useTilt();
  const [tab, setTab] = useState<Audience>("clinic");
  const quotes = publishableTestimonials(TESTIMONIALS).filter((t) => t.audience === tab);
  const view = VIEWS[tab];
  return (
    <ScrollSection aria-labelledby="lp-views-h" className="relative overflow-hidden py-[clamp(56px,7vw,100px)]">
      <div className="lp-wrap flex flex-wrap items-center gap-[clamp(32px,5vw,64px)]">
        <div className="relative h-[clamp(340px,36vw,470px)] min-w-0 flex-[1_1_400px]">
          <div aria-hidden="true" className="lp-par lp-d1 absolute top-[8%] right-0 bottom-0 left-[10%] rounded-[44%_56%_52%_48%/56%_46%_54%_44%] bg-[#F3D9C4]" />
          <div className="absolute top-0 right-[8%] bottom-[6%] left-0 overflow-hidden rounded-[46%_54%_58%_42%/52%_44%_56%_48%] shadow-[0_40px_70px_-40px_rgba(73,55,45,.55)]">
            <Image src={PHOTOS.vet.src} alt={PHOTOS.vet.alt} fill sizes="(min-width: 1024px) 480px, 90vw" className="object-cover object-[55%_35%]" />
          </div>
          <div className="lp-par lp-d3 absolute bottom-[8%] left-0 z-[2]">
            <div className={`lp-bob -rotate-[4deg] ${badge}`}>
              <span className="grid size-7 place-items-center rounded-full bg-lp-moss text-lp-cream">
                <ShieldCheck className="size-[15px]" aria-hidden />
              </span>
              Signed by the vet on duty
            </div>
          </div>
          <Heart className="lp-par lp-d3 absolute right-[4%] bottom-[16%] size-7 -rotate-12 text-lp-terra" aria-hidden />
        </div>
        <div className="min-w-0 flex-[1_1_460px]">
          <p className="lp-kick lp-rv">for clinics &amp; pet parents</p>
          <h2 id="lp-views-h" className="lp-h2 lp-rv lp-s1 mt-2.5">
            One visit, seen from both sides of the door.
          </h2>
          <div role="group" aria-label="Show the view for" className="mt-[22px] inline-flex gap-1 rounded-full border border-lp-cocoa/10 bg-lp-cream p-[5px]">
            {(Object.keys(VIEWS) as Audience[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={tab === key}
                onClick={() => setTab(key)}
                className={`min-h-10 cursor-pointer rounded-full px-[18px] font-display text-sm font-extrabold transition-colors ${
                  tab === key ? "bg-lp-cocoa text-lp-cream" : "text-lp-cocoa hover:bg-lp-beige"
                }`}
              >
                {VIEWS[key].tab}
              </button>
            ))}
          </div>
          <div {...tilt} className={`lp-tilt mt-[22px] p-[clamp(22px,3vw,32px)] ${card}`}>
            <ul className="flex flex-col gap-3.5 text-[16px] leading-snug">
              {view.points.map((p) => (
                <li key={p} className="flex items-start gap-3">
                  <span className={`grid size-7 flex-none place-items-center rounded-full ${tab === "clinic" ? "bg-lp-moss text-lp-cream" : "bg-lp-terra text-lp-espresso"}`}>
                    <Check className="size-4 stroke-[3]" aria-hidden />
                  </span>
                  <span className="pt-0.5">{p}</span>
                </li>
              ))}
            </ul>
            {quotes.map((q) => (
              <figure key={q.name} className="mt-6 border-t border-dashed border-[#E2D3BF] pt-5">
                <blockquote className="font-accent text-[length:clamp(19px,1.7vw,22px)] leading-normal text-lp-cocoa italic">“{q.quote}”</blockquote>
                <figcaption className="mt-3 text-[13.5px] text-lp-cocoa-soft">
                  <b className="font-display text-[15px] font-extrabold text-lp-cocoa">{q.name}</b> · {q.detail}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>
    </ScrollSection>
  );
}

/* ---------------------------------------------------------------- final call to action */

export function FinalCta() {
  const chipIcons = [Check, Bell, CalendarCheck];
  const chipTint = ["bg-lp-moss text-lp-cream", "bg-lp-blush text-lp-cocoa", "bg-[#FBE7C2] text-lp-cocoa"];
  const chipShift = ["-rotate-3", "ml-7 rotate-2", "ml-2 -rotate-1"];
  return (
    <ScrollSection aria-labelledby="lp-cta-h" className="relative pt-[clamp(110px,11vw,150px)] pb-[clamp(40px,5vw,64px)]">
      <div className="lp-wrap">
        <div className="relative">
          <div className="relative z-[1] flex flex-wrap items-center gap-x-10 gap-y-6 rounded-[clamp(28px,3vw,40px)] border border-lp-cocoa/[.06] bg-lp-butter px-[clamp(26px,5vw,60px)] pt-[max(60px,calc(112px-4vw))] pb-[clamp(34px,5vw,60px)] shadow-[0_30px_60px_-40px_rgba(73,55,45,.45)]">
            <PawMark className="absolute bottom-[14%] left-[46%] hidden size-[22px] -rotate-[16deg] text-lp-terra md:block" />
            <div className="min-w-0 flex-[1_1_440px]">
              <p className="lp-kick">{CTA.kicker}</p>
              <h2 id="lp-cta-h" className="lp-h2 mt-2.5">
                {CTA.title}
              </h2>
              <p className="mt-3.5 max-w-[540px] text-[16.5px] leading-relaxed text-lp-cocoa-soft">{CTA.body}</p>
              <div className="mt-[26px] flex flex-wrap gap-3">
                <PortalLink to="clinic" className={btn("dark")}>
                  <Stethoscope className="size-5" aria-hidden />
                  {CTA.clinicCta}
                </PortalLink>
                <PortalLink to="owner" className={btn("light")}>
                  <House className="size-5" aria-hidden />
                  {CTA.ownerCta}
                </PortalLink>
              </div>
            </div>
            <div className="hidden min-w-0 flex-[0_1_300px] flex-col items-start gap-3 md:flex">
              {CTA.chips.map((chip, i) => {
                const Icon = chipIcons[i] ?? Check;
                return (
                  <span
                    key={chip}
                    className={`inline-flex items-center gap-2 rounded-2xl bg-lp-cream px-3.5 py-2.5 font-display text-sm font-extrabold shadow-[0_14px_24px_-16px_rgba(73,55,45,.45)] ${chipShift[i]}`}
                  >
                    <span className={`grid size-[26px] place-items-center rounded-full ${chipTint[i]}`}>
                      <Icon className="size-3.5" aria-hidden />
                    </span>
                    {chip}
                  </span>
                );
              })}
            </div>
          </div>
          <div className="lp-par lp-d2 absolute top-[calc(clamp(120px,13vw,176px)*-0.55)] right-[clamp(124px,17%,232px)] z-[2] aspect-square w-[clamp(120px,13vw,176px)] -rotate-6 overflow-hidden rounded-full shadow-[0_0_0_7px_#FFF9F2,0_28px_44px_-24px_rgba(73,55,45,.55)]">
            <Image src={PHOTOS.ctaDog.src} alt={PHOTOS.ctaDog.alt} fill sizes="176px" className="object-cover" />
          </div>
          <div className="lp-par lp-d1 absolute top-[calc(clamp(96px,10vw,136px)*-0.45)] right-[clamp(16px,4%,56px)] z-[2] aspect-square w-[clamp(96px,10vw,136px)] rotate-6 overflow-hidden rounded-full shadow-[0_0_0_7px_#FFF9F2,0_28px_44px_-24px_rgba(73,55,45,.55)]">
            <Image src={PHOTOS.ctaCat.src} alt={PHOTOS.ctaCat.alt} fill sizes="136px" className="object-cover" />
          </div>
        </div>
      </div>
    </ScrollSection>
  );
}

/* ---------------------------------------------------------------- pet moments strip */

const tile = "lp-moment relative h-[clamp(210px,19vw,270px)] w-[clamp(170px,16vw,220px)] flex-none overflow-hidden rounded-[28px]";

function MomentTiles({ hidden = false }: { hidden?: boolean }) {
  return (
    <div aria-hidden={hidden || undefined} className="flex gap-4 pr-4">
      {MOMENTS.map((m, i) => {
        if (m.kind === "photo") {
          const photo = PHOTOS[m.photo];
          return (
            <figure key={i} className={`${tile} bg-[#E9DCCB]`}>
              <Image src={photo.src} alt={hidden ? "" : photo.alt} fill sizes="220px" className="object-cover" />
              <figcaption className="absolute bottom-2.5 left-2.5 rounded-full bg-lp-cream px-2.5 py-1.5 font-display text-[12.5px] font-extrabold">
                {m.caption}
              </figcaption>
            </figure>
          );
        }
        const sage = m.tone === "sage";
        const Icon = sage ? ShieldCheck : Bell;
        return (
          <div key={i} className={`${tile} flex flex-col justify-between p-5 ${sage ? "bg-lp-moss text-lp-cream" : "bg-[#F3D9C4] text-lp-cocoa"}`}>
            <span className={`grid size-10 place-items-center rounded-[14px] bg-lp-cream ${sage ? "text-lp-moss" : "text-lp-terra-ink"}`}>
              <Icon className="size-5" aria-hidden />
            </span>
            <span>
              <b className="block font-display text-xl leading-tight font-black">{m.title}</b>
              <span className={`text-[13.5px] ${sage ? "text-[#E3EDE0]" : "text-lp-cocoa-soft"}`}>{m.detail}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function Moments() {
  return (
    <section aria-labelledby="lp-moments-h" className="relative pt-[clamp(16px,3vw,32px)]">
      <div className="lp-wrap flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1.5">
        <h2 id="lp-moments-h" className="lp-kick text-[length:clamp(20px,1.9vw,24px)]">
          little patients, long histories
        </h2>
        <p className="text-[14.5px] text-lp-cocoa-soft">Every pet gets one record that grows with each visit.</p>
      </div>
      <div className="mt-5 overflow-hidden pt-1.5 pb-3.5">
        <div className="lp-marquee">
          <MomentTiles />
          <MomentTiles hidden />
        </div>
      </div>
    </section>
  );
}
