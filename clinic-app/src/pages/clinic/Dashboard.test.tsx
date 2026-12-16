// @vitest-environment jsdom
// The clinic dashboard: greeting, alerts, numbers, today's appointments and the 7-day chart, all from the data
// client (never sample values), plus the loading and error states. Also the small helpers it shares with Queue and
// Quick Visit.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClinicActivity, QueueRow } from "@/data/client";
import type { Pet } from "@/shared/schemas";
import Dashboard, { VisitsChart, greetingFor, petLine } from "./Dashboard";
import { matchesQueue } from "./Queue";
import { matchesSpecies } from "./QuickVisit";

const pet = (p: Partial<Pet> & { id: string; name: string }): Pet =>
  ({ species: "dog", allergies: [], ownerLinked: false, ...p }) as Pet;

const row = (id: string, status: string, p: Pet, extra: Record<string, unknown> = {}): QueueRow =>
  ({ visit: { id, petId: p.id, status, createdAt: "2026-12-15T05:00:00Z", ...extra }, pet: p }) as unknown as QueueRow;

const days = (counts: number[]): ClinicActivity["days"] =>
  counts.map((visits, i) => ({ day: `2026-12-${String(9 + i).padStart(2, "0")}`, visits }));

const h = vi.hoisted(() => ({
  clinic: { clinicId: "c1", clinicName: "Green Paws", isAdmin: true, isDemo: false, profileMissing: [] as string[] },
  doctor: { doctor: { id: "d1", name: "Dr. Ayesha" } as undefined | { id: string; name: string }, openPicker: vi.fn() },
  data: {} as Record<string, ReturnType<typeof vi.fn>>,
}));
vi.mock("@/app/clinic-context", () => ({ useClinic: () => h.clinic }));
vi.mock("@/app/doctor-context", () => ({ useDoctor: () => h.doctor }));
vi.mock("@/app/providers", () => ({ useData: () => h.data }));

const luna = pet({ id: "p1", name: "Luna", species: "cat", birthDate: "2025-09-10", ownerPhone: "0300 1234567", ownerName: "Hamza" });
const milo = pet({ id: "p2", name: "Milo", birthDate: "2022-01-01", dobIsApprox: true, breed: "Labrador" });
const kiwi = pet({ id: "p3", name: "Kiwi", species: "bird" });

function setData() {
  h.data = {
    clinicQueue: vi.fn().mockResolvedValue([
      row("v1", "checked_in", luna, { token: 6, reason: "Vaccination" }),
      row("v2", "confirmed", milo, { token: 7, confirmedFor: "2026-12-15T12:30:00Z" }),
      row("v3", "requested", kiwi, { reason: "Wing check" }),
    ]),
    followUps: vi.fn().mockResolvedValue({
      rechecks: [{ petId: "p2", petName: "Milo", date: "2026-12-01", reason: "Ear recheck" }],
      vaccinesDue: [
        { petId: "p1", petName: "Luna", vaccine: "Rabies", dueOn: "2026-12-18" },
        { petId: "p2", petName: "Milo", vaccine: "DHPP", dueOn: "2027-01-10" },
      ],
      adherence: [],
    }),
    listScribeSessions: vi.fn().mockResolvedValue([{ id: "s1", status: "ready", visitDate: "2026-12-15", createdAt: "x" }]),
    clinicActivity: vi.fn().mockResolvedValue({ days: days([1, 0, 3, 2, 0, 4, 2]), vaccinations: 5, seenToday: 2, waitingToday: 2, patients: 41 }),
    doctorPetIds: vi.fn().mockResolvedValue(["p1", "p2", "p9"]),
  };
}

