// @vitest-environment jsdom
// The clinic shell: the forest sidebar's navigation with the live request count, the doctor card, the connection
// pill and the alerts bell (from saved records, with an unread count that clears once opened).
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setRealtimeUp } from "@/hooks/useVisitsRealtime";
import { ClinicLayout } from "./ClinicLayout";

const h = vi.hoisted(() => ({
  env: { dataMode: "supabase" as "supabase" | "mock" },
  clinic: {
    clinicId: "c1",
    clinicName: "Green Paws",
    clinics: [{ clinicId: "c1", clinicName: "Green Paws", role: "vet" }],
    profile: { city: "Lahore" },
    profileMissing: [] as string[],
    role: "vet",
    isAdmin: true,
    isDemo: false,
    acceptsNewPatients: true,
    email: "front@greenpaws.test",
  },
  doctor: { doctor: { id: "d1", name: "Dr. Ayesha Khan" } as undefined | { id: string; name: string }, openPicker: vi.fn() },
  data: {} as Record<string, ReturnType<typeof vi.fn>>,
}));
vi.mock("@/lib/env", () => ({ env: h.env }));
vi.mock("@/app/auth", () => ({ useAuth: () => ({ enabled: true, signOut: vi.fn() }) }));
vi.mock("@/app/clinic-context", () => ({ useClinic: () => h.clinic }));
vi.mock("@/app/doctor-context", () => ({ DoctorProvider: ({ children }: { children: ReactNode }) => children, useDoctor: () => h.doctor }));
vi.mock("@/app/providers", () => ({ useData: () => h.data }));
vi.mock("@/hooks/useLiveSync", () => ({ useLiveSync: () => undefined }));
vi.mock("@/components/DoctorChooser", () => ({ DoctorChooser: () => null }));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => null }));

function renderShell() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/clinic/dashboard"]}>
        <Routes>
          <Route path="/clinic" element={<ClinicLayout />}>
            <Route path="dashboard" element={<p>dashboard page</p>} />
            <Route path="queue" element={<p>queue page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const pet = { id: "p1", name: "Kiwi", species: "bird", allergies: [], ownerLinked: false };
beforeEach(() => {
  h.env.dataMode = "supabase";
  h.doctor.doctor = { id: "d1", name: "Dr. Ayesha Khan" };
  setRealtimeUp(false);
  h.data = {
    clinicQueue: vi.fn().mockResolvedValue([
      { visit: { id: "v1", status: "requested", reason: "Wing check" }, pet },
      { visit: { id: "v2", status: "requested" }, pet: { ...pet, id: "p2", name: "Oreo" } },
      { visit: { id: "v3", status: "confirmed", token: 4 }, pet: { ...pet, id: "p3", name: "Max" } },
    ]),
    followUps: vi.fn().mockResolvedValue({ rechecks: [], vaccinesDue: [], adherence: [] }),
    listScribeSessions: vi.fn().mockResolvedValue([]),
  };
});
afterEach(() => cleanup());

describe("ClinicLayout", () => {
  it("has every section in the main navigation, Dashboard first", () => {
    renderShell();
    const nav = screen.getAllByRole("navigation", { name: "Main" })[0];
    const labels = within(nav).getAllByRole("link").map((a) => a.textContent?.replace(/[^A-Za-z -]/g, "").trim());
    expect(labels).toEqual(["Dashboard", "Queue", "Scribe", "Quick Visit", "Patients", "Follow-ups", "Clinic Settings"]);
    expect(within(nav).getByRole("link", { name: /Dashboard/ }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByText("dashboard page")).toBeTruthy();
  });

  it("counts booking requests waiting on the Queue link", async () => {
    renderShell();
    expect(await screen.findByLabelText("2 booking requests")).toBeTruthy();
  });

  it("shows the doctor on duty and opens the doctor switcher", () => {
    renderShell();
    fireEvent.click(screen.getAllByRole("button", { name: /Doctor on duty: Dr\. Ayesha Khan/ })[0]);
    expect(h.doctor.openPicker).toHaveBeenCalled();
    expect(screen.getAllByText("AK").length).toBeGreaterThan(0);
  });

  it("follows the live connection in the status pill", () => {
    renderShell();
    expect(screen.getAllByRole("status").some((s) => s.textContent === "Connecting…")).toBe(true);
    act(() => setRealtimeUp(true));
    expect(screen.getAllByRole("status").some((s) => s.textContent === "Online")).toBe(true);
    act(() => {
      Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getAllByRole("status").some((s) => s.textContent === "Offline")).toBe(true);
    // Back online (also wakes React Query, which pauses fetching while the browser is offline).
    act(() => {
      Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.getAllByRole("status").some((s) => s.textContent === "Online")).toBe(true);
  });

  it("says Sample data when no backend is connected", () => {
    h.env.dataMode = "mock";
    renderShell();
    expect(screen.getAllByRole("status").some((s) => s.textContent === "Sample data")).toBe(true);
  });

  it("opens the alerts from the bell and clears the unread count", async () => {
    renderShell();
    await screen.findByLabelText("2 booking requests");
    const bell = (await screen.findAllByRole("button", { name: "Alerts, 2 new" }))[0];
    fireEvent.click(bell);
    const panel = screen.getByRole("dialog", { name: "Clinic alerts" });
    expect(within(panel).getByRole("link", { name: /Kiwi: booking request/ }).getAttribute("href")).toBe("/clinic/queue");
    expect(screen.getAllByRole("button", { name: "Alerts" }).length).toBeGreaterThan(0);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Clinic alerts" })).toBeNull();
  });

  it("says one request in the singular and clears both bells (sidebar bar and mobile header) together", async () => {
    h.clinic.clinicId = "c2"; // a clinic whose alerts were never opened
    h.data.clinicQueue = vi.fn().mockResolvedValue([{ visit: { id: "v9", status: "requested" }, pet }]);
    try {
      renderShell();
      expect(await screen.findByLabelText("1 booking request")).toBeTruthy();
      const bells = await screen.findAllByRole("button", { name: "Alerts, 1 new" });
      expect(bells).toHaveLength(2);
      fireEvent.click(bells[0]);
      expect(screen.queryAllByRole("button", { name: "Alerts, 1 new" })).toHaveLength(0);
      expect(screen.getAllByRole("button", { name: "Alerts" })).toHaveLength(2);
    } finally {
      h.clinic.clinicId = "c1";
    }
  });
});
