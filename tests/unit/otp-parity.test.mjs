// The 6-digit code rules and the web code boxes are kept as identical copies in each app (no shared package between
// the Next site, the Vite clinic app and the Expo owner app). This keeps the copies byte-identical, checks the rules
// run the same in Node, and checks the live email settings file asks for 6-digit, code-only emails.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import * as otp from "../../src/lib/otp.ts";

const root = resolve(import.meta.dirname, "../..");
const read = (p) => readFileSync(join(root, p));

describe("6-digit code rules: one copy per app", () => {
  it("keeps the rules identical in the clinic app, the owner website and the owner phone app", () => {
    const site = read("src/lib/otp.ts");
    assert.ok(site.equals(read("clinic-app/src/lib/otp.ts")), "copy src/lib/otp.ts to clinic-app/src/lib/otp.ts");
    assert.ok(site.equals(read("mobile/src/otp.ts")), "copy src/lib/otp.ts to mobile/src/otp.ts");
  });

  it("keeps the web code boxes identical in the clinic app and the owner website", () => {
    assert.ok(read("src/components/OtpInput.tsx").equals(read("clinic-app/src/components/OtpInput.tsx")), "copy src/components/OtpInput.tsx to clinic-app/src/components/OtpInput.tsx");
  });

  it("finds the code in what people paste", () => {
    assert.equal(otp.OTP_LENGTH, 6);
    assert.equal(otp.pastedCode("Your Pawfolio AI code: 123 456"), "123456");
    assert.equal(otp.pastedCode("0300 1234567"), null);
    assert.deepEqual(otp.fillFrom("", 3, "123-456"), { value: "123456", focus: 5 });
  });
});

describe("email settings kept in the repo (supabase/config.toml)", () => {
  // Line endings follow the checkout (CRLF on Windows with core.autocrlf); the checks below are about content.
  const config = read("supabase/config.toml").toString().replace(/\r\n/g, "\n");

  it("asks for 6-digit codes", () => {
    assert.match(config, /^\[auth\.email\][\s\S]*?^otp_length = 6$/m);
  });

  it("declares code-only templates for every email a person signs in or confirms with", () => {
    for (const name of ["confirmation", "magic_link", "email_change", "reauthentication"]) {
      assert.match(config, new RegExp(`\\[auth\\.email\\.template\\.${name}\\]\\nsubject = "Your Pawfolio AI verification code"\\ncontent_path = "\\./supabase/templates/${name}\\.html"`), name);
    }
  });

  it("puts the code in every template, with no link or button anywhere", () => {
    const files = readdirSync(join(root, "supabase/templates")).filter((f) => f.endsWith(".html"));
    assert.deepEqual(files.sort(), ["confirmation.html", "email_change.html", "magic_link.html", "reauthentication.html"]);
    for (const f of files) {
      const html = read(`supabase/templates/${f}`).toString();
      assert.equal(html.split("{{ .Token }}").length - 1, 1, `${f}: the code once`);
      assert.doesNotMatch(html, /ConfirmationURL|TokenHash|RedirectTo|SiteURL|<a\b|href=|<button\b/i, f);
      assert.match(html, /Enter this 6-digit verification code in Pawfolio AI\. Do not share this code with anyone\./, f);
    }
  });
});

describe("sign-in emails without a custom sender", () => {
  it("uses Supabase's default link emails until the code-only templates can be pushed", () => {
    assert.equal(otp.EMAIL_SIGN_IN, "link");
  });

  it("asks new accounts for a password of 8 to 72 characters", () => {
    assert.match(otp.newPasswordProblem(""), /at least 8 characters/);
    assert.match(otp.newPasswordProblem("       1"), /at least 8 characters/);
    assert.equal(otp.newPasswordProblem("strong-pass"), null);
    assert.match(otp.newPasswordProblem("x".repeat(73)), /under 72/);
  });

  it("explains an email link that expired or failed, and stays quiet otherwise", () => {
    assert.match(otp.emailLinkProblem("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"), /expired or was already used/);
    assert.match(otp.emailLinkProblem("#error=server_error&error_description=Something"), /didn't work/);
    assert.equal(otp.emailLinkProblem("#access_token=a&refresh_token=b"), null);
    assert.equal(otp.emailLinkProblem(""), null);
  });
});
