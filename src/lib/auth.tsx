"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { clearClinicSession } from "./clinic-session";
import type { Role } from "./data";

type AuthState = {
  clinicRole: Role | null;
  signInClinic: (role: Role) => void;
  signOutClinic: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

const ROLE_KEY = "pawfolio.clinicRole";
const roles: Role[] = ["Veterinarian", "Receptionist", "Assistant", "Admin"];

function readRole(): Role | null {
  if (typeof window === "undefined") return null;
  const saved = window.localStorage.getItem(ROLE_KEY);
  return roles.includes(saved as Role) ? (saved as Role) : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [clinicRole, setClinicRole] = useState<Role | null>(() => readRole());

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (clinicRole) window.localStorage.setItem(ROLE_KEY, clinicRole);
    else window.localStorage.removeItem(ROLE_KEY);
  }, [clinicRole]);

  const value = useMemo<AuthState>(
    () => ({
      clinicRole,
      signInClinic: (role) => setClinicRole(role),
      signOutClinic: () => {
        clearClinicSession(); // also ends the backend sign-in, if there is one
        setClinicRole(null);
      },
    }),
    [clinicRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

export const roleDisplayName: Record<Role, string> = {
  Veterinarian: "Dr. Ahmed",
  Receptionist: "Hina Asif",
  Assistant: "Bilal Khan",
  Admin: "Sana Malik",
};