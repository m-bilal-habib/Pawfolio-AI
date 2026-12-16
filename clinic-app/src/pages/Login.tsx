import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Clock, KeyRound, Mail, Mic, PawPrint, ShieldCheck, UserPlus, Users } from "lucide-react";
import { BrandLockup, BrandMascot } from "@/components/BrandMark";
import { useAuth } from "@/app/auth";
import { Button } from "@/components/kit";
import { OtpInput, type OtpInputHandle } from "@/components/OtpInput";
import { PawLoader } from "@/components/PawLoader";
import { cn } from "@/lib/utils";
import { env } from "@/lib/env";
import { DEMO_VETS, demoLoginEnabled } from "@/lib/demo";
import {
  AUTH_TIMEOUT_MS,
  cooldownLeft,
  friendlyAuthError,
  isNoAccount,
  normalizeEmail,
  offerPassword,
  safeRedirect,
  startCooldown,
  validateLogin,
  waitSeconds,
  withTimeout,
  type LoginTab,
} from "@/lib/login";
import { codeDigits, codeFailure, codeProblem } from "@/lib/otp";
import { CONFIG_HELP, getSupabase, supabaseMisconfigured } from "@/lib/supabase";

/** Photos in public/login (served under the app's base path). */
const photo = (name: string) => `${import.meta.env.BASE_URL}login/${name}`;

const inputClass =
  "h-12 w-full rounded-2xl border border-input bg-background pr-4 pl-11 text-[15px] text-foreground outline-none transition " +
  "placeholder:text-muted-foreground/70 focus:border-sage-deep focus:ring-4 focus:ring-sage-soft/40 aria-[invalid=true]:border-destructive";
const primaryButton = "h-12 w-full rounded-full text-[15px] font-semibold shadow-[inset_0_-3px_0_rgba(0,0,0,.25)]";

/**
 * Clinic sign-in at /clinic/login, two choices:
 *  - Log in: email and password (no email needed, so the hourly email limit never blocks it), with a fallback to a
 *    6-digit emailed code for accounts that have no password yet (it never creates an account);
 *  - Sign up: a 6-digit emailed code verifies the address and creates the account; clinic setup opens next.
 * The emails carry only the code (supabase/templates), so the whole sign-in happens on this page.
 */
