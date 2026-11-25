import { NavLink, Outlet } from "react-router-dom";
import { ClipboardList, Mic, Repeat, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/app/auth";

const items: { to: string; label: string; icon: LucideIcon }[] = [
  { to: "/clinic/queue", label: "Queue", icon: ClipboardList },
  { to: "/clinic/quick-visit", label: "Quick Visit", icon: Mic },
  { to: "/clinic/patients", label: "Patients", icon: Users },
  { to: "/clinic/follow-ups", label: "Follow-ups", icon: Repeat },
];

export function ClinicLayout() {
  const { enabled, signOut } = useAuth();
  return (
    <div data-mode="clinic" className="flex h-full bg-background">
      <aside className="hidden w-56 shrink-0 flex-col bg-sidebar p-3 text-sidebar-foreground md:flex">
        <div className="px-3 py-4 text-lg font-semibold">Pawfolio</div>
        <nav className="flex flex-col gap-1">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm",
                  isActive ? "bg-white/15 font-medium" : "opacity-80 hover:bg-white/10",
                )
              }
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
        {enabled && (
          <button onClick={signOut} className="mt-auto rounded-lg px-3 py-2 text-left text-sm opacity-80 hover:bg-white/10">
            Sign out
          </button>
        )}
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
