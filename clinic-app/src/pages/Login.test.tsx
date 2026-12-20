// @vitest-environment jsdom
// The clinic sign-in page wired to its auth, config and routing pieces: Supabase itself is replaced by a stub client,
// so these runs check what the page sends, where it goes and what it shows for each outcome.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLINIC_HOME, clearCooldowns } from "@/lib/login";
import Login from "./Login";

const h = vi.hoisted(() => {
  const client = { auth: { signInWithOtp: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), verifyOtp: vi.fn() } };
  return {
    client,
    auth: { enabled: true, loading: false, session: null as null | { user: { id: string } }, signOut: vi.fn() },
    env: { dataMode: "supabase" as "mock" | "supabase", demoPassword: "demo-pass", enableDemoLogin: false },
    sb: { client: client as typeof client | null, misconfigured: false },
    demo: { enabled: false },
  };
});

vi.mock("@/app/auth", () => ({ useAuth: () => h.auth }));
vi.mock("@/lib/env", () => ({ env: h.env }));
vi.mock("@/lib/supabase", () => ({
  getSupabase: () => h.sb.client,
  supabaseMisconfigured: () => h.sb.misconfigured,
  CONFIG_HELP: "Pawfolio is missing its Supabase settings.",
}));
vi.mock("@/lib/demo", () => ({
  DEMO_VETS: [
    { email: "dr.ali.raza@greenpaws-vet.example", label: "Dr. Ali Raza", clinic: "Green Paws Veterinary Clinic" },
    { email: "dr.sana.malik@citypets-clinic.example", label: "Dr. Sana Malik", clinic: "City Pets Animal Hospital" },
  ],
  get demoLoginEnabled() {
    return h.demo.enabled;
  },
}));
// These runs cover the 6-digit code emails (EMAIL_SIGN_IN = "code"); Login.link.test.tsx covers Supabase's default link
// emails, used until a custom SMTP sender is set up.
vi.mock("@/lib/otp", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/otp")>()), EMAIL_SIGN_IN: "code" }));
// A short time limit so the timeout case runs quickly; everything else is the real module.
vi.mock("@/lib/login", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/login")>()), AUTH_TIMEOUT_MS: 40 }));

function Landed() {
  const location = useLocation();
  return <p data-testid="landed">{location.pathname + location.search}</p>;
}

function renderLogin(from?: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/clinic/login", state: from === undefined ? null : { from } }]}>
      <Routes>
        <Route path="/clinic/login" element={<Login />} />
        <Route path="*" element={<Landed />} />
      </Routes>
    </MemoryRouter>,
  );
}

const emailInput = () => screen.getByPlaceholderText("you@yourclinic.com") as HTMLInputElement;
const passwordInput = () => screen.getByPlaceholderText("Your password") as HTMLInputElement;
const typeEmail = (value: string) => fireEvent.change(emailInput(), { target: { value } });
const submitButton = () => document.querySelector("form button[type=submit]") as HTMLButtonElement;
const tabButton = (name: "Log in" | "Sign up") => within(screen.getByRole("group", { name: "Log in or sign up" })).getByRole("button", { name });
const codeBoxes = () => screen.getAllByRole("textbox", { name: /^Digit \d of 6$/ }) as HTMLInputElement[];
/** Pastes text into the first code box, as copying the code from the email does. */
const pasteCode = (text: string) => fireEvent.paste(codeBoxes()[0], { clipboardData: { getData: () => text } as unknown as DataTransfer });
/** Sign up with an email: the verification-code path. */
const startSignUp = (address = "vet@clinic.pk") => {
  fireEvent.click(tabButton("Sign up"));
  typeEmail(address);
  fireEvent.click(submitButton());
};

beforeEach(() => {
  h.auth.enabled = true;
  h.auth.loading = false;
  h.auth.session = null;
  h.env.dataMode = "supabase";
  h.sb.client = h.client;
  h.sb.misconfigured = false;
  h.demo.enabled = false;
  clearCooldowns(); // the resend countdown is kept per address
  h.client.auth.signUp.mockReset().mockResolvedValue({ data: { session: null }, error: null });
  h.client.auth.verifyOtp.mockReset().mockResolvedValue({ data: {}, error: null });
  h.client.auth.signInWithOtp.mockReset().mockResolvedValue({ data: {}, error: null });
  h.client.auth.signInWithPassword.mockReset().mockResolvedValue({ data: {}, error: null });
});

afterEach(() => {
  cleanup();
});


describe("Clinic login page: Log in and Sign up", () => {
  it("opens on Log in with exactly two choices and the website's links", () => {
    renderLogin();
    expect(screen.getByRole("heading", { level: 1, name: "Welcome back to your clinic." })).toBeTruthy();
    const group = screen.getByRole("group", { name: "Log in or sign up" });
    expect([...group.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Log in", "Sign up"]);
    expect(tabButton("Log in").getAttribute("aria-pressed")).toBe("true");
    expect(passwordInput()).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^(new account|email code|password)$/i })).toBeNull();
    expect(screen.getByRole("link", { name: "Pawfolio AI home" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: "Open the Pet Owner App" }).getAttribute("href")).toBe("/owner/login");
    expect(screen.getByText("Decision support software, not a medical device. It does not diagnose, prescribe, or recommend doses.")).toBeTruthy();
    expect(document.querySelector("main")?.getAttribute("data-mode")).toBe("brand");
  });

  it("logs in with a password and keeps the button busy while the app opens", async () => {
    renderLogin();
    typeEmail("Vet@Clinic.pk");
    fireEvent.change(passwordInput(), { target: { value: "correct horse" } });
    fireEvent.click(submitButton());
    await waitFor(() => expect(h.client.auth.signInWithPassword).toHaveBeenCalledWith({ email: "vet@clinic.pk", password: "correct horse" }));
    const button = submitButton();
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(h.client.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("asks for the password before calling Supabase", async () => {
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toBe("Enter your password.");
    expect(passwordInput().getAttribute("aria-invalid")).toBe("true");
    expect(emailInput().getAttribute("aria-invalid")).toBeNull();
    expect(h.client.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("does not call Supabase for an invalid email and marks the field", async () => {
    renderLogin();
    typeEmail("not-an-email");
    fireEvent.change(passwordInput(), { target: { value: "x" } });
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/doesn't look right/);
    expect(emailInput().getAttribute("aria-invalid")).toBe("true");
    expect(emailInput().getAttribute("aria-describedby")).toBe("login-error");
    expect(h.client.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("explains a wrong password and lets the user try again", async () => {
    h.client.auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: "Invalid login credentials", status: 400 } });
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.change(passwordInput(), { target: { value: "wrong" } });
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/email and password don't match.*email code/);
    expect(submitButton().disabled).toBe(false);
  });

  it("lets an account without a password log in with an email code, and back", async () => {
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: /don't have a password yet/i }));
    expect(screen.queryByPlaceholderText("Your password")).toBeNull();
    expect(tabButton("Log in").getAttribute("aria-pressed")).toBe("true");
    typeEmail("vet@clinic.pk");
    fireEvent.click(screen.getByRole("button", { name: /^email me a 6-digit code$/i }));
    expect(await screen.findByText("Check your email")).toBeTruthy();
    expect(screen.getByText(/We sent a 6-digit verification code/)).toBeTruthy();
    // Log in never creates an account.
    expect(h.client.auth.signInWithOtp).toHaveBeenCalledWith({ email: "vet@clinic.pk", options: { shouldCreateUser: false } });
    fireEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    fireEvent.click(screen.getByRole("button", { name: /use my password instead/i }));
    expect(passwordInput()).toBeTruthy();
  });

  it("clears the error when switching between Log in and Sign up", async () => {
    renderLogin();
    fireEvent.click(submitButton());
    await screen.findByRole("alert");
    fireEvent.click(tabButton("Sign up"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("signs up with a verification code sent to the cleaned-up address", async () => {
    renderLogin();
    fireEvent.click(tabButton("Sign up"));
    expect(screen.getByRole("heading", { level: 1, name: "Create your clinic account." })).toBeTruthy();
    expect(screen.getByText(/New to Pawfolio\? Verify your email to create your clinic account/)).toBeTruthy();
    expect(screen.queryByPlaceholderText("Your password")).toBeNull();
    typeEmail("  Dr.Ali@GreenPaws.PK ");
    fireEvent.click(submitButton());
    expect(await screen.findByText("Check your email")).toBeTruthy();
    expect(screen.getByText("dr.ali@greenpaws.pk")).toBeTruthy();
    expect(screen.getByText(/We sent a 6-digit verification code to/)).toBeTruthy();
    expect(screen.getByText(/Copy and paste it below to continue/)).toBeTruthy();
    // Sign up may create the account; the email carries only the code (no link back to any page).
    expect(h.client.auth.signInWithOtp).toHaveBeenCalledWith({ email: "dr.ali@greenpaws.pk", options: { shouldCreateUser: true } });
    expect(h.client.auth.signUp).not.toHaveBeenCalled();

    // Six labelled boxes; pasting the code (spaces and all) checks it straight away.
    expect(screen.getByRole("group", { name: "6-digit code" })).toBeTruthy();
    expect(codeBoxes()).toHaveLength(6);
    expect(document.activeElement).toBe(codeBoxes()[0]);
    pasteCode(" 123 456 ");
    await waitFor(() => expect(h.client.auth.verifyOtp).toHaveBeenCalledWith({ email: "dr.ali@greenpaws.pk", token: "123456", type: "email" }));
    expect(submitButton().textContent).toMatch(/Verifying code…/);
    expect(screen.getByText("Verifying code…", { selector: ".sr-only" })).toBeTruthy();
  });

  it("never asks Supabase to put a link in the email, wherever the user came from", async () => {
    renderLogin("/clinic/patients/42?tab=visits");
    startSignUp();
    await screen.findByText("Check your email");
    expect(Object.keys(h.client.auth.signInWithOtp.mock.calls[0][0].options)).toEqual(["shouldCreateUser"]);
  });

  it("checks the code once when it is pasted and Enter is pressed too", async () => {
    let finish: (v: unknown) => void = () => {};
    h.client.auth.verifyOtp.mockReturnValue(new Promise((r) => (finish = r)));
    renderLogin();
    startSignUp();
    await screen.findByText("Check your email");
    pasteCode("482913");
    fireEvent.submit(codeBoxes()[0].closest("form")!);
    fireEvent.click(submitButton());
    finish({ data: {}, error: null });
    await waitFor(() => expect(h.client.auth.verifyOtp).toHaveBeenCalledTimes(1));
  });

  it("checks a code typed digit by digit as soon as the last box is filled", async () => {
    renderLogin();
    startSignUp();
    await screen.findByText("Check your email");
    for (const [i, d] of [..."048291"].entries()) fireEvent.change(codeBoxes()[i], { target: { value: d } });
    await waitFor(() => expect(h.client.auth.verifyOtp).toHaveBeenCalledWith({ email: "vet@clinic.pk", token: "048291", type: "email" }));
  });

  it("goes straight to the code box when a code already arrived, without sending another email", () => {
    renderLogin();
    fireEvent.click(tabButton("Sign up"));
    typeEmail("vet@clinic.pk");
    fireEvent.click(screen.getByRole("button", { name: /already got a code\? enter it here/i }));
    expect(screen.getByText("Check your email")).toBeTruthy();
    expect(codeBoxes()).toHaveLength(6);
    expect(h.client.auth.signInWithOtp).not.toHaveBeenCalled();
    expect(screen.getByText(/Enter the 6-digit code from the email we sent to/)).toBeTruthy();
    expect(screen.queryByText(/We sent a/)).toBeNull();
  });

  it("asks for the email before opening the code box", async () => {
    renderLogin();
    fireEvent.click(tabButton("Sign up"));
    fireEvent.click(screen.getByRole("button", { name: /already got a code/i }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Enter your email/);
    expect(screen.queryByText("Check your email")).toBeNull();
  });

  it("does not check a code with empty boxes", async () => {
    renderLogin();
    startSignUp();
    await screen.findByText("Check your email");
    pasteCode("12");
    fireEvent.click(screen.getByRole("button", { name: /verify and create my account/i }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/has 6 digits/);
    expect(codeBoxes().every((b) => b.getAttribute("aria-invalid") === "true")).toBe(true);
    expect(screen.getByRole("group", { name: "6-digit code" }).getAttribute("aria-describedby")).toBe("login-error");
    expect(h.client.auth.verifyOtp).not.toHaveBeenCalled();
  });

  it("explains a wrong or expired code, empties the boxes and puts the cursor back in the first", async () => {
    h.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { message: "Token has expired or is invalid", status: 403, code: "otp_expired" } });
    renderLogin();
    startSignUp();
    await screen.findByText("Check your email");
    pasteCode("123456");
    expect((await screen.findByRole("alert")).textContent).toMatch(/wrong or has expired/);
    await waitFor(() => expect(codeBoxes().map((b) => b.value).join("")).toBe(""));
    await waitFor(() => expect(document.activeElement).toBe(codeBoxes()[0]));
    expect(submitButton().disabled).toBe(false);
  });

  it("offers password log-in when code checks are rate limited", async () => {
    h.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { message: "Request rate limit reached", status: 429, code: "over_request_rate_limit" } });
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: /don't have a password yet/i }));
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    await screen.findByText("Check your email");
    pasteCode("123456");
    expect((await screen.findByRole("alert")).textContent).toMatch(/Too many attempts/);
    fireEvent.click(screen.getByRole("button", { name: /log in with a password instead/i }));
    expect(emailInput().value).toBe("vet@clinic.pk");
    expect(passwordInput()).toBeTruthy();
  });

  it("explains that Log in by code needs an account, and switches to Sign up in one tap", async () => {
    h.client.auth.signInWithOtp.mockResolvedValue({ data: {}, error: { message: "Signups not allowed for otp", status: 422, code: "otp_disabled" } });
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: /don't have a password yet/i }));
    typeEmail("new@clinic.pk");
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/No Pawfolio clinic account uses this email yet/);
    expect(screen.queryByText("Check your email")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /sign up with this email/i }));
    expect(tabButton("Sign up").getAttribute("aria-pressed")).toBe("true");
    expect(emailInput().value).toBe("new@clinic.pk");
  });

  it("starts a 60 second countdown before the email can be sent again", async () => {
    renderLogin();
    startSignUp();
    await screen.findByText("Check your email");
    const again = screen.getByRole("button", { name: /resend code in (59|60) s/i }) as HTMLButtonElement;
    expect(again.disabled).toBe(true);
    fireEvent.click(again);
    expect(h.client.auth.signInWithOtp).toHaveBeenCalledTimes(1);
  });

  it("keeps the countdown when the user goes back and asks again", async () => {
    renderLogin();
    startSignUp();
    await screen.findByText("Check your email");
    fireEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    const button = screen.getByRole("button", { name: /send verification code \((59|60) s\)/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(h.client.auth.signInWithOtp).toHaveBeenCalledTimes(1);
  });

  it("re-sends the code once the minute has passed", async () => {
    renderLogin();
    startSignUp();
    await screen.findByText("Check your email");
    clearCooldowns();
    fireEvent.click(await screen.findByRole("button", { name: "Resend code" }, { timeout: 2500 }));
    await waitFor(() => expect(h.client.auth.signInWithOtp).toHaveBeenCalledTimes(2));
  });

  it("explains the hourly email limit and offers password log-in in one tap", async () => {
    h.client.auth.signInWithOtp.mockResolvedValue({ data: {}, error: { message: "email rate limit exceeded", status: 429, code: "over_email_send_rate_limit" } });
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: /don't have a password yet/i }));
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/limit of verification emails for this hour/);
    fireEvent.click(screen.getByRole("button", { name: /log in with a password instead/i }));
    expect(emailInput().value).toBe("vet@clinic.pk");
    expect(passwordInput()).toBeTruthy();
  });

  it("still offers the code box when the email limit is hit during sign up", async () => {
    h.client.auth.signInWithOtp.mockResolvedValue({ data: {}, error: { message: "email rate limit exceeded", status: 429, code: "over_email_send_rate_limit" } });
    renderLogin();
    startSignUp();
    expect((await screen.findByRole("alert")).textContent).toMatch(/If a code already arrived, enter it/);
    expect(screen.getByRole("button", { name: /already got a code/i })).toBeTruthy();
  });

  it("turns Supabase's 'wait N seconds' answer into a countdown", async () => {
    h.client.auth.signInWithOtp.mockResolvedValue({ data: {}, error: { message: "For security purposes, you can only request this after 42 seconds.", status: 429 } });
    renderLogin();
    startSignUp();
    expect((await screen.findByRole("alert")).textContent).toMatch(/another in 42 seconds/);
    expect((screen.getByRole("button", { name: /send verification code \(4[12] s\)/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("explains a network failure", async () => {
    h.client.auth.signInWithOtp.mockRejectedValue(new TypeError("Failed to fetch"));
    renderLogin();
    startSignUp();
    expect((await screen.findByRole("alert")).textContent).toMatch(/internet connection/);
    expect(screen.queryByText("Check your email")).toBeNull();
  });

  it("gives up when Supabase does not answer in time", async () => {
    h.client.auth.signInWithPassword.mockReturnValue(new Promise(() => {}));
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.change(passwordInput(), { target: { value: "pw" } });
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/taking too long/);
    expect(submitButton().disabled).toBe(false);
  });

  it("sends only one request when the button is pressed twice", async () => {
    let finish: (v: unknown) => void = () => {};
    h.client.auth.signInWithOtp.mockReturnValue(new Promise((r) => (finish = r)));
    renderLogin();
    fireEvent.click(tabButton("Sign up"));
    typeEmail("vet@clinic.pk");
    const form = emailInput().closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    finish({ data: {}, error: null });
    await screen.findByText("Check your email");
    expect(h.client.auth.signInWithOtp).toHaveBeenCalledTimes(1);
  });

  it("shows the setup help when the Supabase client is missing at sign-in", async () => {
    h.sb.client = null;
    renderLogin();
    startSignUp();
    expect((await screen.findByRole("alert")).textContent).toBe("Pawfolio is missing its Supabase settings.");
  });
});

describe("Clinic login page: session, setup and demo", () => {
  it("shows the setup help instead of the form when Supabase is misconfigured", () => {
    h.sb.misconfigured = true;
    renderLogin();
    expect(screen.getByRole("alert").textContent).toBe("Pawfolio is missing its Supabase settings.");
    expect(screen.queryByPlaceholderText("you@yourclinic.com")).toBeNull();
  });

  it("opens the clinic straight away in sample-data mode", () => {
    h.env.dataMode = "mock";
    renderLogin("/clinic/patients");
    expect(screen.queryByPlaceholderText("you@yourclinic.com")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /continue to the clinic/i }));
    expect(screen.getByTestId("landed").textContent).toBe("/clinic/patients");
  });

  it("shows a loader while the saved session is being checked", () => {
    h.auth.loading = true;
    renderLogin();
    expect(screen.getByRole("status").textContent).toMatch(/Checking your session/);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("sends a signed-in user on to the page they asked for", () => {
    h.auth.session = { user: { id: "u1" } };
    renderLogin("/clinic/settings");
    expect(screen.getByTestId("landed").textContent).toBe("/clinic/settings");
  });

  it("sends a signed-in user to the clinic home when the return page is unsafe", () => {
    h.auth.session = { user: { id: "u1" } };
    renderLogin("https://evil.example");
    expect(screen.getByTestId("landed").textContent).toBe(CLINIC_HOME);
  });

  it("hides the demo buttons unless demo sign-in is on", () => {
    renderLogin();
    expect(screen.queryByRole("button", { name: /demo vet/i })).toBeNull();
  });

  it("signs in to a demo account with the demo password", async () => {
    h.demo.enabled = true;
    renderLogin();
    const buttons = screen.getAllByRole("button", { name: /demo vet/i });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[1]);
    await waitFor(() => expect(h.client.auth.signInWithPassword).toHaveBeenCalledWith({ email: "dr.sana.malik@citypets-clinic.example", password: "demo-pass" }));
  });

  it("explains a failed demo sign-in", async () => {
    h.demo.enabled = true;
    h.client.auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: "Invalid login credentials", status: 400 } });
    renderLogin();
    fireEvent.click(screen.getAllByRole("button", { name: /demo vet/i })[0]);
    expect((await screen.findByRole("alert")).textContent).toMatch(/^Demo sign-in failed\./);
  });
});
