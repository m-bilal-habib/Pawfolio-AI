// Owner sign-in page rules: input checks, the clinic record token kept across sign-in, messages and the resend countdown.
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  LINK_EMAILS, RESEND_COOLDOWN_S, checkEmail, claimFailure, clearCooldowns, cooldownLeft, isClaimToken, isEmailLimit,
  isExistingAccount, isNoAccount, linkTarget, normalizeEmail, offerPassword, ownerAuthMessage, readClaim, readLinkSession, startCooldown,
  waitSeconds,
} from "../../src/lib/owner-auth.ts";

const TOKEN = "3f2a9c1e0b7d4e8fa6c5b2d1e0f9a8b7";

describe("email checks", () => {
  it("cleans up and checks the email", () => {
    assert.equal(normalizeEmail("  Ayesha@Mail.PK "), "ayesha@mail.pk");
    assert.equal(checkEmail("ayesha@mail.pk"), null);
    assert.match(checkEmail("   "), /Enter your email/);
    for (const bad of ["ayesha", "ayesha@", "a@b", "a b@c.pk", `${"x".repeat(250)}@a.pk`]) assert.match(checkEmail(bad), /doesn't look right/, bad);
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
    assert.equal(readClaim("", TOKEN), TOKEN, "survives a reload while the owner enters the code");
    assert.equal(readClaim("?claim=bad%20token", TOKEN), TOKEN);
    assert.equal(readClaim("?claim=bad", "also bad"), null);
    assert.equal(readClaim("", null), null);
  });
});

describe("messages", () => {
  it("explains each sign-in failure in plain words", () => {
    // Supabase's default link emails are in use (EMAIL_SIGN_IN = "link"): the way out is a sign-in link, not a code.
    assert.equal(LINK_EMAILS, true);
    assert.match(ownerAuthMessage({ status: 400, code: "invalid_credentials", message: "Invalid login credentials" }), /don't match.*Email me a sign-in link/);
    assert.match(ownerAuthMessage({ status: 400, code: "email_not_confirmed", message: "Email not confirmed" }), /isn't confirmed yet.*link.*Sign up again/);
    assert.match(ownerAuthMessage({ status: 422, code: "weak_password", message: "Password should be at least 6 characters." }), /at least 8 characters/);
    assert.match(ownerAuthMessage({ status: 400, message: "Email not confirmed" }), /choose Sign up again/);
    assert.match(ownerAuthMessage({ status: 403, code: "otp_expired", message: "Token has expired or is invalid" }), /wrong or has expired.*6-digit code/);
    assert.match(ownerAuthMessage({ status: 422, code: "otp_disabled", message: "Signups not allowed for otp" }), /No Pawfolio account uses this email yet\. Choose Sign up/);
    assert.match(ownerAuthMessage({ timedOut: true }), /taking too long/);
    assert.match(ownerAuthMessage({ offline: true }), /Can't reach Pawfolio/);
    assert.match(ownerAuthMessage({ status: 503 }), /having trouble/);
    assert.match(ownerAuthMessage({ status: 429 }), /Too many attempts.*password/);
    assert.match(ownerAuthMessage({}), /Something went wrong/);
  });

  it("recognises the hourly email limit and points to the code and password", () => {
    const limit = { status: 429, code: "over_email_send_rate_limit", message: "email rate limit exceeded" };
    assert.equal(isEmailLimit(limit), true);
    assert.equal(isEmailLimit({ message: "Email rate limit exceeded" }), true);
    assert.equal(isEmailLimit({ status: 429 }), false);
    assert.match(ownerAuthMessage(limit), /If an email already arrived, use its link.*password/);
  });

  it("offers the password when emails or attempts run out, and Sign up when there is no account", () => {
    assert.equal(offerPassword({ status: 429, code: "over_email_send_rate_limit" }), true);
    assert.equal(offerPassword({ status: 429, code: "over_request_rate_limit", message: "Request rate limit reached" }), true);
    assert.equal(offerPassword({ status: 403, code: "otp_expired" }), false);
    assert.equal(isNoAccount({ status: 422, code: "otp_disabled", message: "Signups not allowed for otp" }), true);
    assert.equal(isNoAccount({ status: 422, code: "signup_disabled", message: "Signups not allowed for this instance" }), false);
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

  it("lasts a minute", () => assert.equal(RESEND_COOLDOWN_S, 60));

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

describe("email links", () => {
  it("reads the session an email link brings back, and ignores incomplete ones", () => {
    const hash = "#access_token=aaa.bbb.ccc&expires_at=1900000000&expires_in=3600&refresh_token=rrr&token_type=bearer&type=signup";
    assert.deepEqual(readLinkSession(hash), { access_token: "aaa.bbb.ccc", refresh_token: "rrr", expires_in: 3600, expires_at: 1900000000, token_type: "bearer" });
    assert.equal(readLinkSession("#access_token=aaa"), null);
    assert.equal(readLinkSession("#error=access_denied&error_code=otp_expired"), null);
    assert.equal(readLinkSession(""), null);
    assert.deepEqual(readLinkSession("access_token=a&refresh_token=r&expires_in=oops"), { access_token: "a", refresh_token: "r", expires_in: undefined, expires_at: undefined, token_type: undefined });
  });

  it("opens this page from the link, keeping a valid clinic record token and nothing else", () => {
    assert.equal(linkTarget("https://pawfolio-ai.vercel.app", null), "https://pawfolio-ai.vercel.app/owner-login");
    assert.equal(linkTarget("https://pawfolio-ai.vercel.app", TOKEN), `https://pawfolio-ai.vercel.app/owner-login?claim=${TOKEN}`);
    assert.equal(linkTarget("https://pawfolio-ai.vercel.app", "bad token<script>"), "https://pawfolio-ai.vercel.app/owner-login");
  });
});

describe("signing up with an email that has an account", () => {
  it("recognises Supabase's answer and points to Log in", () => {
    const dup = { status: 422, code: "user_already_exists", message: "User already registered" };
    assert.equal(isExistingAccount(dup), true);
    assert.equal(isExistingAccount({ message: "User already registered" }), true);
    assert.equal(isExistingAccount({ status: 400, message: "Invalid login credentials" }), false);
    assert.match(ownerAuthMessage(dup), /already exists\. Log in with your password/);
  });
});
