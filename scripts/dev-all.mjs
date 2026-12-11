// One command for the whole project on this machine:   npm run dev:all
//
//   web    Next.js (landing page, clinic portal, API routes) + the owner app on the web at /owner
//   expo   the owner app for Expo Go (scan the QR code with your phone)
//   ml     the local VoxSOAP speech/SOAP service (Python), if its environment is found
//   db     hosted Supabase: nothing to start, it just needs the keys in .env.local
//
// Nothing is installed for you. If a folder is missing, this prints the exact command to run.
// Options:  --rebuild   rebuild the owner and clinic web apps (do this after editing ./mobile or ./clinic-app)
//           --no-ml     skip the Python service      --no-expo   skip the Expo Go server
import { existsSync, readFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { networkInterfaces } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const mobile = join(root, "mobile");
const args = new Set(process.argv.slice(2));
const isWin = process.platform === "win32";

// ---------------------------------------------------------------- env (.env.local is read, never printed)
const fileEnv = {};
const envFile = join(root, ".env.local");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) fileEnv[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const env = { ...fileEnv, ...process.env };
// The clinic app's VITE_* names are accepted too, so one set of keys in .env.local is enough.
for (const [to, from] of [["NEXT_PUBLIC_SUPABASE_URL", "VITE_SUPABASE_URL"], ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "VITE_SUPABASE_ANON_KEY"], ["NEXT_PUBLIC_DEFAULT_CLINIC_ID", "VITE_DEFAULT_CLINIC_ID"]]) {
  if (!env[to] && env[from]) env[to] = env[from];
}
// Expo Go reads EXPO_PUBLIC_* at bundle time: hand it the same keys so the phone signs in to the same Supabase.
for (const key of ["SUPABASE_URL", "SUPABASE_ANON_KEY", "DEFAULT_CLINIC_ID", "TZ_OFFSET"]) {
  if (!env[`EXPO_PUBLIC_${key}`] && env[`NEXT_PUBLIC_${key}`]) env[`EXPO_PUBLIC_${key}`] = env[`NEXT_PUBLIC_${key}`];
}
// Demo sign-in (NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true + DEMO_PASSWORD from scripts/seed-demo.mjs): off unless turned on.
if (!env.EXPO_PUBLIC_ENABLE_DEMO_LOGIN && env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN) env.EXPO_PUBLIC_ENABLE_DEMO_LOGIN = env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN;
if (env.EXPO_PUBLIC_ENABLE_DEMO_LOGIN === "true" && !env.EXPO_PUBLIC_DEMO_PASSWORD && env.DEMO_PASSWORD) env.EXPO_PUBLIC_DEMO_PASSWORD = env.DEMO_PASSWORD;
const supabaseOn = Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

// ---------------------------------------------------------------- output helpers
const COLORS = { web: 36, expo: 35, ml: 33, dev: 90 };
const tag = (name) => `\x1b[${COLORS[name] ?? 37}m[${name}]\x1b[0m`;
const say = (name, text) => console.log(`${tag(name)} ${text}`);
const fail = (text) => {
  console.error(`\n\x1b[31m${text}\x1b[0m\n`);
  process.exit(1);
};

// ---------------------------------------------------------------- preflight
if (!existsSync(join(root, "node_modules"))) fail("Dependencies are missing. Run:  npm install");
if (!existsSync(join(mobile, "node_modules"))) fail("The owner app's dependencies are missing. Run:  npm --prefix mobile install");

if (!existsSync(join(root, "clinic-app", "node_modules"))) fail("The clinic app's dependencies are missing. Run:  npm --prefix clinic-app install");

const portFree = (port) =>
  new Promise((ok) => {
    const s = createServer().once("error", () => ok(false)).once("listening", () => s.close(() => ok(true)));
    s.listen(port);
  });
async function freePort(start) {
  for (let p = start; p < start + 40; p++) if (await portFree(p)) return p;
  fail(`No free port found from ${start}.`);
}
// The address a phone on the same Wi-Fi can reach. Virtual adapters (WSL, Hyper-V, Docker, VPN) are ranked last.
function lanIp() {
  if (env.PAWFOLIO_LAN_IP) return env.PAWFOLIO_LAN_IP;
  const virtual = /vethernet|wsl|virtual|vmware|vbox|docker|hyper-v|loopback|tailscale|vpn|tap|tun/i;
  const rank = (name) => (/wi-?fi|wlan|wireless/i.test(name) ? 0 : /ethernet|^en\d|eth\d/i.test(name) && !virtual.test(name) ? 1 : virtual.test(name) ? 3 : 2);
  const all = Object.entries(networkInterfaces()).flatMap(([name, list]) =>
    (list ?? []).filter((i) => i.family === "IPv4" && !i.internal).map((i) => ({ name, address: i.address, r: rank(name) }))
  );
  return all.sort((a, b) => a.r - b.r)[0]?.address ?? "localhost";
}
const phoneIp = lanIp();

/** A text QR code for the Expo Go link, using the QR library the owner app already ships with. */
async function qrText(url) {
  try {
    const { createRequire } = await import("node:module");
    const qrcode = createRequire(join(mobile, "package.json"))("qrcode-generator");
    const qr = qrcode(0, "L");
    qr.addData(url);
    qr.make();
    return qr.createASCII(2, 2);
  } catch {
    return "";
  }
}

// ---------------------------------------------------------------- owner web build (served at /owner by Next)
const ownerBuilt = existsSync(join(root, "public", "owner", "index.html"));
if (!ownerBuilt || args.has("--rebuild")) {
  say("dev", ownerBuilt ? "Rebuilding the owner web app…" : "Building the owner web app once (about a minute)…");
  const r = spawnSync("node", [join("scripts", "build-owner-app.mjs")], { cwd: root, stdio: "inherit", shell: isWin, env });
  if (r.status !== 0) fail("The owner app build failed (see above).");
}

