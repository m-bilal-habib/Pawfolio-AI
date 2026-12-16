// @vitest-environment jsdom
// The six code boxes: typing, pasting, autofill, keyboard moves and the code handed over once complete.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OtpInput } from "./OtpInput";

function Harness({ onComplete = () => {}, initial = "" }: { onComplete?: (code: string) => void; initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <span id="code-label">Verification code</span>
      <OtpInput value={value} onChange={setValue} onComplete={onComplete} labelledBy="code-label" autoFocus />
      <output data-testid="value">{value}</output>
    </form>
  );
}

const boxes = () => screen.getAllByRole("textbox") as HTMLInputElement[];
const value = () => screen.getByTestId("value").textContent;
const paste = (el: HTMLElement, text: string) =>
  fireEvent.paste(el, { clipboardData: { getData: () => text } as unknown as DataTransfer });

afterEach(() => cleanup());

describe("OtpInput", () => {
  it("is a labelled group of six numeric boxes, the first one offering one-time-code autofill", () => {
    render(<Harness />);
    expect(screen.getByRole("group", { name: "Verification code" })).toBeTruthy();
    const b = boxes();
    expect(b).toHaveLength(6);
    expect(b.map((x) => x.getAttribute("aria-label"))).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Digit ${n} of 6`));
    expect(b.every((x) => x.inputMode === "numeric" && x.getAttribute("pattern") === "[0-9]*")).toBe(true);
    expect(b[0].getAttribute("autocomplete")).toBe("one-time-code");
    expect(b.slice(1).every((x) => x.getAttribute("autocomplete") === "off")).toBe(true);
    expect(document.activeElement).toBe(b[0]);
  });

  it("moves on as digits are typed and hands over the code when the last box is filled", () => {
    const done = vi.fn();
    render(<Harness onComplete={done} />);
    for (const [i, d] of [..."482913"].entries()) fireEvent.change(boxes()[i], { target: { value: d } });
    expect(value()).toBe("482913");
    expect(done).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith("482913");
    expect(document.activeElement).toBe(boxes()[5]);
  });

  it("ignores letters", () => {
    render(<Harness />);
    fireEvent.change(boxes()[0], { target: { value: "a" } });
    expect(value()).toBe("");
    expect(document.activeElement).toBe(boxes()[0]);
  });

  it.each(["123456", "123 456", "123-456", "Your code: 123 456"])("fills every box from a paste of %j into any box", (text) => {
    const done = vi.fn();
    render(<Harness onComplete={done} />);
    paste(boxes()[3], text);
    expect(boxes().map((b) => b.value).join("")).toBe("123456");
    expect(done).toHaveBeenCalledWith("123456");
  });

  it("takes the whole code when autofill puts it into the first box", () => {
    const done = vi.fn();
    render(<Harness onComplete={done} />);
    fireEvent.change(boxes()[0], { target: { value: "730215" } });
    expect(value()).toBe("730215");
    expect(done).toHaveBeenCalledWith("730215");
  });

  it("replaces a digit when a new one is typed next to it", () => {
    render(<Harness initial="12" />);
    fireEvent.change(boxes()[1], { target: { value: "27" } });
    expect(value()).toBe("17");
    expect(document.activeElement).toBe(boxes()[2]);
  });

  it("goes back with Backspace on an empty box, clearing the one before", () => {
    render(<Harness initial="123" />);
    boxes()[3].focus();
    fireEvent.keyDown(boxes()[3], { key: "Backspace" });
    expect(value()).toBe("12");
    expect(document.activeElement).toBe(boxes()[2]);
  });

  it("empties a box whose digit is deleted, and keeps the gap", () => {
    render(<Harness initial="1234" />);
    fireEvent.change(boxes()[1], { target: { value: "" } });
    expect(value()).toBe("1 34");
    expect(boxes()[1].value).toBe("");
  });

  it("moves with the arrow keys, Home and End", () => {
    render(<Harness initial="1234" />);
    boxes()[2].focus();
    fireEvent.keyDown(boxes()[2], { key: "ArrowLeft" });
    expect(document.activeElement).toBe(boxes()[1]);
    fireEvent.keyDown(boxes()[1], { key: "ArrowRight" });
    expect(document.activeElement).toBe(boxes()[2]);
    fireEvent.keyDown(boxes()[2], { key: "End" });
    expect(document.activeElement).toBe(boxes()[5]);
    fireEvent.keyDown(boxes()[5], { key: "Home" });
    expect(document.activeElement).toBe(boxes()[0]);
  });

  it("takes no input while a code is being checked, but can still hold the cursor", () => {
    const done = vi.fn();
    render(
      <>
        <span id="l">Code</span>
        <OtpInput value="12" onChange={done} onComplete={done} labelledBy="l" disabled />
      </>,
    );
    const b = boxes();
    expect(b.every((x) => x.readOnly && x.getAttribute("aria-disabled") === "true" && !x.disabled)).toBe(true);
    paste(b[0], "123456");
    fireEvent.change(b[2], { target: { value: "7" } });
    fireEvent.keyDown(b[1], { key: "Backspace" });
    expect(done).not.toHaveBeenCalled();
    b[0].focus();
    expect(document.activeElement).toBe(b[0]);
  });

  it("does not hand over a code that is not complete", () => {
    const done = vi.fn();
    render(<Harness onComplete={done} />);
    paste(boxes()[0], "1234");
    expect(value()).toBe("1234");
    expect(done).not.toHaveBeenCalled();
  });
});
