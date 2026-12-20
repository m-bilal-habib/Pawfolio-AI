// Owner app sign-in screen rules (mobile/src/authRules.ts): email checks, the 6-digit code and plain messages.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AuthCallError, RESEND_COOLDOWN_S, codeProblem, emailProblem, friendlyAuthMessage, isEmailLimit, isNoAccount, isWrongCode,
  offerPassword, secondsLeft, waitSeconds,
} from "../../mobile/src/authRules.ts";

describe("owner app sign-in checks", () => {
  it("checks the email", () => {
    assert.equal(emailProblem(" owner@mail.pk "), null);
    assert.match(emailProblem(""), /Enter your email/);
    for (const bad of ["owner", "owner@", "a@b", "a b@c.pk"]) assert.match(emailProblem(bad), /doesn't look right/, bad);
  });

  it("asks for all six digits of the code", () => {
    assert.equal(codeProblem("123456"), null);
    assert.match(codeProblem(""), /Enter the 6-digit code/);
    for (const short of ["12345", "12 45"]) assert.match(codeProblem(short), /has 6 digits/, short);
  });

  it("waits a minute between code emails", () => {
    assert.equal(RESEND_COOLDOWN_S, 60);
    assert.equal(secondsLeft(61_000, 1_000), 60);
    assert.equal(secondsLeft(1_000, 61_000), 0);
  });
});

describe("owner app sign-in messages", () => {
  it("explains wrong passwords, unverified emails and wrong or expired codes", () => {
    assert.match(friendlyAuthMessage("Invalid login credentials"), /don't match.*Email me a sign-in link/);
    assert.match(friendlyAuthMessage("Email not confirmed"), /isn't confirmed yet.*link/);
    assert.match(friendlyAuthMessage("Email not confirmed"), /choose Sign up again/);
    assert.match(friendlyAuthMessage({ status: 403, code: "otp_expired", message: "Token has expired or is invalid" }), /wrong or has expired.*6-digit code/);
    assert.equal(isWrongCode({ status: 403, code: "otp_expired", message: "Token has expired or is invalid" }), true);
    assert.match(friendlyAuthMessage("TypeError: Network request failed"), /Can't reach Pawfolio/);
  });

  it("says when Log in by code has no account, and offers Sign up", () => {
    const e = { status: 422, code: "otp_disabled", message: "Signups not allowed for otp" };
    assert.equal(isNoAccount(e), true);
    assert.match(friendlyAuthMessage(e), /No Pawfolio account uses this email yet\. Choose Sign up/);
  });

  it("explains the hourly email limit and the per-address wait, and offers the password", () => {
    assert.equal(isEmailLimit("email rate limit exceeded"), true);
    assert.equal(offerPassword({ status: 429, code: "over_email_send_rate_limit", message: "email rate limit exceeded" }), true);
    assert.equal(offerPassword({ status: 429, code: "over_request_rate_limit", message: "Request rate limit reached" }), true);
    assert.equal(offerPassword({ status: 403, code: "otp_expired" }), false);
    assert.match(friendlyAuthMessage("email rate limit exceeded"), /If an email already arrived, use its link.*password/);
    const wait = "For security purposes, you can only request this after 37 seconds.";
    assert.equal(waitSeconds(wait), 37);
    assert.equal(waitSeconds({ message: wait }), 37);
    assert.equal(waitSeconds("no wait"), null);
    assert.match(friendlyAuthMessage(wait), /another in 37 seconds/);
  });

  it("keeps Supabase's status and code on the error the screen sees", () => {
    const err = new AuthCallError({ status: 429, code: "over_request_rate_limit", message: "Request rate limit reached" }, "fallback");
    assert.ok(err instanceof Error);
    assert.deepEqual([err.message, err.status, err.code], ["Request rate limit reached", 429, "over_request_rate_limit"]);
    assert.equal(offerPassword(err), true);
    assert.equal(new AuthCallError(null, "Could not send the code.").message, "Could not send the code.");
  });

  it("passes other messages through, with a fallback for empty ones", () => {
    assert.equal(friendlyAuthMessage("Enter your password."), "Enter your password.");
    assert.match(friendlyAuthMessage(""), /Something went wrong/);
  });
});
