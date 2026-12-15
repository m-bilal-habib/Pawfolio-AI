// Owner sign-in page rules: input checks, the clinic record token kept across sign-in, email link address, messages.
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  checkCode, checkEmail, claimFailure, clearCooldowns, cooldownLeft, isClaimToken, isEmailLimit, normalizeCode,
  normalizeEmail, ownerAuthMessage, ownerRedirectUrl, readClaim, startCooldown, waitSeconds,
} from "../../src/lib/owner-auth.ts";

const TOKEN = "3f2a9c1e0b7d4e8fa6c5b2d1e0f9a8b7";

describe("email and code checks", () => {
  it("cleans up and checks the email", () => {
    assert.equal(normalizeEmail("  Ayesha@Mail.PK "), "ayesha@mail.pk");
    assert.equal(checkEmail("ayesha@mail.pk"), null);
    assert.match(checkEmail("   "), /Enter your email/);
    for (const bad of ["ayesha", "ayesha@", "a@b", "a b@c.pk", `${"x".repeat(250)}@a.pk`]) assert.match(checkEmail(bad), /doesn't look right/, bad);
  });

  it("accepts the 8-digit code Supabase sends, with spaces or dashes from copying", () => {
    assert.equal(normalizeCode(" 1234 5678 "), "12345678");
    assert.equal(normalizeCode("1234-5678"), "12345678");
    assert.equal(checkCode("1234 5678"), null);
    assert.equal(checkCode("123456"), null);
    assert.match(checkCode(""), /Type the code/);
    assert.match(checkCode("12345"), /6 to 10 digit/);
    assert.match(checkCode("12ab5678"), /6 to 10 digit/);
    assert.match(checkCode("12345678901"), /6 to 10 digit/);
  });
});

describe("clinic record token", () => {
  it("accepts only share-link shaped tokens", () => {
    assert.equal(isClaimToken(TOKEN), true);
    assert.equal(isClaimToken("abc-DEF_1234"), true);
    for (const bad of [null, undefined, 42, "", "short", "has space 123", "<script>alert(1)</script>", "x".repeat(201)]) assert.equal(isClaimToken(bad), false, String(bad));
  });

  it("prefers the address, then the copy kept in this tab", () => {
    assert.equal(readClaim(`?claim=${TOKEN}`, null), TOKEN);
    assert.equal(readClaim(`?claim=${TOKEN}`, "otherToken123"), TOKEN);
    assert.equal(readClaim("", TOKEN), TOKEN, "survives the email link and a reload");
    assert.equal(readClaim("?claim=bad%20token", TOKEN), TOKEN);
    assert.equal(readClaim("?claim=bad", "also bad"), null);
    assert.equal(readClaim("", null), null);
  });
});

describe("where sign-in emails link back to", () => {
  it("uses the public site address and keeps the record token", () => {
    assert.equal(ownerRedirectUrl({ siteUrl: "https://pawfolio-ai.vercel.app/", origin: "http://127.0.0.1:3000", claim: TOKEN }), `https://pawfolio-ai.vercel.app/owner-login?claim=${TOKEN}`);
    assert.equal(ownerRedirectUrl({ siteUrl: "https://pawfolio-ai.vercel.app/some/path", origin: "x", claim: null }), "https://pawfolio-ai.vercel.app/owner-login");
  });

  it("falls back to this page's address when the site address is missing or not http(s)", () => {
    assert.equal(ownerRedirectUrl({ origin: "https://preview-1.vercel.app" }), "https://preview-1.vercel.app/owner-login");
    assert.equal(ownerRedirectUrl({ siteUrl: "not a url", origin: "https://a.vercel.app" }), "https://a.vercel.app/owner-login");
    assert.equal(ownerRedirectUrl({ siteUrl: "javascript:alert(1)", origin: "https://a.vercel.app" }), "https://a.vercel.app/owner-login");
  });

  it("drops a token that is not shaped like one", () => {
    assert.equal(ownerRedirectUrl({ origin: "https://a.vercel.app", claim: "x&next=//evil" }), "https://a.vercel.app/owner-login");
  });
});

describe("messages", () => {
  it("explains each sign-in failure in plain words", () => {
    assert.match(ownerAuthMessage({ status: 400, code: "invalid_credentials", message: "Invalid login credentials" }), /don't match.*email code/);
    assert.match(ownerAuthMessage({ status: 400, message: "Email not confirmed" }), /Choose Sign up/);
    assert.match(ownerAuthMessage({ status: 403, code: "otp_expired", message: "Token has expired or is invalid" }), /wrong or has expired/);
    assert.match(ownerAuthMessage({ timedOut: true }), /taking too long/);
    assert.match(ownerAuthMessage({ offline: true }), /Can't reach Pawfolio/);
    assert.match(ownerAuthMessage({ status: 503 }), /having trouble/);
    assert.match(ownerAuthMessage({ status: 429 }), /Too many attempts/);
    assert.match(ownerAuthMessage({}), /Something went wrong/);
  });

  it("recognises the hourly email limit and points to the code and password", () => {
    const limit = { status: 429, code: "over_email_send_rate_limit", message: "email rate limit exceeded" };
    assert.equal(isEmailLimit(limit), true);
    assert.equal(isEmailLimit({ message: "Email rate limit exceeded" }), true);
    assert.equal(isEmailLimit({ status: 429 }), false);
    assert.match(ownerAuthMessage(limit), /enter its code.*password/);
  });

  it("reads Supabase's wait time", () => {
    const e = { status: 429, message: "For security purposes, you can only request this after 42 seconds." };
    assert.equal(waitSeconds(e), 42);
    assert.equal(waitSeconds({ message: "after 99999 seconds" }), 3600);
    assert.equal(waitSeconds({}), null);
    assert.match(ownerAuthMessage(e), /another in 42 seconds/);
  });

  it("explains a failed claim and says whether to keep the token", () => {
    const other = claimFailure({ status: 403, message: "This pet is already linked to another Pawfolio account. Ask the clinic to help you link it." });
    assert.deepEqual([other.kind, other.keepToken], ["other-owner", false]);
    assert.match(other.message, /another Pawfolio account/);
    const used = claimFailure({ status: 400, message: "This link has expired or was already used. Ask the clinic to send a new one." });
    assert.deepEqual([used.kind, used.keepToken], ["used-or-expired", false]);
    const invalid = claimFailure({ status: 400, message: "This link has expired or is not valid. Ask the clinic to send a new one." });
    assert.deepEqual([invalid.kind, invalid.keepToken], ["invalid", false]);
    const offline = claimFailure({ offline: true });
    assert.deepEqual([offline.kind, offline.keepToken], ["retry", true]);
  });
});

describe("resend countdown", () => {
  beforeEach(() => clearCooldowns());

  it("counts down per address, case-insensitively", () => {
    const t = 1_000_000;
    startCooldown("A@b.pk", 60, t);
    assert.equal(cooldownLeft("a@b.pk", t), 60);
    assert.equal(cooldownLeft(" A@B.PK", t + 30_500), 30);
    assert.equal(cooldownLeft("a@b.pk", t + 60_000), 0);
    assert.equal(cooldownLeft("other@b.pk", t), 0);
  });

  it("clears every countdown", () => {
    startCooldown("a@b.pk", 60);
    clearCooldowns();
    assert.equal(cooldownLeft("a@b.pk"), 0);
  });
});
