"use client";

import { motion, type Variants } from "framer-motion";
import { CheckCircle2, Sparkles, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Role } from "./data";

export function PageFade({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export const staggerParent: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05 } },
};

export const staggerChild: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" } },
};

export function slideIn(side: "left" | "right"): Variants {
  return {
    hidden: { opacity: 0, x: side === "left" ? -48 : 48 },
    show: { opacity: 1, x: 0, transition: { duration: 0.55, ease: "easeOut" } },
  };
}

const statusStyles: Record<string, string> = {
  Draft: "bg-lp-warning/15 text-lp-warn-ink",
  Verified: "bg-lp-success/15 text-lp-success",
  Unverified: "bg-lp-warning/10 text-lp-warn-ink",
  Superseded: "bg-lp-ink/5 text-lp-muted",
  "Owner Reported": "bg-lp-warning/20 text-lp-warn-ink",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        statusStyles[status] ?? "bg-lp-ink/5 text-lp-muted"
      }`}
    >
      {status === "Verified" && <CheckCircle2 className="h-3.5 w-3.5" />}
      {status}
    </span>
  );
}

const roleStyles: Record<Role, string> = {
  Veterinarian: "bg-lp-primary/15 text-lp-primary-dark",
  Receptionist: "bg-lp-primary-dark/10 text-lp-primary-dark",
  Assistant: "bg-lp-ink/5 text-lp-muted",
  Admin: "bg-lp-ink/5 text-lp-ink",
};

export function RoleBadge({ role }: { role: Role }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleStyles[role]}`}>
      {role}
    </span>
  );
}

export function OwnerRoleBadge() {
  return (
    <span className="inline-flex rounded-full bg-lp-accent/15 px-2.5 py-0.5 text-xs font-semibold text-lp-accent-dark">
      Owner
    </span>
  );
}

export function AiDraftLabel() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-lp-warning/30 bg-lp-warning/15 px-2.5 py-1 text-xs font-semibold text-lp-warn-ink">
      <Sparkles className="h-3.5 w-3.5" />
      AI Draft: Pending Review
    </span>
  );
}

export function OwnerReportedLabel() {
  return (
    <span className="inline-flex items-center rounded-full bg-lp-warning/20 px-2.5 py-1 text-xs font-semibold text-lp-warn-ink">
      Owner Reported: Unverified
    </span>
  );
}

export function VerifiedLabel() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-lp-success/15 px-2.5 py-1 text-xs font-semibold text-lp-success">
      <CheckCircle2 className="h-3.5 w-3.5" />
      Verified
    </span>
  );
}

export function StatCard({
  icon: Icon,
  value,
  label,
  tone = "blue",
}: {
  icon: LucideIcon;
  value: string;
  label: string;
  tone?: "blue" | "orange";
}) {
  return (
    <motion.div
      variants={staggerChild}
      className="rounded-xl border border-lp-line bg-lp-surface p-5 shadow-sm shadow-black/20"
    >
      <div className="flex items-center justify-between">
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-lg ${
            tone === "blue" ? "bg-lp-primary/15 text-lp-primary-dark" : "bg-lp-accent/15 text-lp-accent-dark"
          }`}
        >
          <Icon className="h-5 w-5" />
        </span>
        <p className="font-display text-3xl font-extrabold text-lp-ink">{value}</p>
      </div>
      <p className="mt-3 text-sm font-medium text-lp-muted">{label}</p>
    </motion.div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-lp-line bg-lp-surface/[0.03] px-6 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-lp-primary/15 text-lp-primary-dark">
        <Icon className="h-7 w-7" />
      </span>
      <p className="mt-4 font-display text-lg font-bold text-lp-ink">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-lp-muted">{body}</p>
    </div>
  );
}