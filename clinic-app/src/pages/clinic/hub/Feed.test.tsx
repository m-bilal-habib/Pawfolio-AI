// @vitest-environment jsdom
// Correcting the clinic's own records from the patient page: only vets see Stop / Remove, each asks to confirm, and a
// refusal from the server is shown instead of being lost.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PatientProfile } from "@/data/client";
import { Feed } from "./Feed";

const h = vi.hoisted(() => ({
  clinic: { role: "vet" as "vet" | "staff", isDemo: false, isAdmin: false },
  data: { stopMedicine: vi.fn(), removeClinicRecord: vi.fn(), documentUrl: vi.fn() },
}));
vi.mock("@/app/clinic-context", () => ({ useClinic: () => h.clinic }));
vi.mock("@/app/providers", () => ({ useData: () => h.data }));

const today = new Date().toISOString().slice(0, 10);
const profile = {
  pet: { id: "p1", name: "Oreo" },
  care: [
    { id: "m1", petId: "p1", type: "medicine", title: "Otomax", dose: "3 drops", provenance: "clinic_verified", active: true, remind: true, rule: { kind: "instruction" } },
    { id: "m2", petId: "p1", type: "medicine", title: "Owner syrup", dose: "5 ml", provenance: "owner_added", active: true, remind: true, rule: { kind: "instruction" } },
  ],
  timeline: [
    { id: "w1", petId: "p1", kind: "weight", title: "Weight 4.2 kg", occurredOn: today, provenance: "clinic_verified" },
    { id: "v0", petId: "p1", kind: "visit", title: "Ear check", occurredOn: today, provenance: "clinic_verified" },
  ],
  vaccines: [{ id: "x1", petId: "p1", kind: "vaccine", title: "Rabies", occurredOn: today, provenance: "clinic_verified" }],
  tests: [],
  visits: [],
} as unknown as PatientProfile;

function renderFeed() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <Feed profile={profile} />
    </QueryClientProvider>,
  );
}
const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

beforeEach(() => {
  h.clinic.role = "vet";
  h.clinic.isDemo = false;
  h.data.stopMedicine.mockReset().mockResolvedValue(undefined);
  h.data.removeClinicRecord.mockReset().mockResolvedValue("removed");
});
afterEach(() => cleanup());

describe("correcting clinic records", () => {
  it("lets a vet stop a clinic medicine after confirming", async () => {
    renderFeed();
    openTab("Meds");
    fireEvent.click(screen.getByRole("button", { name: "Stop Otomax" }));
    expect(h.data.stopMedicine).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, stop" }));
    await waitFor(() => expect(h.data.stopMedicine).toHaveBeenCalledWith("m1"));
  });

  it("never offers to change the owner's own medicine", () => {
    renderFeed();
    openTab("Meds");
    expect(screen.queryByRole("button", { name: /Owner syrup/ })).toBeNull();
  });

  it("removes a vaccine entered by mistake, and Cancel does nothing", async () => {
    renderFeed();
    openTab("Vaccines");
    fireEvent.click(screen.getByRole("button", { name: /Remove Rabies/ }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(h.data.removeClinicRecord).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Remove Rabies/ }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, remove" }));
    await waitFor(() => expect(h.data.removeClinicRecord).toHaveBeenCalledWith("entry", "x1"));
  });

  it("offers Remove on a weight record in the timeline but not on a visit", () => {
    renderFeed();
    expect(screen.getByRole("button", { name: /Remove Weight 4.2 kg/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Remove Ear check/ })).toBeNull();
  });

  it("shows the server's refusal", async () => {
    h.data.removeClinicRecord.mockRejectedValue(new Error("Only a vet can remove a clinic record."));
    renderFeed();
    openTab("Meds");
    fireEvent.click(screen.getByRole("button", { name: /Remove Otomax/ }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, remove" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Only a vet/);
  });

  it.each([
    ["staff", false],
    ["vet", true],
  ] as const)("hides the corrections (role %s, demo %s)", (role, isDemo) => {
    h.clinic.role = role;
    h.clinic.isDemo = isDemo;
    renderFeed();
    openTab("Meds");
    expect(screen.queryByRole("button", { name: /Stop|Remove/ })).toBeNull();
  });
});
