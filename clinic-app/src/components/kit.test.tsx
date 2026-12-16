// @vitest-environment jsdom
// The shared modal sheet: focus moves in, Tab stays inside, Escape closes it and focus returns to the opener.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Segmented, Sheet } from "./kit";

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        New patient
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="New patient">
        <input aria-label="Owner phone" />
        <button type="button">Add patient</button>
      </Sheet>
    </>
  );
}

afterEach(() => cleanup());

describe("Sheet", () => {
  it("focuses the first field, keeps Tab inside, and closes on Escape back to the opener", () => {
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "New patient" });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole("dialog", { name: "New patient" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Owner phone"));

    const last = screen.getByRole("button", { name: "Add patient" });
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("closes from the backdrop and the close button, not from a click inside", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "New patient" }));
    fireEvent.click(screen.getByLabelText("Owner phone"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "New patient" }));
    fireEvent.click(screen.getByRole("dialog").parentElement!);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

function Tabs() {
  const [tab, setTab] = useState<"a" | "b" | "c">("a");
  return (
    <Segmented
      label="Record sections"
      value={tab}
      onChange={setTab}
      options={[
        { value: "a", label: "Timeline" },
        { value: "b", label: "Notes" },
        { value: "c", label: "Labs" },
      ]}
    />
  );
}

describe("Segmented", () => {
  it("is one Tab stop and moves with the arrow keys, Home and End", () => {
    render(<Tabs />);
    const [a, b, c] = screen.getAllByRole("tab");
    expect([a, b, c].map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    a.focus();
    fireEvent.keyDown(a, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Notes" }).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(b);
    fireEvent.keyDown(b, { key: "End" });
    expect(document.activeElement).toBe(c);
    fireEvent.keyDown(c, { key: "ArrowRight" });
    expect(document.activeElement).toBe(a);
    fireEvent.keyDown(a, { key: "ArrowLeft" });
    expect(c.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(c, { key: "Home" });
    expect(a.getAttribute("aria-selected")).toBe("true");
    expect([a, b, c].map((t) => t.tabIndex)).toEqual([0, -1, -1]);
  });
});
