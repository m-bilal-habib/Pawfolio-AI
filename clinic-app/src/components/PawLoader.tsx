import { PawPrint } from "lucide-react";

/** Calm loading state: paw prints walk across and fade. Respects reduced-motion (static prints). */
export function PawLoader({ label = "Loading", fullScreen = false }: { label?: string; fullScreen?: boolean }) {
  return (
    <div role="status" aria-live="polite" className={fullScreen ? "grid min-h-full place-items-center p-6" : "grid place-items-center py-16"}>
      <div className="flex flex-col items-center gap-5">
        <div className="relative h-14 w-44" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="absolute" style={{ left: `${i * 3.1}rem`, top: i % 2 ? "1.7rem" : "0", rotate: "12deg" }}>
              <PawPrint className="paw-step size-7 text-sage-deep" style={{ animationDelay: `${i * 0.3}s` }} />
            </div>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{label}…</p>
      </div>
    </div>
  );
}
