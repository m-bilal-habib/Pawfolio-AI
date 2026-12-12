import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Clock, KeyRound, Mail, Mic, PawPrint, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "@/app/auth";
import { Button } from "@/components/kit";
import { PawLoader } from "@/components/PawLoader";
import { cn } from "@/lib/utils";
import { env } from "@/lib/env";
import { DEMO_VETS, demoLoginEnabled } from "@/lib/demo";
import { AUTH_TIMEOUT_MS, friendlyAuthError, normalizeEmail, safeRedirect, validateLogin, withTimeout, type LoginMode } from "@/lib/login";
import { CONFIG_HELP, getSupabase, supabaseMisconfigured } from "@/lib/supabase";

/** Photos in public/login (served under the app's base path). */
const photo = (name: string) => `${import.meta.env.BASE_URL}login/${name}`;

const inputClass =
  "h-12 w-full rounded-2xl border border-input bg-background pr-4 pl-11 text-[15px] text-foreground outline-none transition " +
  "placeholder:text-muted-foreground/70 focus:border-sage-deep focus:ring-4 focus:ring-sage-soft/40 aria-[invalid=true]:border-destructive";
const primaryButton = "h-12 w-full rounded-full font-brand text-[15px] font-extrabold shadow-[inset_0_-3px_0_rgba(0,0,0,.25)]";

