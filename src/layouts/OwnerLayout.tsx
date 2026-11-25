import { NavLink, Outlet } from "react-router-dom";
import { CalendarCheck, Clock, Share2, Stethoscope, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs: { to: string; label: string; icon: LucideIcon }[] = [
  { to: "/app/today", label: "Today", icon: CalendarCheck },
  { to: "/app/timeline", label: "Timeline", icon: Clock },
  { to: "/app/visits", label: "Visits", icon: Stethoscope },
  { to: "/app/share", label: "Share", icon: Share2 },
];

export function OwnerLayout() {
  return (
    <div data-mode="owner" className="mx-auto flex h-full max-w-md flex-col bg-background">
      <main className="flex-1 overflow-y-auto pb-20">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 mx-auto grid max-w-md grid-cols-4 border-t bg-card pb-[env(safe-area-inset-bottom)]">
        {tabs.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center gap-1 py-2.5 text-xs",
                isActive ? "font-semibold text-sage-deep" : "text-muted-foreground",
              )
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
