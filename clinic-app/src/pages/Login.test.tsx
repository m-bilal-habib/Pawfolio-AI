// @vitest-environment jsdom
// The clinic sign-in page wired to its auth, config and routing pieces: Supabase itself is replaced by a stub client,
// so these runs check what the page sends, where it goes and what it shows for each outcome.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCooldowns } from "@/lib/login";
import Login from "./Login";

const h = vi.hoisted(() => {
  const client = { auth: { signInWithOtp: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), verifyOtp: vi.fn(), resend: vi.fn() } };
  return {
    client,
    auth: { enabled: true, loading: false, session: null as null | { user: { id: string } }, signOut: vi.fn() },
    env: { dataMode: "supabase" as "mock" | "supabase", demoPassword: "demo-pass", enableDemoLogin: false, siteUrl: "" },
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
const submitButton = () => screen.getByRole("button", { name: /^email me a code|^sign in$|sending email|signing in|create clinic account|creating account/i });

beforeEach(() => {
  h.auth.enabled = true;
  h.auth.loading = false;
  h.auth.session = null;
  h.env.dataMode = "supabase";
  h.sb.client = h.client;
  h.sb.misconfigured = false;
  h.demo.enabled = false;
  h.env.siteUrl = "";
  clearCooldowns(); // the resend countdown is kept per address
  h.client.auth.signUp.mockReset().mockResolvedValue({ data: { session: null }, error: null });
  h.client.auth.verifyOtp.mockReset().mockResolvedValue({ data: {}, error: null });
  h.client.auth.resend.mockReset().mockResolvedValue({ data: {}, error: null });
  h.client.auth.signInWithOtp.mockReset().mockResolvedValue({ data: {}, error: null });
  h.client.auth.signInWithPassword.mockReset().mockResolvedValue({ data: {}, error: null });
});

afterEach(() => {
  cleanup();
});

describe("Clinic login page", () => {
  it("shows the clinic sign-in form with the website's links and notice", () => {
    renderLogin();
    expect(screen.getByRole("heading", { level: 1, name: "Welcome back to your clinic." })).toBeTruthy();
    expect(screen.getByText("clinic portal")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Email code" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("link", { name: "Pawfolio AI home" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: "Open the Pet Owner App" }).getAttribute("href")).toBe("/owner/login");
    expect(screen.getByText("Decision support software, not a medical device. It does not diagnose, prescribe, or recommend doses.")).toBeTruthy();
    expect(document.querySelector("main")?.getAttribute("data-mode")).toBe("brand");
  });

  it("emails a sign-in link to the cleaned-up address and shows the sent state", async () => {
    renderLogin();
    typeEmail("  Dr.Ali@GreenPaws.PK ");
    fireEvent.click(submitButton());

    expect(await screen.findByText("Check your email")).toBeTruthy();
    expect(screen.getByText("dr.ali@greenpaws.pk")).toBeTruthy();
    expect(h.client.auth.signInWithOtp).toHaveBeenCalledTimes(1);
    expect(h.client.auth.signInWithOtp).toHaveBeenCalledWith({
      email: "dr.ali@greenpaws.pk",
      options: { emailRedirectTo: `${window.location.origin}/clinic/queue` },
    });

    fireEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    expect(emailInput()).toBeTruthy();
  });

  it("sends the link back to the clinic page the user asked for", async () => {
    renderLogin("/clinic/patients/42?tab=visits");
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    await screen.findByText("Check your email");
    expect(h.client.auth.signInWithOtp.mock.calls[0][0].options.emailRedirectTo).toBe(`${window.location.origin}/clinic/patients/42?tab=visits`);
  });

  it.each(["//evil.example/clinic", "https://evil.example/clinic", "/owner", "/clinic/login"])("ignores the unsafe return page %s", async (from) => {
    renderLogin(from);
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    await screen.findByText("Check your email");
    expect(h.client.auth.signInWithOtp.mock.calls[0][0].options.emailRedirectTo).toBe(`${window.location.origin}/clinic/queue`);
  });

  it("does not call Supabase for an invalid email and marks the field", async () => {
    renderLogin();
    typeEmail("not-an-email");
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/doesn't look right/);
    expect(emailInput().getAttribute("aria-invalid")).toBe("true");
    expect(emailInput().getAttribute("aria-describedby")).toBe("login-error");
    expect(h.client.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("asks for a password in password mode before calling Supabase", async () => {
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Password" }));
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toBe("Enter your password.");
    expect(passwordInput().getAttribute("aria-invalid")).toBe("true");
    expect(emailInput().getAttribute("aria-invalid")).toBeNull();
    expect(h.client.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("clears the error when switching sign-in method", async () => {
    renderLogin();
    fireEvent.click(submitButton());
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Password" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("signs in with a password and keeps the button busy while the app opens", async () => {
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Password" }));
    typeEmail("Vet@Clinic.pk");
    fireEvent.change(passwordInput(), { target: { value: "correct horse" } });
    fireEvent.click(submitButton());

    await waitFor(() => expect(h.client.auth.signInWithPassword).toHaveBeenCalledWith({ email: "vet@clinic.pk", password: "correct horse" }));
    const button = screen.getByRole("button", { name: /signing in/i });
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("explains a wrong password and lets the user try again", async () => {
    h.client.auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: "Invalid login credentials", status: 400 } });
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Password" }));
    typeEmail("vet@clinic.pk");
    fireEvent.change(passwordInput(), { target: { value: "wrong" } });
    fireEvent.click(submitButton());

    expect((await screen.findByRole("alert")).textContent).toMatch(/email and password don't match/);
    expect((screen.getByRole("button", { name: /^sign in$/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("explains a network failure", async () => {
    h.client.auth.signInWithOtp.mockRejectedValue(new TypeError("Failed to fetch"));
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/internet connection/);
    expect(screen.queryByText("Check your email")).toBeNull();
  });

  it("gives up when Supabase does not answer in time", async () => {
    h.client.auth.signInWithOtp.mockReturnValue(new Promise(() => {}));
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/taking too long/);
    expect((screen.getByRole("button", { name: /^email me a code$/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("sends only one request when the button is pressed twice", async () => {
    let finish: (v: unknown) => void = () => {};
    h.client.auth.signInWithOtp.mockReturnValue(new Promise((r) => (finish = r)));
    renderLogin();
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
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toBe("Pawfolio is missing its Supabase settings.");
  });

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

  it("sends a signed-in user to the queue when the return page is unsafe", () => {
    h.auth.session = { user: { id: "u1" } };
    renderLogin("https://evil.example");
    expect(screen.getByTestId("landed").textContent).toBe("/clinic/queue");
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
    await waitFor(() =>
      expect(h.client.auth.signInWithPassword).toHaveBeenCalledWith({ email: "dr.sana.malik@citypets-clinic.example", password: "demo-pass" }),
    );
  });

  it("explains a failed demo sign-in", async () => {
    h.demo.enabled = true;
    h.client.auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: "Invalid login credentials", status: 400 } });
    renderLogin();
    fireEvent.click(screen.getAllByRole("button", { name: /demo vet/i })[0]);
    expect((await screen.findByRole("alert")).textContent).toMatch(/^Demo sign-in failed\./);
  });
});

describe("Clinic login page: email code, new accounts and the email limit", () => {
  const codeInput = () => screen.getByPlaceholderText("e.g. 12345678") as HTMLInputElement;

  it("signs in with the code from the email on any device", async () => {
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    await screen.findByText("Check your email");
    fireEvent.change(codeInput(), { target: { value: " 1234 5678 " } });
    fireEvent.click(screen.getByRole("button", { name: /sign in with code/i }));
    await waitFor(() => expect(h.client.auth.verifyOtp).toHaveBeenCalledWith({ email: "vet@clinic.pk", token: "12345678", type: "email" }));
  });

  it("does not check a code that is not 6 to 10 digits", async () => {
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    await screen.findByText("Check your email");
    fireEvent.change(codeInput(), { target: { value: "12ab" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in with code/i }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/6 to 10 digit/);
    expect(codeInput().getAttribute("aria-invalid")).toBe("true");
    expect(h.client.auth.verifyOtp).not.toHaveBeenCalled();
  });

  it("explains a wrong or expired code", async () => {
    h.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { message: "Token has expired or is invalid", status: 403 } });
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    await screen.findByText("Check your email");
    fireEvent.change(codeInput(), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in with code/i }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/wrong or has expired/);
  });

  it("starts a 60 second countdown before the email can be sent again", async () => {
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    await screen.findByText("Check your email");
    const again = screen.getByRole("button", { name: /send again in (59|60) s/i }) as HTMLButtonElement;
    expect(again.disabled).toBe(true);
    fireEvent.click(again);
    expect(h.client.auth.signInWithOtp).toHaveBeenCalledTimes(1);
  });

  it("keeps the countdown when the user goes back and asks again", async () => {
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    await screen.findByText("Check your email");
    fireEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    const button = screen.getByRole("button", { name: /email me a code \((59|60) s\)/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(h.client.auth.signInWithOtp).toHaveBeenCalledTimes(1);
  });

  it("explains the hourly email limit and offers password sign-in in one tap", async () => {
    h.client.auth.signInWithOtp.mockResolvedValue({ data: {}, error: { message: "email rate limit exceeded", status: 429, code: "over_email_send_rate_limit" } });
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/limit of sign-in emails for this hour/);
    fireEvent.click(screen.getByRole("button", { name: /sign in with a password instead/i }));
    expect(screen.getByRole("button", { name: "Password" }).getAttribute("aria-pressed")).toBe("true");
    expect(emailInput().value).toBe("vet@clinic.pk");
    expect(passwordInput()).toBeTruthy();
  });

  it("turns Supabase's 'wait N seconds' answer into a countdown", async () => {
    h.client.auth.signInWithOtp.mockResolvedValue({ data: {}, error: { message: "For security purposes, you can only request this after 42 seconds.", status: 429 } });
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/another in 42 seconds/);
    expect((screen.getByRole("button", { name: /email me a code \(4[12] s\)/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("creates a clinic account with a password and confirms it with the emailed code", async () => {
    renderLogin("/clinic/settings");
    fireEvent.click(screen.getByRole("button", { name: "New account" }));
    typeEmail(" New@Clinic.PK ");
    fireEvent.change(screen.getByPlaceholderText("At least 8 characters"), { target: { value: "longpassword" } });
    fireEvent.change(screen.getByPlaceholderText("Same password"), { target: { value: "longpassword" } });
    fireEvent.click(submitButton());
    await screen.findByText("Check your email");
    expect(h.client.auth.signUp).toHaveBeenCalledWith({
      email: "new@clinic.pk",
      password: "longpassword",
      options: { emailRedirectTo: `${window.location.origin}/clinic/settings` },
    });
    fireEvent.change(codeInput(), { target: { value: "87654321" } });
    fireEvent.click(screen.getByRole("button", { name: /confirm and open the clinic/i }));
    await waitFor(() => expect(h.client.auth.verifyOtp).toHaveBeenCalledWith({ email: "new@clinic.pk", token: "87654321", type: "signup" }));
  });

  it("checks the new password before creating the account", async () => {
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "New account" }));
    typeEmail("new@clinic.pk");
    fireEvent.change(screen.getByPlaceholderText("At least 8 characters"), { target: { value: "longpassword" } });
    fireEvent.change(screen.getByPlaceholderText("Same password"), { target: { value: "longpasswrd" } });
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/don't match/);
    expect(h.client.auth.signUp).not.toHaveBeenCalled();
  });

  it("says when the email already has an account", async () => {
    h.client.auth.signUp.mockResolvedValue({ data: {}, error: { message: "User already registered", status: 422 } });
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "New account" }));
    typeEmail("vet@clinic.pk");
    fireEvent.change(screen.getByPlaceholderText("At least 8 characters"), { target: { value: "longpassword" } });
    fireEvent.change(screen.getByPlaceholderText("Same password"), { target: { value: "longpassword" } });
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/already has an account/);
  });

  it("re-sends a new account's confirmation email, not a sign-in email", async () => {
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "New account" }));
    typeEmail("new@clinic.pk");
    fireEvent.change(screen.getByPlaceholderText("At least 8 characters"), { target: { value: "longpassword" } });
    fireEvent.change(screen.getByPlaceholderText("Same password"), { target: { value: "longpassword" } });
    fireEvent.click(submitButton());
    await screen.findByText("Check your email");
    clearCooldowns(); // the minute has passed
    fireEvent.click(await screen.findByRole("button", { name: "Send the email again" }, { timeout: 2500 }));
    await waitFor(() => expect(h.client.auth.resend).toHaveBeenCalledWith({ type: "signup", email: "new@clinic.pk", options: { emailRedirectTo: `${window.location.origin}/clinic/queue` } }));
    expect(h.client.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("links emails to the public site address when one is set", async () => {
    h.env.siteUrl = "https://pawfolio-ai.vercel.app/";
    renderLogin("/clinic/patients/7");
    typeEmail("vet@clinic.pk");
    fireEvent.click(submitButton());
    await screen.findByText("Check your email");
    expect(h.client.auth.signInWithOtp.mock.calls[0][0].options.emailRedirectTo).toBe("https://pawfolio-ai.vercel.app/clinic/patients/7");
  });
});
