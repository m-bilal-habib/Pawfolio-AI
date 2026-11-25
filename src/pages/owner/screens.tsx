import { EmptyScreen } from "@/components/EmptyScreen";

export const Today = () => (
  <EmptyScreen title="Today" hint="Doses due, Given/Skipped logging, calendar and reminders. Built in Stage 3." />
);
export const Timeline = () => (
  <EmptyScreen title="Timeline" hint="History filtered by visits, medicines, vaccines and documents. Stage 3." />
);
export const Visits = () => (
  <EmptyScreen title="Visits" hint="Token and queue position, Book Visit, notes for doctor, past visits. Stage 3." />
);
export const VisitSummary = () => (
  <EmptyScreen title="Visit summary" hint="What happened, what to do at home, link to schedule, next visit. Stage 3." />
);
export const Share = () => (
  <EmptyScreen title="Share & Ask" hint="QR passport, expiring share link and cited Ask Pawfolio. Stage 3." />
);