// ---------------------------------------------------------------- clinic web build (served at /clinic by Next)
const clinicBuilt = existsSync(join(root, "public", "clinic-app", "index.html"));
if (!clinicBuilt || args.has("--rebuild")) {
  say("dev", clinicBuilt ? "Rebuilding the clinic app…" : "Building the clinic app once…");
  const r = spawnSync("node", [join("scripts", "build-clinic-app.mjs")], { cwd: root, stdio: "inherit", shell: isWin, env });
  if (r.status !== 0) fail("The clinic app build failed (see above).");
}

// ---------------------------------------------------------------- service runner
const children = [];
function run(name, cmd, cmdArgs, opts = {}) {
  const child = spawn(cmd, cmdArgs, { cwd: opts.cwd ?? root, env: { ...env, ...opts.env }, shell: isWin && opts.shell !== false, windowsHide: true });
  children.push(child);
  const pipe = (stream) => {
    let buf = "";
    stream.on("data", (d) => {
      buf += d.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? "";
      lines.forEach((l) => l.trim() && say(name, l));
    });
  };
  pipe(child.stdout);
  pipe(child.stderr);
  child.on("exit", (code) => {
    if (!stopping) say(name, `stopped (exit ${code})`);
  });
  return child;
}

let stopping = false;
function stopAll() {
  if (stopping) return;
  stopping = true;
  console.log("\nStopping everything…");
  for (const c of children) {
    if (!c.pid) continue;
    if (isWin) spawnSync("taskkill", ["/PID", String(c.pid), "/T", "/F"], { stdio: "ignore" });
    else c.kill("SIGTERM");
  }
  setTimeout(() => process.exit(0), 500);
}
process.on("SIGINT", stopAll);
process.on("SIGTERM", stopAll);

// ---------------------------------------------------------------- start services
const webPort = await freePort(3000);
run("web", "npx", ["next", "dev", "-p", String(webPort)]);

let expoPort = null;
if (!args.has("--no-expo")) {
  expoPort = await freePort(8081);
  run("expo", "npx", ["expo", "start", "--port", String(expoPort), "--lan"], {
    cwd: mobile,
    env: { EXPO_NO_TELEMETRY: "1", BROWSER: "none", REACT_NATIVE_PACKAGER_HOSTNAME: phoneIp },
  });
}

// VoxSOAP: the app code lives in ./ml-serving (or the scribe worktree next to this folder); models stay in ./ml-serving/models.
let mlPort = null;
if (!args.has("--no-ml")) {
  const python = join(root, ".venv-ml64", isWin ? "Scripts/python.exe" : "bin/python");
  const appDir = [join(root, "ml-serving"), join(root, "..", "Pawfolio-scribe", "ml-serving")].find((d) => existsSync(join(d, "app.py")));
  if (!existsSync(python)) say("ml", "skipped: .venv-ml64 not found (VoxSOAP speech-to-text will be unavailable)");
  else if (!appDir) say("ml", "skipped: ml-serving/app.py not found (VoxSOAP speech-to-text will be unavailable)");
  else {
    mlPort = Number((env.VOXSOAP_BASE_URL ?? "").match(/:(\d+)/)?.[1] ?? 8321);
    if (!(await portFree(mlPort))) say("ml", `port ${mlPort} is already in use, assuming the service is already running`);
    else {
      const gguf = join(root, "ml-serving", "models", "qwen2.5-1.5b-instruct-q4_k_m.gguf");
      run("ml", python, ["-m", "uvicorn", "app:app", "--app-dir", appDir, "--host", "127.0.0.1", "--port", String(mlPort)], {
        shell: false,
        env: {
          HF_HUB_DISABLE_SYMLINKS_WARNING: "1",
          VOXSOAP_DEVICE: "cpu",
          VOXSOAP_SOAP_BACKEND: env.VOXSOAP_SOAP_BACKEND || "auto",
          VOXSOAP_DRAFT_MAX_NEW_TOKENS: env.VOXSOAP_DRAFT_MAX_NEW_TOKENS || "512",
          VOXSOAP_ALLOWED_ORIGINS: `http://localhost:${webPort},http://127.0.0.1:${webPort}`,
          ...(existsSync(gguf) && !env.VOXSOAP_SOAP_GGUF_PATH ? { VOXSOAP_SOAP_GGUF_PATH: gguf } : {}),
        },
      });
    }
  }
}

// ---------------------------------------------------------------- summary
const expoUrl = expoPort ? `exp://${phoneIp}:${expoPort}` : "";
const qr = expoUrl ? await qrText(expoUrl) : "";
setTimeout(() => {
  const ip = phoneIp;
  const line = "─".repeat(64);
  console.log(`\n${line}
  Pawfolio is starting. Open these once the services above say "Ready".

  Website + clinic    http://localhost:${webPort}
  Clinic sign-in      http://localhost:${webPort}/clinic/login
  Owner app (web)     http://localhost:${webPort}/owner
  Owner on phone web  http://${ip}:${webPort}/owner      (same Wi-Fi)
${expoPort ? `  Owner in Expo Go    open Expo Go and scan this QR code, or type ${expoUrl}\n\n${qr}\n` : ""}${mlPort ? `  Speech service      http://127.0.0.1:${mlPort}/health\n` : ""}  Backend             ${supabaseOn ? "hosted Supabase (keys found in .env.local)" : "NOT connected: no NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY in .env.local, so the apps run on sample data"}

  Expo Go shows the owner app with sample data (the phone app has no sign-in yet).
  Press Ctrl+C to stop everything.
${line}\n`);
}, 6000);
