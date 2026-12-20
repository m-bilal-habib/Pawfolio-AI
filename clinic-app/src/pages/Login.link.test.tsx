// @vitest-environment jsdom
// The clinic sign-in page with Supabase's default emails (EMAIL_SIGN_IN = "link", used until a custom SMTP sender is
// set up): Sign up with an email and a password confirmed by an emailed link, and a sign-in link for accounts without a
// password. Supabase is a stub client; Login.test.tsx covers the 6-digit code emails.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCooldowns } from "@/lib/login";
import Login from "./Login";

const h = vi.hoisted(() => {
  const client = {
    auth: { signInWithOtp: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), verifyOtp: vi.fn(), resend: vi.fn() },
  };
  return {
    client,
    auth: { enabled: true, loading: false, session: null as null | { user: { id: string } }, signOut: vi.fn() },
    env: { dataMode: "supabase" as const, demoPassword: "", enableDemoLogin: false },
  };
});

vi.mock("@/app/auth", () => ({ useAuth: () => h.auth }));
vi.mock("@/lib/env", () => ({ env: h.env }));
vi.mock("@/lib/supabase", () => ({
  getSupabase: () => h.client,
  supabaseMisconfigured: () => false,
  CONFIG_HELP: "Pawfolio is missing its Supabase settings.",
}));
vi.mock("@/lib/demo", () => ({ DEMO_VETS: [], demoLoginEnabled: false }));
vi.mock("@/lib/otp", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/otp")>()), EMAIL_SIGN_IN: "link" }));

const renderLogin = () =>
  render(
    <MemoryRouter initialEntries={["/clinic/login"]}>
      <Routes>
        <Route path="/clinic/login" element={<Login />} />
      </Routes>
    </MemoryRouter>,
  );

const tabButton = (name: "Log in" | "Sign up") => within(screen.getByRole("group", { name: "Log in or sign up" })).getByRole("button", { name });
const typeEmail = (value: string) => fireEvent.change(screen.getByPlaceholderText("you@yourclinic.com"), { target: { value } });
const submit = () => fireEvent.click(document.querySelector("form button[type=submit]") as HTMLButtonElement);
const alertText = () => screen.getByRole("alert").textContent ?? "";
const signUp = (email: string, password: string) => {
  fireEvent.click(tabButton("Sign up"));
  typeEmail(email);
  fireEvent.change(screen.getByPlaceholderText("At least 8 characters"), { target: { value: password } });
  submit();
};
const target = () => `${window.location.origin}/clinic/login`;

beforeEach(() => {
  h.auth.session = null;
  clearCooldowns();
  h.client.auth.signUp.mockReset().mockResolvedValue({ data: { session: null, user: { id: "u1", identities: [{ id: "i1" }] } }, error: null });
  h.client.auth.signInWithOtp.mockReset().mockResolvedValue({ data: {}, error: null });
  h.client.auth.signInWithPassword.mockReset().mockResolvedValue({ data: {}, error: null });
  h.client.auth.resend.mockReset().mockResolvedValue({ data: {}, error: null });
  h.client.auth.verifyOtp.mockReset();
});

afterEach(() => {
  cleanup();
  history.replaceState(null, "", "/");
});

describe("Clinic login with Supabase's default link emails", () => {
  it("signs up with an email and a password, and asks to open the confirm link", async () => {
    renderLogin();
    fireEvent.click(tabButton("Sign up"));
    expect(screen.getByText(/Create your clinic account with your email and a password/)).toBeTruthy();
    signUp("  Vet@Clinic.PK ", "strong-pass-1");
    await screen.findByText("Check your email");
    expect(h.client.auth.signUp).toHaveBeenCalledWith({ email: "vet@clinic.pk", password: "strong-pass-1", options: { emailRedirectTo: target() } });
    expect(screen.getByRole("status").textContent).toMatch(/We sent a link to confirm vet@clinic\.pk\. Open it to finish creating your account/);
    expect(screen.queryByRole("textbox", { name: /Digit 1 of 6/ })).toBeNull();
    expect(h.client.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("asks for a password of at least 8 characters before creating the account", () => {
    renderLogin();
    signUp("vet@clinic.pk", "short");
    expect(alertText()).toMatch(/at least 8 characters/);
    expect(h.client.auth.signUp).not.toHaveBeenCalled();
  });

  it("says when the email already has an account, and switches to Log in in one tap", async () => {
    h.client.auth.signUp.mockResolvedValue({ data: { session: null, user: { id: "u1", identities: [] } }, error: null });
    renderLogin();
    signUp("vet@clinic.pk", "strong-pass-1");
    await waitFor(() => expect(alertText()).toMatch(/already exists/));
    expect(screen.queryByText("Check your email")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Log in with this email/ }));
    expect(tabButton("Log in").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByPlaceholderText("Your password")).toBeTruthy();
  });

  it("turns Supabase's \"already registered\" answer into Log in in one tap", async () => {
    h.client.auth.signUp.mockResolvedValue({ data: { session: null, user: null }, error: { status: 422, code: "user_already_exists", message: "User already registered" } });
    renderLogin();
    signUp("vet@clinic.pk", "strong-pass-1");
    await waitFor(() => expect(alertText()).toMatch(/already exists\. Log in with your password/));
    fireEvent.click(screen.getByRole("button", { name: /Log in with this email/ }));
    expect(tabButton("Log in").getAttribute("aria-pressed")).toBe("true");
  });

  it("opens the app straight away when Supabase signs the new account in", async () => {
    h.client.auth.signUp.mockResolvedValue({ data: { session: { access_token: "t" }, user: { id: "u1", identities: [{ id: "i1" }] } }, error: null });
    renderLogin();
    signUp("vet@clinic.pk", "strong-pass-1");
    await waitFor(() => expect(h.client.auth.signUp).toHaveBeenCalled());
    expect(screen.queryByText("Check your email")).toBeNull();
  });

  it("emails a sign-in link to an account without a password, and never creates an account", async () => {
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "No password? Email me a sign-in link" }));
    typeEmail("vet@clinic.pk");
    submit();
    await screen.findByText("Check your email");
    expect(h.client.auth.signInWithOtp).toHaveBeenCalledWith({ email: "vet@clinic.pk", options: { emailRedirectTo: target(), shouldCreateUser: false } });
    expect(screen.getByRole("status").textContent).toMatch(/We sent a sign-in link to vet@clinic\.pk/);
    expect(screen.getByRole("button", { name: /Send again in \d+ s/ })).toHaveProperty("disabled", true);
  });

  it("offers Sign up when a sign-in link is asked for an email with no account", async () => {
    h.client.auth.signInWithOtp.mockResolvedValue({ data: {}, error: { status: 422, code: "otp_disabled", message: "Signups not allowed for otp" } });
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "No password? Email me a sign-in link" }));
    typeEmail("new@clinic.pk");
    submit();
    await waitFor(() => expect(alertText()).toMatch(/No Pawfolio clinic account uses this email/));
    fireEvent.click(screen.getByRole("button", { name: /Sign up with this email/ }));
    expect(tabButton("Sign up").getAttribute("aria-pressed")).toBe("true");
  });

  it("points a wrong password to the sign-in link, not to a code", async () => {
    h.client.auth.signInWithPassword.mockResolvedValue({ data: {}, error: { status: 400, message: "Invalid login credentials" } });
    renderLogin();
    typeEmail("vet@clinic.pk");
    fireEvent.change(screen.getByPlaceholderText("Your password"), { target: { value: "wrong" } });
    submit();
    await waitFor(() => expect(alertText()).toMatch(/Email me a sign-in link/));
    expect(alertText()).not.toMatch(/6-digit/);
  });

  it("explains an expired email link and removes it from the address", () => {
    history.replaceState(null, "", "/clinic/login#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired");
    renderLogin();
    expect(alertText()).toMatch(/That email link has expired or was already used/);
    expect(window.location.hash).toBe("");
  });
});
