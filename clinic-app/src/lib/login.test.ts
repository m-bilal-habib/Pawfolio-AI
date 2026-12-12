import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AUTH_TIMEOUT_MS,
  AuthTimeoutError,
  CLINIC_HOME,
  friendlyAuthError,
  normalizeEmail,
  safeRedirect,
  validateLogin,
  withTimeout,
} from "./login";

describe("normalizeEmail", () => {
  it("trims and lower-cases", () => {
    expect(normalizeEmail("  Dr.Ali@GreenPaws.PK \n")).toBe("dr.ali@greenpaws.pk");
  });
  it("returns an empty string for blank input", () => {
    expect(normalizeEmail("   ")).toBe("");
  });
});

describe("validateLogin", () => {
  it("accepts a normal email for an email link", () => {
    expect(validateLogin({ mode: "link", email: "vet@clinic.pk", password: "" })).toBeNull();
  });
  it("accepts an email and password for password sign-in", () => {
    expect(validateLogin({ mode: "password", email: " Vet@Clinic.pk ", password: "secret" })).toBeNull();
  });
  it("asks for an email when it is empty or only spaces", () => {
    expect(validateLogin({ mode: "link", email: "  ", password: "" })).toEqual({ field: "email", message: "Enter your email address." });
  });
  it.each(["vet", "vet@", "@clinic.pk", "vet@clinic", "vet@clinic.p", "vet clinic@x.pk", "a@b@c.pk"])("rejects the malformed address %s", (email) => {
    expect(validateLogin({ mode: "link", email, password: "" })?.field).toBe("email");
  });
  it("rejects an address longer than 254 characters", () => {
    const email = `${"a".repeat(250)}@x.pk`;
    expect(validateLogin({ mode: "link", email, password: "" })?.field).toBe("email");
  });
  it("asks for a password only in password mode", () => {
    expect(validateLogin({ mode: "password", email: "vet@clinic.pk", password: "" })).toEqual({ field: "password", message: "Enter your password." });
    expect(validateLogin({ mode: "link", email: "vet@clinic.pk", password: "" })).toBeNull();
  });
  it("checks the email before the password", () => {
    expect(validateLogin({ mode: "password", email: "", password: "" })?.field).toBe("email");
  });
});

describe("safeRedirect", () => {
  it.each(["/clinic", "/clinic/queue", "/clinic/patients/42?tab=visits", "/clinic/settings#doctors", "/clinic?x=1"])("keeps the clinic page %s", (path) => {
    expect(safeRedirect(path)).toBe(path);
  });
  it.each([
    undefined,
    null,
    42,
    { pathname: "/clinic/queue" },
    "",
    "   ",
    "/",
    "/owner",
    "/clinical",
    "/clinicx/queue",
    "clinic/queue",
    "//evil.example/clinic",
    "https://evil.example/clinic",
    "javascript:alert(1)",
    "/clinic\\..\\owner",
    "/clinic/../owner",
    "/clinic/%2e%2e/owner",
    "/clinic/ queue",
    "/clinic/\u0000",
    "/clinic/login",
    "/clinic/login?next=/clinic/queue",
    "/clinic/login/",
  ])("falls back to the queue for %j", (from) => {
    expect(safeRedirect(from)).toBe(CLINIC_HOME);
  });
  it("rejects very long paths", () => {
    expect(safeRedirect(`/clinic/${"a".repeat(600)}`)).toBe(CLINIC_HOME);
  });
  it("uses the given fallback", () => {
    expect(safeRedirect("//evil.example", "/clinic/settings")).toBe("/clinic/settings");
  });
  it("trims surrounding spaces", () => {
    expect(safeRedirect("  /clinic/queue  ")).toBe("/clinic/queue");
  });
});

describe("withTimeout", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses a 15 second limit by default", () => {
    expect(AUTH_TIMEOUT_MS).toBe(15_000);
  });
  it("resolves with the promise's value when it is fast enough", async () => {
    await expect(withTimeout(Promise.resolve("ok"), 1000)).resolves.toBe("ok");
  });
  it("passes on the promise's own rejection", async () => {
    await expect(withTimeout(Promise.reject(new Error("boom")), 1000)).rejects.toThrow("boom");
  });
  it("rejects with AuthTimeoutError when the promise never settles", async () => {
    vi.useFakeTimers();
    const pending = withTimeout(new Promise(() => {}), 500);
    const check = expect(pending).rejects.toBeInstanceOf(AuthTimeoutError);
    await vi.advanceTimersByTimeAsync(500);
    await check;
  });
  it("clears its timer once the promise settles", async () => {
    vi.useFakeTimers();
    await withTimeout(Promise.resolve(1), 500);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("friendlyAuthError", () => {
  it("explains wrong credentials", () => {
    expect(friendlyAuthError({ message: "Invalid login credentials", status: 400 })).toMatch(/don't match/);
  });
  it("explains an unconfirmed email", () => {
    expect(friendlyAuthError({ message: "Email not confirmed", status: 400 })).toMatch(/confirm your email/);
  });
  it.each([
    { message: "Request rate limit reached", status: 429 },
    { message: "anything", status: 429 },
    { message: "For security purposes, you can only request this after 42 seconds.", status: 429 },
    { message: "Too many requests" },
  ])("explains rate limits (%j)", (err) => {
    expect(friendlyAuthError(err)).toMatch(/Too many attempts/);
  });
  it("explains disabled sign-ups", () => {
    expect(friendlyAuthError({ message: "Signups not allowed for otp", status: 422 })).toMatch(/clinic admin/);
  });
  it.each([new TypeError("Failed to fetch"), new TypeError("NetworkError when attempting to fetch resource."), new TypeError("Load failed"), "fetch failed"])(
    "explains a network failure (%s)",
    (err) => {
      expect(friendlyAuthError(err)).toMatch(/internet connection/);
    },
  );
  it("explains a timeout", () => {
    expect(friendlyAuthError(new AuthTimeoutError())).toMatch(/taking too long/);
  });
  it("explains server errors", () => {
    expect(friendlyAuthError({ message: "", status: 503 })).toMatch(/having trouble/);
  });
  it("keeps any other server message", () => {
    expect(friendlyAuthError({ message: "Email address is invalid", status: 400 })).toBe("Email address is invalid");
  });
  it.each([undefined, null, {}, "", "   ", 42])("falls back to a general message for %j", (err) => {
    expect(friendlyAuthError(err)).toBe("Something went wrong while signing in. Please try again.");
  });
});
