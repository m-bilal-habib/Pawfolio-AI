// Owner app sign-in screen rules (mobile/src/authRules.ts): email and code checks and plain messages.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { codeProblem, emailProblem, friendlyAuthMessage, isEmailLimit, normalizeCode, waitSeconds } from "../../mobile/src/authRules.ts";

describe("owner app sign-in checks", () => {
  it("checks the email", () => {
    assert.equal(emailProblem(" owner@mail.pk "), null);
    assert.match(emailProblem(""), /Enter your email/);
    for (const bad of ["owner", "owner@", "a@b", "a b@c.pk"]) assert.match(emailProblem(bad), /doesn't look right/, bad);
  });

  it("accepts the 8-digit code with spaces or dashes and rejects anything else", () => {
    assert.equal(normalizeCode("1234 5678"), "12345678");
    assert.equal(normalizeCode("1234-5678"), "12345678");
    assert.equal(codeProblem("1234 5678"), null);
    assert.equal(codeProblem("123456"), null);
    assert.match(codeProblem(""), /Type the code/);
    for (const bad of ["12345", "12ab5678", "12345678901"]) assert.match(codeProblem(bad), /6 to 10 digit/, bad);
  });
});

describe("owner app sign-in messages", () => {
  it("explains wrong passwords, unverified emails and expired codes", () => {
    assert.match(friendlyAuthMessage("Invalid login credentials"), /don't match.*email code/);
    assert.match(friendlyAuthMessage("Email not confirmed"), /Choose Sign up/);
    assert.match(friendlyAuthMessage("Token has expired or is invalid"), /wrong or has expired/);
    assert.match(friendlyAuthMessage("TypeError: Network request failed"), /Can't reach Pawfolio/);
  });

  it("explains the hourly email limit and the per-address wait", () => {
    assert.equal(isEmailLimit("email rate limit exceeded"), true);
    assert.match(friendlyAuthMessage("email rate limit exceeded"), /enter its code.*password/);
    const wait = "For security purposes, you can only request this after 37 seconds.";
    assert.equal(waitSeconds(wait), 37);
    assert.equal(waitSeconds("no wait"), null);
    assert.match(friendlyAuthMessage(wait), /another in 37 seconds/);
  });

  it("passes other messages through, with a fallback for empty ones", () => {
    assert.equal(friendlyAuthMessage("Enter your password."), "Enter your password.");
    assert.match(friendlyAuthMessage(""), /Something went wrong/);
  });
});