export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { enabled, session, loading } = useAuth();
  const dest = safeRedirect((location.state as { from?: unknown } | null)?.from);
  const [tab, setTab] = useState<LoginTab>("login");
  /** Log in with an emailed code instead of a password (an account that never set one). */
  const [loginByCode, setLoginByCode] = useState(false);
  const mode = tab === "signup" || loginByCode ? "code" : "password";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sentTo, setSentTo] = useState("");
  /** Which tab sent the email, for the wording of the code step. */
  const [sentKind, setSentKind] = useState<LoginTab>("login");
  /** True when the code step was opened with "Already got a code?" (no email sent just now). */
  const [codeTyped, setCodeTyped] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  /** The email limit or too many attempts: offer password sign-in in one tap. */
  const [offerPwd, setOfferPwd] = useState(false);
  /** Log in by code for an email with no account: offer Sign up in one tap. */
  const [noAccount, setNoAccount] = useState(false);
  const codeBoxes = useRef<OtpInputHandle>(null);
  /** Guards against checking the same code twice (a paste and an Enter, or a double click). */
  const verifying = useRef(false);
  const [invalid, setInvalid] = useState<"email" | "password" | "code" | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  // Resend countdown: one tick a second while it runs.
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(cooldownLeft(sentTo || email)), 1000);
    return () => clearTimeout(t);
  }, [wait, sentTo, email]);

  if (enabled && loading) return <PawLoader label="Checking your session" fullScreen />;
  if (enabled && session) return <Navigate to={dest} replace />;

  const switchTab = (next: LoginTab, byCode = false) => {
    setTab(next);
    setLoginByCode(byCode);
    setError("");
    setOfferPwd(false);
    setNoAccount(false);
    setInvalid(null);
  };

  /** "Already got a code?": go straight to the code step for the typed address, without sending another email. */
  const enterCode = () => {
    const problem = validateLogin({ mode: "code", email, password: "" });
    setInvalid(problem?.field ?? null);
    if (problem) return setError(problem.message);
    setError("");
    setOfferPwd(false);
    setNoAccount(false);
    setSentKind(tab);
    setCodeTyped(true);
    setSentTo(normalizeEmail(email));
  };

  /** Shows an auth error; an email limit or "wait N seconds" also starts the countdown so the next click cannot fail again. */
  const showError = (err: unknown, address: string) => {
    setError(friendlyAuthError(err));
    setOfferPwd(offerPassword(err));
    setNoAccount(isNoAccount(err));
    const secs = waitSeconds(err);
    if (secs !== null && address) {
      startCooldown(address, secs);
      setWait(secs);
    }
  };

  /** Sends (or re-sends) the email with its 6-digit code. Sign up creates the account if needed; Log in never does. */
  const sendEmail = async (address: string, kind: LoginTab) => {
    const sb = getSupabase();
    if (!sb) return setError(CONFIG_HELP);
    const left = cooldownLeft(address);
    if (left > 0) {
      setWait(left);
      setError(`A code was sent a moment ago. You can ask for another in ${left} seconds; meanwhile, use the code from that email.`);
      return;
    }
    setBusy(true);
    setError("");
    setOfferPwd(false);
    setNoAccount(false);
    try {
      const { error: err } = await withTimeout(
        sb.auth.signInWithOtp({ email: address, options: { shouldCreateUser: kind === "signup" } }),
        AUTH_TIMEOUT_MS,
      );
      if (err) throw err;
      startCooldown(address);
      setWait(cooldownLeft(address));
      setSentKind(kind);
      setCodeTyped(false);
      setCode("");
      setSentTo(address);
    } catch (err) {
      showError(err, address);
    }
    setBusy(false);
  };

  /** Checks the code (typed, pasted or autofilled); the session listener then opens the app. */
  const verify = async (typed: string = code) => {
    if (verifying.current) return;
    const problem = codeProblem(typed);
    setInvalid(problem ? "code" : null);
    if (problem) {
      setError(problem);
      codeBoxes.current?.focus();
      return;
    }
    const sb = getSupabase();
    if (!sb) return setError(CONFIG_HELP);
    verifying.current = true;
    setBusy(true);
    setError("");
    setOfferPwd(false);
    try {
      const { error: err } = await withTimeout(sb.auth.verifyOtp({ email: sentTo, token: codeDigits(typed), type: "email" }), AUTH_TIMEOUT_MS);
      if (err) throw err;
      return; // signed in: keep the button busy while the session listener opens the app
    } catch (err) {
      showError(err, sentTo);
      if (codeFailure(err as { message?: unknown }) === "wrong_or_expired") {
        // Empty the boxes for the next try and put the cursor back in the first one.
        setCode("");
        setInvalid("code");
        setTimeout(() => codeBoxes.current?.focus(0), 0);
      } else {
        setTimeout(() => codeBoxes.current?.focus(), 0);
      }
    }
    verifying.current = false;
    setBusy(false);
  };

  const backToForm = () => {
    setSentTo("");
    setCode("");
    setError("");
    setOfferPwd(false);
    setNoAccount(false);
    setInvalid(null);
  };

  const tryDemo = async (demoEmail: string) => {
    const sb = getSupabase();
    if (!sb || busy) return;
    setBusy(true);
    setError("");
    try {
      const { error: err } = await withTimeout(sb.auth.signInWithPassword({ email: demoEmail, password: env.demoPassword }), AUTH_TIMEOUT_MS);
      if (err) throw err;
      return; // signed in: the session listener opens the app
    } catch (err) {
      setError(`Demo sign-in failed. ${friendlyAuthError(err)}`);
    }
    setBusy(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const problem = validateLogin({ mode, email, password });
    setInvalid(problem?.field ?? null);
    if (problem) {
      setError(problem.message);
      return;
    }
    const sb = getSupabase();
    if (!sb) {
      setError(CONFIG_HELP);
      return;
    }
    const address = normalizeEmail(email);
    if (mode === "code") return sendEmail(address, tab);
    setBusy(true);
    setError("");
    setOfferPwd(false);
    setNoAccount(false);
    try {
      const { error: err } = await withTimeout(sb.auth.signInWithPassword({ email: address, password }), AUTH_TIMEOUT_MS);
      if (err) throw err;
      return; // signed in: keep the button busy while the app opens
    } catch (err) {
      showError(err, address);
    }
    setBusy(false);
  };

  const errorId = error ? "login-error" : undefined;

  return (
    <main data-mode="brand" className="botanical-canvas min-h-full bg-background font-sans text-foreground">
      <div className="mx-auto grid min-h-full max-w-[1320px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-6 lg:p-5">
        <section className="flex min-h-full flex-col px-5 pt-5 pb-6 sm:px-10 lg:px-12">
          <header className="flex items-center justify-between gap-4">
            <Link to="/" aria-label="Pawfolio AI home" className="flex min-h-11 items-center">
              <BrandLockup tagline />
            </Link>
            <Link to="/" className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" aria-hidden />
              <span>
                Back<span className="hidden sm:inline"> to website</span>
              </span>
            </Link>
          </header>

          <div className="flex flex-1 flex-col justify-center py-10">
            <div className="login-rise mx-auto w-full max-w-[440px]">
              <div aria-hidden="true" className="mb-6 flex lg:hidden">
                <img src={photo("dog.jpg")} alt="" className="size-16 -rotate-6 rounded-full object-cover shadow-[0_0_0_4px_#faf7f0]" />
                <img src={photo("cat.jpg")} alt="" className="-ml-3 mt-3 size-14 rotate-6 rounded-full object-cover shadow-[0_0_0_4px_#faf7f0]" />
              </div>
              <p className="inline-flex items-center gap-1.5 rounded-full bg-pill-sage px-3 py-1 text-sm font-bold text-pill-sage-ink">Clinic portal</p>
              <h1 className="mt-3 font-display text-[clamp(34px,4.2vw,48px)] leading-[1.06] font-black tracking-[-.015em] text-balance text-[#1b3b2b]">
                {tab === "signup" ? "Create your clinic account." : "Welcome back to your clinic."}
              </h1>
              <p className="mt-3 text-[15.5px] leading-relaxed text-muted-foreground">
                {tab === "signup"
                  ? "New to Pawfolio? Verify your email to create your clinic account. Setup takes about 2 minutes."
                  : "Log in with your clinic email and password."}
              </p>

              <div className="mt-7 rounded-[26px] border border-[#1b3b2b]/[.07] bg-card p-6 shadow-[inset_0_1px_0_#fff,0_30px_60px_-40px_rgba(73,55,45,.45)] sm:p-7">
                {supabaseMisconfigured() ? (
                  <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                    {CONFIG_HELP}
                  </p>
                ) : env.dataMode === "mock" ? (
                  <div className="space-y-4">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      This copy of Pawfolio runs on sample patients, so no sign-in is needed.
                    </p>
                    <Button onClick={() => navigate(dest)} className={primaryButton}>
                      Continue to the clinic
                      <ArrowRight className="size-4" aria-hidden />
                    </Button>
                  </div>
                ) : sentTo ? (
                  <div className="space-y-4">
                    <div role="status" aria-live="polite" className="space-y-3 text-center">
                      <span className="mx-auto grid size-14 place-items-center rounded-full bg-sage-deep text-white">
                        <Mail className="size-6" aria-hidden />
                      </span>
                      <h2 className="font-display text-2xl font-black text-[#1b3b2b]">Check your email</h2>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {codeTyped ? "Enter the 6-digit code from the email we sent to" : "We sent a 6-digit verification code to"}{" "}
                        <b className="font-semibold break-all text-foreground">{sentTo}</b>.{" "}
                        {codeTyped ? "It works on any device." : "Copy and paste it below to continue."}
                      </p>
                    </div>
                    <form
                      onSubmit={(e: FormEvent) => {
                        e.preventDefault();
                        void verify();
                      }}
                      noValidate
                      className="space-y-3"
                    >
                      <div className="space-y-2">
                        <span id="code-label" className="block text-sm font-semibold">
                          6-digit code
                        </span>
                        <OtpInput
                          ref={codeBoxes}
                          value={code}
                          onChange={(next) => {
                            setCode(next);
                            if (invalid === "code") setInvalid(null);
                          }}
                          onComplete={(full) => void verify(full)}
                          labelledBy="code-label"
                          describedBy={errorId}
                          invalid={invalid === "code"}
                          disabled={busy}
                          autoFocus
                        />
                      </div>
                      <p aria-live="polite" className="sr-only">
                        {busy ? "Verifying code…" : ""}
                      </p>
                      {error && (
                        <div id="login-error" role="alert" className="space-y-2 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                          <p>{error}</p>
                          {offerPwd && (
                            <button
                              type="button"
                              onClick={() => {
                                backToForm();
                                switchTab("login");
                              }}
                              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-card px-4 font-semibold text-foreground shadow-sm hover:bg-secondary"
                            >
                              <KeyRound className="size-4" aria-hidden /> Log in with a password instead
                            </button>
                          )}
                        </div>
                      )}
                      <Button type="submit" loading={busy} className={primaryButton}>
                        {busy ? "Verifying code…" : sentKind === "signup" ? "Verify and create my account" : "Verify code and log in"}
                        {!busy && <ArrowRight className="size-4" aria-hidden />}
                      </Button>
                    </form>
                    <div className="flex flex-wrap items-center justify-center gap-x-2 text-sm">
                      <button
                        type="button"
                        disabled={busy || wait > 0}
                        onClick={() => void sendEmail(sentTo, sentKind)}
                        className="inline-flex min-h-11 cursor-pointer items-center rounded-full px-3 font-semibold text-sage-deep hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
                      >
                        {wait > 0 ? `Resend code in ${wait} s` : "Resend code"}
                      </button>
                      <button
                        type="button"
                        onClick={() => backToForm()}
                        className="inline-flex min-h-11 cursor-pointer items-center rounded-full px-3 font-semibold text-sage-deep hover:underline"
                      >
                        Use a different email
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={submit} noValidate className="space-y-4">
                    <div role="group" aria-label="Log in or sign up" className="grid grid-cols-2 gap-1 rounded-full bg-secondary p-1">
                      {(
                        [
                          ["login", "Log in"],
                          ["signup", "Sign up"],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={tab === key}
                          onClick={() => switchTab(key)}
                          className={cn(
                            "inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full px-2 text-sm font-semibold whitespace-nowrap transition",
                            tab === key ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground hover:bg-background/70",
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <label className="block space-y-1.5">
                      <span className="text-sm font-semibold">{tab === "signup" ? "Your clinic email" : "Email"}</span>
                      <span className="relative block">
                        <Mail className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden />
                        <input
                          name="email"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          placeholder="you@yourclinic.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          aria-invalid={invalid === "email" || undefined}
                          aria-describedby={errorId}
                          className={inputClass}
                        />
                      </span>
                    </label>
                    {mode === "password" && (
                      <label className="block space-y-1.5">
                        <span className="text-sm font-semibold">Password</span>
                        <span className="relative block">
                          <KeyRound className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden />
                          <input
                            name="password"
                            type="password"
                            autoComplete="current-password"
                            placeholder="Your password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            aria-invalid={invalid === "password" || undefined}
                            aria-describedby={errorId}
                            className={inputClass}
                          />
                        </span>
                      </label>
                    )}

                    {error && (
                      <div id="login-error" role="alert" className="space-y-2 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                        <p>{error}</p>
                        {offerPwd && tab === "login" && (
                          <button
                            type="button"
                            onClick={() => switchTab("login")}
                            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-card px-4 font-semibold text-foreground shadow-sm hover:bg-secondary"
                          >
                            <KeyRound className="size-4" aria-hidden /> Log in with a password instead
                          </button>
                        )}
                        {noAccount && tab === "login" && (
                          <button
                            type="button"
                            onClick={() => switchTab("signup")}
                            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-card px-4 font-semibold text-foreground shadow-sm hover:bg-secondary"
                          >
                            <UserPlus className="size-4" aria-hidden /> Sign up with this email
                          </button>
                        )}
                      </div>
                    )}

                    <Button type="submit" loading={busy} disabled={mode === "code" && wait > 0} className={primaryButton}>
                      {busy
                        ? mode === "password" ? "Logging in…" : "Sending code…"
                        : mode === "password"
                          ? "Log in"
                          : tab === "signup"
                            ? wait > 0 ? `Send verification code (${wait} s)` : "Send verification code"
                            : wait > 0 ? `Email me a 6-digit code (${wait} s)` : "Email me a 6-digit code"}
                      {!busy && <ArrowRight className="size-4" aria-hidden />}
                    </Button>

                    <div className="flex flex-col items-center gap-0.5 text-sm">
                      {tab === "login" && (
                        <button
                          type="button"
                          onClick={() => switchTab("login", !loginByCode)}
                          className="inline-flex min-h-10 cursor-pointer items-center rounded-full px-3 font-semibold text-sage-deep hover:underline"
                        >
                          {loginByCode ? "Use my password instead" : "Don't have a password yet? Log in with a 6-digit email code"}
                        </button>
                      )}
                      {mode === "code" && (
                        <button
                          type="button"
                          onClick={enterCode}
                          className="inline-flex min-h-10 cursor-pointer items-center rounded-full px-3 font-semibold text-sage-deep hover:underline"
                        >
                          Already got a code? Enter it here
                        </button>
                      )}
                    </div>

                    <p className="flex items-start gap-2 text-[13px] leading-snug text-muted-foreground">
                      <Clock className="mt-px size-4 flex-none text-sage-deep" aria-hidden />
                      {tab === "signup"
                        ? "We email you a 6-digit verification code. Once it's verified, clinic setup opens; it takes about 2 minutes."
                        : mode === "code"
                          ? "We email you a 6-digit code. Tip: set a password in Settings › Account to log in without waiting for email."
                          : "New clinic? Choose Sign up to create your account."}
                    </p>
                  </form>
                )}

                {demoLoginEnabled && !sentTo && (
                  <div className="mt-5 space-y-2 border-t border-dashed pt-5">
                    <p className="text-sm text-muted-foreground">Just looking? Try Pawfolio with sample patients:</p>
                    {DEMO_VETS.map((d) => (
                      <Button
                        key={d.email}
                        type="button"
                        variant="soft"
                        disabled={busy}
                        onClick={() => void tryDemo(d.email)}
                        className="h-11 w-full rounded-full font-semibold"
                      >
                        Demo vet · {d.clinic}
                      </Button>
                    ))}
                  </div>
                )}
              </div>

              <ul className="mt-6 flex flex-wrap gap-2">
                {[
                  { Icon: ShieldCheck, text: "AI drafts, the vet decides" },
                  { Icon: Mic, text: "English & اردو" },
                  { Icon: Users, text: "Every doctor, one history" },
                ].map(({ Icon, text }) => (
                  <li key={text} className="inline-flex items-center gap-1.5 rounded-full border border-[#1b3b2b]/10 bg-card px-3 py-1.5 text-[13px] font-semibold">
                    <Icon className="size-4 text-sage-deep" aria-hidden />
                    {text}
                  </li>
                ))}
              </ul>

              <p className="mt-6 text-sm text-muted-foreground">
                Pet owner?{" "}
                <Link to="/owner/login" className="font-semibold text-sage-deep hover:underline">
                  Open the Pet Owner App
                </Link>
              </p>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Decision support software, not a medical device. It does not diagnose, prescribe, or recommend doses.
          </p>
        </section>

        <aside aria-hidden="true" className="relative hidden overflow-hidden rounded-[36px] bg-[#1b3b2b] lg:block">
          <img src={photo("vet.jpg")} alt="" className="absolute inset-0 size-full object-cover object-[55%_35%]" />
          <span className="absolute inset-0 bg-gradient-to-t from-[#1b3b2b]/70 via-transparent to-[#1b3b2b]/25" />
          <PawPrint className="absolute top-8 right-10 size-8 rotate-12 text-[#faf7f0]/90" />

          <div className="login-bob absolute top-[9%] left-8 flex items-center gap-2.5 rounded-full bg-[#1b3b2b] py-2 pr-4 pl-2 text-[#f4f7f2] shadow-[0_18px_30px_-16px_rgba(13,31,22,.6)]">
            <span className="grid size-8 place-items-center rounded-full bg-[#1ca396] text-white">
              <Mic className="size-4" />
            </span>
            <span className="login-bars flex h-5 items-center gap-[3px] text-[#9fe0c0]">
              {[9, 18, 12, 20, 10, 16].map((h, i) => (
                <i key={i} style={{ height: h, animationDelay: `${-i * 0.2}s` }} />
              ))}
            </span>
            <span className="text-[13px] font-semibold">Recording · اردو</span>
          </div>

          <div className="login-bob login-bob-slow absolute top-[38%] right-8 rounded-[18px] bg-[#fffdf8] px-4 py-3 shadow-[0_18px_30px_-16px_rgba(13,31,22,.45)]">
            <p className="text-[11px] font-bold tracking-[.06em] text-[#56665b] uppercase">Visit notes · SOAP</p>
            <p className="mt-2 flex items-center gap-2 text-[13px] font-semibold">
              <span className="rounded-full bg-pill-amber px-2.5 py-1.5 text-pill-amber-ink">AI draft</span>
              <ArrowRight className="size-4 text-[#2c6e49]" />
              <span className="inline-flex items-center gap-1 rounded-full bg-[#2c6e49] px-2.5 py-1.5 text-white">
                <Check className="size-3.5 stroke-[3]" />
                Vet confirmed
              </span>
            </p>
          </div>

          <div className="absolute inset-x-8 bottom-8 rounded-[24px] bg-[#fffdf8] p-6 shadow-[0_30px_50px_-30px_rgba(13,31,22,.55)]">
            <p className="text-sm font-bold tracking-wide text-[#2c6e49] uppercase">Our safety promise</p>
            <p className="mt-1 font-display text-[30px] leading-[1.1] font-black tracking-[-.01em] text-[#1b3b2b]">
              AI drafts. The veterinarian decides.
            </p>
            <p className="mt-3 flex items-center gap-2.5 text-sm text-[#56665b]">
              <BrandMascot className="size-10 flex-none" />
              Every note stays a draft until the doctor on duty confirms it.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
