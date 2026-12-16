// The Pawfolio AI hedgehog logo (built from brand-src/pawfolio-ai-logo.jpg by scripts/build-brand-assets.mjs).
import logoUrl from "@/assets/brand/pawfolio-ai-logo.webp";
import mascotUrl from "@/assets/brand/pawfolio-ai-mascot.webp";
import { cn } from "@/lib/utils";

/** The full logo: the hedgehog holding the paw with the "Pawfolio AI" banner. Its text is the image's name. */
export function BrandLogo({ className }: { className?: string }) {
  return <img src={logoUrl} alt="Pawfolio AI" width={480} height={480} decoding="async" className={cn("h-auto select-none", className)} draggable={false} />;
}

/** The hedgehog on its own. Decorative unless a title is given. */
export function BrandMascot({ className, title }: { className?: string; title?: string }) {
  return (
    <img
      src={mascotUrl}
      alt={title ?? ""}
      aria-hidden={title ? undefined : true}
      width={256}
      height={256}
      decoding="async"
      draggable={false}
      className={cn("h-auto object-contain select-none", className)}
    />
  );
}

/** Hedgehog plus the "Pawfolio AI" wordmark (and optionally the tagline). */
export function BrandLockup({ className = "", tone = "ink", tagline = false }: { className?: string; tone?: "ink" | "light"; tagline?: boolean }) {
  const light = tone === "light";
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMascot className="size-11 flex-none drop-shadow-sm" />
      <span className="leading-none">
        <span className={cn("font-display text-[22px] font-black tracking-[-.01em]", light ? "text-white" : "text-[#1b3b2b]")}>
          Pawfolio <span className={light ? "text-[#5fd3c6]" : "text-teal-deep"}>AI</span>
        </span>
        {tagline && <span className={cn("mt-1 block text-[11px] font-medium", light ? "text-white/75" : "text-muted-foreground")}>Vet Connect · Care More</span>}
      </span>
    </span>
  );
}
