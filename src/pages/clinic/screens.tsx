import { EmptyScreen } from "@/components/EmptyScreen";

export const Queue = () => (
  <EmptyScreen title="Queue" hint="Booking requests, tokens and notes for doctor. Stage 4." />
);
export const QuickVisit = () => (
  <EmptyScreen title="Quick Visit" hint="Phone lookup or QR, dictate or snap a slip, edit the draft, Save & Send. Stage 4." />
);
export const Patients = () => (
  <EmptyScreen title="Patients" hint="Patient list. Stage 4." />
);
export const PatientSnapshot = () => (
  <EmptyScreen title="Patient snapshot" hint="Allergies, active meds, vaccines, weight trend, changes since last visit. Stage 4." />
);
export const FollowUps = () => (
  <EmptyScreen title="Follow-ups" hint="Upcoming rechecks, confirmed appointments and adherence. Stage 4." />
);