/** Clinic sign-in at /clinic/login: an email link (also how a new clinic starts) or a password. */
export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { enabled, session, loading } = useAuth();
  const dest = safeRedirect((location.state as { from?: unknown } | null)?.from);
  const [mode, setMode] = useState<LoginMode>("link");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState<"email" | "password" | null>(null);
  const [busy, setBusy] = useState(false);

  if (enabled && loading) return <PawLoader label="Checking your session" fullScreen />;
  if (enabled && session) return <Navigate to={dest} replace />;

  const switchMode = (next: LoginMode) => {
    setMode(next);
    setError("");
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
    setBusy(true);
    setError("");
    try {
      if (mode === "password") {
        const { error: err } = await withTimeout(sb.auth.signInWithPassword({ email: address, password }), AUTH_TIMEOUT_MS);
        if (err) throw err;
        return; // signed in: keep the button busy while the app opens
      }
      const { error: err } = await withTimeout(
        sb.auth.signInWithOtp({ email: address, options: { emailRedirectTo: `${window.location.origin}${dest}` } }),
        AUTH_TIMEOUT_MS,
      );
      if (err) throw err;
      setSentTo(address);
    } catch (err) {
      setError(friendlyAuthError(err));
    }
    setBusy(false);
  };

  const errorId = error ? "login-error" : undefined;

  return (
    <main data-mode="brand" className="min-h-full bg-background font-body text-foreground">
      <div className="mx-auto grid min-h-full max-w-[1320px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-6 lg:p-5">
        <section className="flex min-h-full flex-col px-5 pt-5 pb-6 sm:px-10 lg:px-12">
          <header className="flex items-center justify-between gap-4">
            <Link to="/" aria-label="Pawfolio AI home" className="flex min-h-11 items-center gap-2.5">
              <span className="grid size-[38px] place-items-center rounded-xl bg-sage-deep text-[#FDF3D7] shadow-[inset_0_-3px_0_rgba(0,0,0,.18)]">
                <PawPrint className="size-5" aria-hidden />
              </span>
              <span className="font-brand text-[21px] font-extrabold tracking-tight">
                Pawfolio<span className="text-[#A65A3C]"> AI</span>
              </span>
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
                <img src={photo("dog.jpg")} alt="" className="size-16 -rotate-6 rounded-full object-cover shadow-[0_0_0_4px_#FFF9F2]" />
                <img src={photo("cat.jpg")} alt="" className="-ml-3 mt-3 size-14 rotate-6 rounded-full object-cover shadow-[0_0_0_4px_#FFF9F2]" />
              </div>
              <p className="font-kicker text-lg text-sage-deep italic">clinic portal</p>
              <h1 className="mt-2 font-brand text-[clamp(32px,4vw,44px)] leading-[1.06] font-extrabold tracking-[-.02em] text-balance">
                Welcome back to your clinic.
              </h1>
              <p className="mt-3 text-[15.5px] leading-relaxed text-muted-foreground">
                Sign in with your clinic email. New clinic? Use the same email to start: setup takes about 2 minutes.
              </p>

              <div className="mt-7 rounded-[26px] border border-[#49372D]/[.07] bg-card p-6 shadow-[inset_0_1px_0_#fff,0_30px_60px_-40px_rgba(73,55,45,.45)] sm:p-7">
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
                  <div role="status" aria-live="polite" className="space-y-4 text-center">
                    <span className="mx-auto grid size-14 place-items-center rounded-full bg-sage-deep text-white">
                      <Mail className="size-6" aria-hidden />
                    </span>
                    <h2 className="font-brand text-xl font-extrabold">Check your email</h2>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      We sent a sign-in link to <b className="font-semibold break-all text-foreground">{sentTo}</b>. Open it on this device to continue.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSentTo("")}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-sm font-semibold text-sage-deep hover:underline"
                    >
                      Use a different email
                    </button>
                  </div>
                ) : (
                  <form onSubmit={submit} noValidate className="space-y-4">
                    <div role="group" aria-label="Sign-in method" className="grid grid-cols-2 gap-1 rounded-full bg-secondary p-1">
                      {(
                        [
                          ["link", "Email link", Mail],
                          ["password", "Password", KeyRound],
                        ] as const
                      ).map(([key, label, Icon]) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={mode === key}
                          onClick={() => switchMode(key)}
                          className={cn(
                            "inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full font-brand text-sm font-extrabold transition",
                            mode === key ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground hover:bg-background/70",
                          )}
                        >
                          <Icon className="size-4" aria-hidden />
                          {label}
                        </button>
                      ))}
                    </div>

                    <label className="block space-y-1.5">
                      <span className="text-sm font-semibold">Email</span>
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
                      <p id="login-error" role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                        {error}
                      </p>
                    )}

                    <Button type="submit" loading={busy} className={primaryButton}>
                      {busy ? (mode === "password" ? "Signing in…" : "Sending link…") : mode === "password" ? "Sign in" : "Email me a sign-in link"}
                      {!busy && <ArrowRight className="size-4" aria-hidden />}
                    </Button>
                    <p className="flex items-start gap-2 text-[13px] leading-snug text-muted-foreground">
                      <Clock className="mt-px size-4 flex-none text-sage-deep" aria-hidden />
                      {mode === "link"
                        ? "We email you a one-time link. A new email opens clinic setup, which takes about 2 minutes."
                        : "Use the password set for your account, or switch to an email link."}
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
                        className="h-11 w-full rounded-full font-brand font-extrabold"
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
                  <li key={text} className="inline-flex items-center gap-1.5 rounded-full border border-[#49372D]/10 bg-card px-3 py-1.5 text-[13px] font-semibold">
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

        <aside aria-hidden="true" className="relative hidden overflow-hidden rounded-[36px] bg-[#FDF3D7] lg:block">
          <img src={photo("vet.jpg")} alt="" className="absolute inset-0 size-full object-cover object-[55%_35%]" />
          <PawPrint className="absolute top-8 right-10 size-8 rotate-12 text-[#FFF9F2]/90" />

          <div className="login-bob absolute top-[9%] left-8 flex items-center gap-2.5 rounded-full bg-[#49372D] py-2 pr-4 pl-2 text-[#FFF9F2] shadow-[0_18px_30px_-16px_rgba(42,33,28,.6)]">
            <span className="grid size-8 place-items-center rounded-full bg-[#D99578] text-[#2A211C]">
              <Mic className="size-4" />
            </span>
            <span className="login-bars flex h-5 items-center gap-[3px] text-[#F8DFA0]">
              {[9, 18, 12, 20, 10, 16].map((h, i) => (
                <i key={i} style={{ height: h, animationDelay: `${-i * 0.2}s` }} />
              ))}
            </span>
            <span className="font-brand text-[13px] font-extrabold">Recording · اردو</span>
          </div>

          <div className="login-bob login-bob-slow absolute top-[38%] right-8 rounded-[18px] bg-[#FFF9F2] px-4 py-3 shadow-[0_18px_30px_-16px_rgba(73,55,45,.45)]">
            <p className="text-[11px] font-bold tracking-[.06em] text-[#6B5A4E] uppercase">SOAP · Bella, 3 yrs</p>
            <p className="mt-2 flex items-center gap-2 font-brand text-[13px] font-extrabold">
              <span className="rounded-full bg-[#F3E8DA] px-2.5 py-1.5">AI draft</span>
              <ArrowRight className="size-4 text-[#A65A3C]" />
              <span className="inline-flex items-center gap-1 rounded-full bg-[#536B55] px-2.5 py-1.5 text-white">
                <Check className="size-3.5 stroke-[3]" />
                Vet confirmed
              </span>
            </p>
          </div>

          <div className="absolute inset-x-8 bottom-8 rounded-[24px] bg-[#FFF9F2] p-6 shadow-[0_30px_50px_-30px_rgba(42,33,28,.55)]">
            <p className="font-kicker text-[17px] text-[#536B55] italic">our safety promise</p>
            <p className="mt-1 font-brand text-[28px] leading-[1.1] font-extrabold tracking-[-.01em] text-[#49372D]">
              AI drafts. The veterinarian decides.
            </p>
            <p className="mt-3 flex items-center gap-2.5 text-sm text-[#6B5A4E]">
              <span className="grid size-8 flex-none place-items-center rounded-full bg-[#536B55] font-brand text-[11px] font-extrabold text-white">DS</span>
              Every note stays a draft until the doctor on duty confirms it.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
