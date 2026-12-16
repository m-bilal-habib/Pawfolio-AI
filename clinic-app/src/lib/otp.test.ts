// The 6-digit code rules shared by the clinic, owner website and phone app (lib/otp.ts).
import { describe, expect, it } from "vitest";
import { OTP_LENGTH, cellsOf, codeDigits, codeFailure, codeProblem, fillFrom, isComplete, pastedCode, secondsLeft, valueOf } from "./otp";

describe("6-digit code", () => {
  it("is six digits", () => expect(OTP_LENGTH).toBe(6));

  it.each([
    ["123456", "123456"],
    ["123 456", "123456"],
    ["123-456", "123456"],
    [" 12 34 56 ", "123456"],
    ["1 2 3 4 5 6", "123456"],
    ["123–456", "123456"],
    ["Your Pawfolio AI code: 482 913", "482913"],
    ["Code 048291.", "048291"],
  ])("finds the code in pasted %j", (text, code) => expect(pastedCode(text)).toBe(code));

  it.each(["12345", "1234567", "0300 1234567", "call 0300-1234567", "", "abcdef", "12 34"])("finds no code in %j", (text) =>
    expect(pastedCode(text)).toBeNull(),
  );

  it("keeps leading zeros", () => {
    expect(pastedCode("004200")).toBe("004200");
    expect(fillFrom("", 0, "000001").value).toBe("000001");
  });

  it("keeps digits only, at most six", () => {
    expect(codeDigits("12a3-4 5678")).toBe("123456");
    expect(codeDigits("")).toBe("");
  });

  it("keeps a gap in the middle of the boxes and trims the end", () => {
    expect(cellsOf("12 4")).toEqual(["1", "2", "", "4", "", ""]);
    expect(valueOf(["1", "2", "", "4", "", ""])).toBe("12 4");
    expect(valueOf(["", "", "", "", "", ""])).toBe("");
    expect(cellsOf("x9")).toEqual(["", "9", "", "", "", ""]);
  });

  it("fills a pasted code from the first box wherever it was pasted", () => {
    expect(fillFrom("7", 3, "123 456")).toEqual({ value: "123456", focus: 5 });
  });

  it("fills typed digits from the box they were typed in and moves on", () => {
    expect(fillFrom("", 0, "4")).toEqual({ value: "4", focus: 1 });
    expect(fillFrom("12", 2, "3")).toEqual({ value: "123", focus: 3 });
    expect(fillFrom("12 4", 2, "9")).toEqual({ value: "1294", focus: 3 });
    // Part of a code pasted into box 3 fills boxes 3 and 4.
    expect(fillFrom("12", 2, "34")).toEqual({ value: "1234", focus: 4 });
    // The last box stays focused when it is filled.
    expect(fillFrom("12345", 5, "6")).toEqual({ value: "123456", focus: 5 });
  });

  it("ignores text with no digits", () => expect(fillFrom("12", 2, "a")).toEqual({ value: "12", focus: 2 }));

  it("is complete only with six digits", () => {
    expect(isComplete("123456")).toBe(true);
    expect(isComplete("12 456")).toBe(false);
    expect(isComplete("12345")).toBe(false);
  });

  it("explains an empty or short code", () => {
    expect(codeProblem("")).toBe("Enter the 6-digit code from the email.");
    expect(codeProblem("12 45")).toMatch(/has 6 digits/);
    expect(codeProblem("123456")).toBeNull();
  });
});

describe("resend countdown", () => {
  it("counts whole seconds down to zero", () => {
    expect(secondsLeft(60_000, 0)).toBe(60);
    expect(secondsLeft(60_000, 59_001)).toBe(1);
    expect(secondsLeft(60_000, 60_000)).toBe(0);
    expect(secondsLeft(0, 5)).toBe(0);
  });
});

describe("what an auth error means", () => {
  it.each([
    [{ status: 403, code: "otp_expired", message: "Token has expired or is invalid" }, "wrong_or_expired"],
    [{ message: "Token has expired or is invalid" }, "wrong_or_expired"],
    [{ status: 422, code: "otp_disabled", message: "Signups not allowed for otp" }, "no_account"],
    [{ error_code: "otp_disabled" }, "no_account"],
    [{ status: 429, code: "over_email_send_rate_limit", message: "email rate limit exceeded" }, "email_limit"],
    [{ status: 429, message: "For security purposes, you can only request this after 42 seconds." }, "wait"],
    [{ status: 429, code: "over_request_rate_limit", message: "Request rate limit reached" }, "too_many"],
    [{ status: 500, message: "boom" }, "other"],
    [null, "other"],
  ] as const)("%j is %s", (error, kind) => expect(codeFailure(error)).toBe(kind));
});
