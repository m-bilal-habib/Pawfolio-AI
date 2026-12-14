import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AUTH_TIMEOUT_MS,
  AuthTimeoutError,
  authRedirectUrl,
  checkCode,
  checkNewPassword,
  clearCooldowns,
  cooldownLeft,
  isEmailLimit,
  normalizeCode,
  startCooldown,
  waitSeconds,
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

describe("sign-in emails, codes and new passwords", () => {
  it("links emails to the public site when it is set, and to this page's address otherwise", () => {
    expect(authRedirectUrl("/clinic/queue", { siteUrl: "https://pawfolio-ai.vercel.app/", origin: "http://localhost:3000" })).toBe("https://pawfolio-ai.vercel.app/clinic/queue");
    expect(authRedirectUrl("/clinic/queue", { siteUrl: "", origin: "http://localhost:3000" })).toBe("http://localhost:3000/clinic/queue");
    expect(authRedirectUrl("/clinic/queue", { siteUrl: "  ", origin: "http://127.0.0.1:3000" })).toBe("http://127.0.0.1:3000/clinic/queue");
  });
  it("uses only the site's origin and the checked clinic path", () => {
    expect(authRedirectUrl("/clinic/x", { siteUrl: "https://pawfolio-ai.vercel.app/some/path?q=1", origin: "http://a" })).toBe("https://pawfolio-ai.vercel.app/clinic/x");
    expect(authRedirectUrl("//evil.example", { siteUrl: "https://pawfolio-ai.vercel.app", origin: "http://a" })).toBe("https://pawfolio-ai.vercel.app/clinic/queue");
  });
  it.each(["javascript:alert(1)", "not a url", "ftp://files.example"])("ignores the unusable site address %s", (siteUrl) => {
    expect(authRedirectUrl("/clinic/queue", { siteUrl, origin: "http://localhost:3000" })).toBe("http://localhost:3000/clinic/queue");
  });

  it("accepts 6 to 10 digit codes, ignoring spaces and dashes", () => {
    expect(checkCode("123456")).toBeNull();
    expect(checkCode(" 1234-5678 ")).toBeNull();
    expect(normalizeCode(" 1234-5678 ")).toBe("12345678");
  });
  it.each(["", "12345", "12345678901", "12ab56", "١٢٣٤٥٦"])("rejects the code %j", (code) => {
    expect(checkCode(code)).toMatch(/code/);
  });

  it("asks for a long enough password typed the same twice", () => {
    expect(checkNewPassword("short", "short")).toMatch(/at least 8/);
    expect(checkNewPassword("        ", "        ")).toMatch(/at least 8/);
    expect(checkNewPassword("a".repeat(73), "a".repeat(73))).toMatch(/under 72/);
    expect(checkNewPassword("longpassword", "longpasswordx")).toMatch(/don't match/);
    expect(checkNewPassword("longpassword", "longpassword")).toBeNull();
    expect(validateLogin({ mode: "signup", email: "a@b.pk", password: "longpassword", confirm: "x" })?.field).toBe("password");
    expect(validateLogin({ mode: "signup", email: "a@b.pk", password: "longpassword", confirm: "longpassword" })).toBeNull();
  });

  it("recognises the hourly email limit", () => {
    expect(isEmailLimit({ code: "over_email_send_rate_limit", status: 429, message: "x" })).toBe(true);
    expect(isEmailLimit({ message: "email rate limit exceeded", status: 429 })).toBe(true);
    expect(isEmailLimit({ message: "Too many requests", status: 429 })).toBe(false);
    expect(isEmailLimit(null)).toBe(false);
    expect(friendlyAuthError({ code: "over_email_send_rate_limit", message: "email rate limit exceeded", status: 429 })).toMatch(/limit of sign-in emails for this hour/);
  });
  it("reads Supabase's wait time and explains it", () => {
    const err = { message: "For security purposes, you can only request this after 42 seconds.", status: 429 };
    expect(waitSeconds(err)).toBe(42);
    expect(waitSeconds({ message: "nope" })).toBeNull();
    expect(friendlyAuthError(err)).toMatch(/another in 42 seconds/);
  });
  it("explains wrong codes, existing accounts and weak passwords", () => {
    expect(friendlyAuthError({ message: "Token has expired or is invalid", status: 403 })).toMatch(/wrong or has expired/);
    expect(friendlyAuthError({ message: "User already registered", status: 422 })).toMatch(/already has an account/);
    expect(friendlyAuthError({ message: "Password should be at least 6 characters.", status: 422 })).toMatch(/stronger password/);
  });

  it("keeps a resend countdown per address", () => {
    clearCooldowns();
    const t0 = 1_000_000;
    expect(cooldownLeft("vet@clinic.pk", t0)).toBe(0);
    startCooldown(" Vet@Clinic.PK ", 60, t0);
    expect(cooldownLeft("vet@clinic.pk", t0)).toBe(60);
    expect(cooldownLeft("vet@clinic.pk", t0 + 59_500)).toBe(1);
    expect(cooldownLeft("vet@clinic.pk", t0 + 60_000)).toBe(0);
    expect(cooldownLeft("other@clinic.pk", t0)).toBe(0);
    clearCooldowns();
    expect(cooldownLeft("vet@clinic.pk", t0)).toBe(0);
  });
});
