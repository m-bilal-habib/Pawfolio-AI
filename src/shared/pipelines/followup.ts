import { addDays } from "@/lib/dates";
import type { ScribeSoapDraft } from "../scribe";
import type { PlanWarning } from "./types";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

type FollowUp = ScribeSoapDraft["extracted_actions"]["follow_up"];

/** "Come back if it continues" is advice, not an appointment. */
export function isConditionalFollowUp(fu: FollowUp): boolean {
  if (!fu || !fu.requested || fu.explicit_date) return false;
  return /\b(if|unless|in case|only if|should it|when it)\b/i.test(`${fu.raw_phrase ?? ""} ${fu.reason ?? ""}`);
}

/** Follow-up pipeline: an exact stated date wins; otherwise visit date plus the stated interval. */
export function planFollowUp(fu: FollowUp, visitDate: string): { on?: string; reason?: string; warnings: PlanWarning[] } {
  if (!fu || !fu.requested) return { warnings: [] };
  const reason = fu.reason?.trim() || undefined;

  if (isConditionalFollowUp(fu)) {
    return {
      reason,
      warnings: [{ level: "info", text: `The follow-up is conditional ("${fu.raw_phrase ?? reason}"), so no fixed date was saved. Add an exact date in the review if you want a reminder.` }],
    };
  }

  if (fu.explicit_date && ISO.test(fu.explicit_date)) {
    if (fu.explicit_date >= visitDate) return { on: fu.explicit_date, reason, warnings: [] };
    return { reason, warnings: [{ level: "warn", text: `The follow-up date ${fu.explicit_date} is before the visit date. It was not saved.` }] };
  }
  const n = fu.in_days;
  if (typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 365) {
    return { on: addDays(visitDate, n), reason, warnings: [] };
  }
  return { reason, warnings: [{ level: "warn", text: `A follow-up was mentioned${fu.raw_phrase ? ` ("${fu.raw_phrase}")` : ""} but no clear date or interval. Set one or remove it.` }] };
}
