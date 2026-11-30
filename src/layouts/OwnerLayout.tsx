import { NavLink, Outlet } from "react-router-dom";
import { CalendarCheck, Clock, Share2, Stethoscope, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { PetProvider, usePet } from "@/app/pet-context";
import { useAuth } from "@/app/auth";
import { useLiveSync } from "@/hooks/useLiveSync";

const tabs: { to: string; label: string; icon: LucideIcon }[] = [
  { to: "/app/today", label: "Today", icon: CalendarCheck },
  { to: "/app/timeline", label: "Timeline", icon: Clock },
  { to: "/app/visits", label: "Visits", icon: Stethoscope },
  { to: "/app/share", label: "Share", icon: Share2 },
];

function Header() {
  const { pet, pets, setPetId } = usePet();
  const { enabled, signOut } = useAuth();
  return (
    <header className="flex items-center justify-between px-4 pt-4">
      <div>
        <div className="text-lg font-semibold leading-tight">{pet.name}</div>
        <div className="text-xs capitalize text-muted-foreground">
          {[pet.breed ?? pet.species, pet.weightKg && `${pet.weightKg} kg`].filter(Boolean).join(" · ")}
        </div>
      </div>
      {enabled && (
        <button onClick={signOut} className="mr-2 text-xs text-muted-foreground underline">
          Sign out
        </button>
      )}
      {pets.length > 1 && (
        <select
          aria-label="Switch pet"
          value={pet.id}
          onChange={(e) => setPetId(e.target.value)}
          className="rounded-lg border bg-card px-2 py-1.5 text-sm"
        >
          {pets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
    </header>
  );
}

export function OwnerLayout() {
  useLiveSync();
  return (
    <div data-mode="owner" className="mx-auto flex h-full max-w-md flex-col bg-background">
      <PetProvider>
        <Header />
        <main className="flex-1 overflow-y-auto pb-24">
          <Outlet />
        </main>
      </PetProvider>
      <nav className="fixed inset-x-0 bottom-0 mx-auto grid max-w-md grid-cols-4 border-t bg-card pb-[env(safe-area-inset-bottom)]">
        {tabs.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn("flex flex-col items-center gap-1 py-2.5 text-xs", isActive ? "font-semibold text-sage-deep" : "text-muted-foreground")
            }
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
