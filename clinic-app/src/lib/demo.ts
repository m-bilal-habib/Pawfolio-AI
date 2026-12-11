import { env } from "./env";

/** Demo accounts made by scripts/seed-demo.mjs. Buttons show only when VITE_ENABLE_DEMO_LOGIN=true and a password is set. */
export const DEMO_VETS = [
  { email: "dr.ali.raza@greenpaws-vet.example", label: "Dr. Ali Raza", clinic: "Green Paws Veterinary Clinic" },
  { email: "dr.sana.malik@citypets-clinic.example", label: "Dr. Sana Malik", clinic: "City Pets Animal Hospital" },
] as const;

export const demoLoginEnabled = env.enableDemoLogin && !!env.demoPassword;

/** True for accounts the seed script marked (app_metadata is set by the server, users cannot change it). */
export const isDemoUser = (user: { app_metadata?: Record<string, unknown> } | null | undefined) => user?.app_metadata?.demo === true;