function renderDashboard() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T09:00:00"));
  globalThis.localStorage?.clear?.();
  h.doctor.doctor = { id: "d1", name: "Dr. Ayesha" };
  setData();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Dashboard", () => {
  it("greets the doctor on duty by name and names the clinic", async () => {
    renderDashboard();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/Good morning,\s*Dr\. Ayesha!/);
    expect(screen.getByText("Here's what's happening at Green Paws today.")).toBeTruthy();
  });

  it("asks who is examining when no doctor is chosen", () => {
    h.doctor.doctor = undefined;
    renderDashboard();
    fireEvent.click(screen.getByRole("button", { name: /Choose who is examining/ }));
    expect(h.doctor.openPicker).toHaveBeenCalled();
    expect(h.data.doctorPetIds).not.toHaveBeenCalled();
  });

  it("lists today's tokens (not requests) with exact ages only", async () => {
    renderDashboard();
    const card = (await screen.findByText("#6")).closest("ul")!;
    const items = within(card).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain("Luna");
    expect(items[0].textContent).toContain("Cat · 1 year, 3 months, 5 days");
    expect(items[0].textContent).toContain("Waiting");
    // An estimated birth date never becomes an age.
    expect(items[1].textContent).toContain("Dog · Labrador");
    expect(items[1].textContent).not.toMatch(/year/);
    expect(within(card).queryByText("Kiwi")).toBeNull();
    expect(within(items[0]).getByRole("link", { name: /Call Hamza about Luna/ }).getAttribute("href")).toBe("tel:0300 1234567");
  });

  it("counts follow-ups, vaccines and my patients from the data", async () => {
    renderDashboard();
    const tile = async (label: string) => (await screen.findByText(label)).closest("a")!;
    await waitFor(async () => expect((await tile("Follow-ups")).textContent).toContain("1"));
    expect((await tile("Follow-ups")).textContent).toContain("Due today or overdue");
    expect((await tile("Vaccines")).textContent).toMatch(/^Vaccines1/);
    await waitFor(async () => expect((await tile("My Patients")).textContent).toContain("41 in the clinic"));
    expect((await tile("My Patients")).textContent).toMatch(/My Patients3/);
  });

  it("shows alerts that link to where they are handled", async () => {
    renderDashboard();
    const req = await screen.findByRole("link", { name: /Kiwi: booking request/ });
    expect(req.getAttribute("href")).toBe("/clinic/queue");
    expect(screen.getByRole("link", { name: /notes ready to review/ }).getAttribute("href")).toBe("/clinic/scribe/s1");
    expect(screen.getByRole("link", { name: /Luna: Rabies due in 3d/ }).getAttribute("href")).toBe("/clinic/patients/p1");
    // More than three alerts: the rest open on request.
    expect(screen.queryByText(/Milo: recheck overdue/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /View all 4/ }));
    expect(screen.getByText(/Milo: recheck overdue 14d/)).toBeTruthy();
  });

  it("draws the week from saved visits and shows the totals", async () => {
    renderDashboard();
    expect(await screen.findByRole("img", { name: "Completed visits in the last 7 days: 12 in total." })).toBeTruthy();
    const tallies = screen.getByText("Vaccinations").parentElement!;
    expect(tallies.textContent).toContain("5");
    expect(screen.getByText("Seen today: 2 of 4 patients.")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Patients seen today" }).getAttribute("aria-valuenow")).toBe("2");
  });

  it("shows an error with a retry when the week cannot load", async () => {
    h.data.clinicActivity.mockRejectedValueOnce(new Error("timeout"));
    renderDashboard();
    const retry = await screen.findByRole("button", { name: "Try again" });
    h.data.clinicActivity.mockResolvedValueOnce({ days: days([0, 0, 0, 0, 0, 0, 1]), vaccinations: 0, seenToday: 0, waitingToday: 0, patients: 1 });
    fireEvent.click(retry);
    expect(await screen.findByRole("img", { name: /1 in total/ })).toBeTruthy();
  });

  it("says when there are no appointments", async () => {
    h.data.clinicQueue.mockResolvedValue([]);
    renderDashboard();
    expect(await screen.findByText("No appointments today")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Start a quick visit" }).getAttribute("href")).toBe("/clinic/quick-visit");
  });
});

describe("dashboard helpers", () => {
  it("greets by the time of day", () => {
    expect(greetingFor(0)).toBe("Good morning");
    expect(greetingFor(11)).toBe("Good morning");
    expect(greetingFor(12)).toBe("Good afternoon");
    expect(greetingFor(16)).toBe("Good afternoon");
    expect(greetingFor(17)).toBe("Good evening");
    expect(greetingFor(23)).toBe("Good evening");
  });

  it("gives an exact age only from an exact birth date", () => {
    expect(petLine(luna, "2026-12-15")).toBe("Cat · 1 year, 3 months, 5 days");
    expect(petLine(milo, "2026-12-15")).toBe("Dog · Labrador");
    expect(petLine(kiwi, "2026-12-15")).toBe("Bird");
  });

  it("scales the chart to the busiest day and labels today", () => {
    const { container } = render(<VisitsChart days={days([0, 0, 0, 0, 0, 0, 9])} />);
    const labels = [...container.querySelectorAll("text")].map((t) => t.textContent);
    expect(labels).toContain("Today");
    expect(labels).toContain("12"); // 9 visits: the axis goes 0, 3, 6, 9, 12
    expect(container.querySelectorAll("circle")).toHaveLength(7);
  });
});

describe("queue search", () => {
  const r = row("v1", "checked_in", luna, { token: 6 });
  it.each([
    ["", true],
    ["lun", true],
    ["HAMZA", true],
    ["1234567", true],
    ["0300-123", true],
    ["6", true],
    ["#6", true],
    ["7", false],
    ["bruno", false],
  ])("%s matches: %s", (q, expected) => {
    expect(matchesQueue(r, q)).toBe(expected);
  });
});

describe("species filter", () => {
  it("puts rabbits and other animals under Others", () => {
    expect(matchesSpecies({ species: "dog" }, "all")).toBe(true);
    expect(matchesSpecies({ species: "cat" }, "cat")).toBe(true);
    expect(matchesSpecies({ species: "cat" }, "dog")).toBe(false);
    expect(matchesSpecies({ species: "rabbit" }, "other")).toBe(true);
    expect(matchesSpecies({ species: "other" }, "other")).toBe(true);
    expect(matchesSpecies({ species: "bird" }, "other")).toBe(false);
  });
});
