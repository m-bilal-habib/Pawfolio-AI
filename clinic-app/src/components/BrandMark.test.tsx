// @vitest-environment jsdom
// The clinic app's logo components: how they are announced to screen readers and what they show.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BrandLockup, BrandLogo, BrandMascot } from "./BrandMark";

afterEach(cleanup);

describe("BrandLogo", () => {
  it("is the full logo, named for screen readers", () => {
    render(<BrandLogo className="w-40" />);
    const img = screen.getByRole("img", { name: "Pawfolio AI" });
    expect(img.getAttribute("src")).toMatch(/pawfolio-ai-logo.*\.webp$|^data:image\/webp/);
    expect(img.className).toContain("w-40");
  });
});

describe("BrandMascot", () => {
  it("is hidden from screen readers when decorative", () => {
    const { container } = render(<BrandMascot className="size-8" />);
    const img = container.querySelector("img")!;
    expect(img.getAttribute("aria-hidden")).toBe("true");
    expect(img.getAttribute("alt")).toBe("");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("is announced with its title when given one", () => {
    render(<BrandMascot title="Pawfolio hedgehog" />);
    expect(screen.getByRole("img", { name: "Pawfolio hedgehog" }).getAttribute("aria-hidden")).toBeNull();
  });
});

describe("BrandLockup", () => {
  it("shows the hedgehog, the name and the AI label", () => {
    const { container } = render(<BrandLockup />);
    expect(container.textContent).toBe("Pawfolio AI");
    expect(container.querySelector("img")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("adds the tagline and light text for dark backgrounds", () => {
    const { container } = render(<BrandLockup tone="light" tagline />);
    expect(container.textContent).toBe("Pawfolio AIVet Connect · Care More");
    expect(container.querySelector(".text-white")).not.toBeNull();
  });
});
