// @vitest-environment jsdom
// The "Select Doctor Profile" chooser: who may add doctors, the link to the doctor list, and stepping aside on Clinic
// settings so a deleted on-duty doctor never blocks the page that manages the list.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DoctorChooser } from "./DoctorChooser";

const h = vi.hoisted(() => ({
  clinic: { clinicName: "Green Paws", isAdmin: true, isDemo: false },
  doctor: {
    doctors: [
      { id: "d1", name: "Dr. Salim" },
      { id: "d2", name: "Dr. Sarah" },
    ],
    doctor: undefined as undefined | { id: string; name: string },
    loading: false,
    error: undefined as string | undefined,
    needsChoice: true,
    pickerOpen: false,
    choose: vi.fn(),
    skip: vi.fn(),
    closePicker: vi.fn(),
    addAndChoose: vi.fn(),
  },
}));
vi.mock("@/app/clinic-context", () => ({ useClinic: () => h.clinic }));
vi.mock("@/app/doctor-context", () => ({ useDoctor: () => h.doctor }));

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <DoctorChooser />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  Object.assign(h.clinic, { isAdmin: true, isDemo: false });
  Object.assign(h.doctor, { doctor: undefined, needsChoice: true, pickerOpen: false, loading: false, error: undefined });
  h.doctor.choose.mockReset();
  h.doctor.closePicker.mockReset();
});
afterEach(() => cleanup());

describe("DoctorChooser", () => {
  it("lists the clinic's doctors and selects one", () => {
    renderAt("/clinic/queue");
    expect(screen.getByRole("dialog", { name: "Select Doctor Profile" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Dr\. Sarah/ }));
    expect(h.doctor.choose).toHaveBeenCalledWith("d2");
  });

  it("gives the admin a way to manage doctors even when a choice is required", () => {
    renderAt("/clinic/queue");
    fireEvent.click(screen.getByRole("button", { name: /manage, edit or delete doctors/i }));
    expect(screen.getByTestId("where").textContent).toBe("/clinic/settings?tab=doctors");
  });

  it("does not let staff add doctors or open the manager from the required choice", () => {
    h.clinic.isAdmin = false;
    renderAt("/clinic/queue");
    expect(screen.queryByRole("button", { name: /add doctor profile/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /manage/i })).toBeNull();
    expect(screen.getByText(/only the clinic admin can add/i)).toBeTruthy();
  });

  it("lets staff view the doctor list when they opened the chooser themselves", () => {
    h.clinic.isAdmin = false;
    Object.assign(h.doctor, { needsChoice: false, pickerOpen: true, doctor: { id: "d1", name: "Dr. Salim" } });
    renderAt("/clinic/queue");
    expect(screen.getByRole("button", { name: /view doctor profiles/i })).toBeTruthy();
  });

  it("waits on Clinic settings, so a deleted on-duty doctor never covers the doctor list", () => {
    renderAt("/clinic/settings?tab=doctors");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("still opens on Clinic settings when the user asks for it", () => {
    Object.assign(h.doctor, { needsChoice: false, pickerOpen: true, doctor: { id: "d1", name: "Dr. Salim" } });
    renderAt("/clinic/settings?tab=account");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("On duty")).toBeTruthy();
  });

  it("is hidden when a doctor is on duty and nobody opened it", () => {
    Object.assign(h.doctor, { needsChoice: false, pickerOpen: false, doctor: { id: "d1", name: "Dr. Salim" } });
    renderAt("/clinic/queue");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
