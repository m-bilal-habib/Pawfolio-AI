// @vitest-environment jsdom
// The clinic app's logo components: how they are announced to screen readers and what they draw.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BrandLockup, BrandMark, PLATE_PATH, PLATE_RULE_PATH } from "./BrandMark";

afterEach(cleanup);

describe("BrandMark", () => {
  it("is hidden from screen readers when decorative", () => {
    const { container } = render(<BrandMark className="size-8" />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("role")).toBeNull();
    expect(svg.getAttribute("class")).toBe("size-8");
  });

  it("is announced as an image with its name when given a title", () => {
    render(<BrandMark title="Pawfolio AI" />);
    const img = screen.getByRole("img", { name: "Pawfolio AI" });
    expect(img.getAttribute("aria-hidden")).toBeNull();
  });

  it("draws the plate, four toes and two leaves, with the inner rule by default", () => {
    const { container } = render(<BrandMark />);
    const paths = [...container.querySelectorAll("path")].map((p) => p.getAttribute("d"));
    expect(paths).toContain(PLATE_PATH);
    expect(paths).toContain(PLATE_RULE_PATH);
    expect(container.querySelectorAll("ellipse")).toHaveLength(4);
    expect(container.querySelectorAll('path[fill="#536B55"]')).toHaveLength(2);
  });

  it("leaves out the inner rule at small sizes", () => {
    const { container } = render(<BrandMark rule={false} />);
    const paths = [...container.querySelectorAll("path")].map((p) => p.getAttribute("d"));
    expect(paths).not.toContain(PLATE_RULE_PATH);
  });
});

describe("BrandLockup", () => {
  it("shows the mark, the name and the AI label", () => {
    const { container } = render(<BrandLockup />);
    expect(container.textContent).toBe("PawfolioAI");
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("can drop the label and switch to light text for dark backgrounds", () => {
    const { container } = render(<BrandLockup tone="light" label="" />);
    expect(container.textContent).toBe("Pawfolio");
    expect(container.querySelector(".text-white")).not.toBeNull();
  });
});
