// Run every agent-device flow in e2e/flows against a fresh database.
// Needs: Postgres (docker compose up -d), the API on :8000 started with DATABASE_URL=...medbuddy_test,
// Metro running, Android emulator booted.
// Usage: npm run e2e [-- 02-not-listed]      Env: METRO_PORT (default 8081)
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const backend = join(here, '..', '..', 'backend');
const python = process.env.PYTHON ?? join(backend, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const port = process.env.METRO_PORT ?? '8081';
const appUrl = `exp://127.0.0.1:${port}?__expo_disable_fab=1&__expo_disable_onboarding=1`; // hide Expo Go's floating button
const only = process.argv[2];
// Each flow starts with `seed --reset`, which wipes medicines: never point it at the dev database.
const testDb = process.env.DATABASE_URL ?? 'postgresql+psycopg://medbuddy:medbuddy@localhost:5433/medbuddy_test';
if (!/\/[^/]*test[^/]*$/.test(testDb)) throw new Error(`e2e refuses to reset a non-test database: ${testDb}`);
const flows = readdirSync(join(here, 'flows')).filter((f) => f.endsWith('.ad') && (!only || f.includes(only))).sort();
const win = process.platform === 'win32';
// npm CLIs are .cmd shims on Windows and need a shell; quote args so paths with spaces survive it.
const tool = (cmd, args) => execFileSync(cmd, win ? args.map((a) => (/\s/.test(a) ? `"${a}"` : a)) : args,
  { stdio: 'inherit', shell: win, env: { ...process.env, AD_VAR_APP_URL: appUrl } }); // URL via env: cmd would eat its '&'

tool('adb', ['reverse', 'tcp:8000', 'tcp:8000']); // the app reaches the API at 127.0.0.1:8000 on the emulator
tool('adb', ['reverse', `tcp:${port}`, `tcp:${port}`]); // and Metro at 127.0.0.1 (appUrl)
let failed = 0;
for (const f of flows) {
  console.log(`\n=== ${f}`);
  execFileSync(python, ['-m', 'app.seed', '--reset'], { cwd: backend, stdio: 'inherit', env: { ...process.env, DATABASE_URL: testDb } });
  try {
    tool('agent-device', ['test', join(here, 'flows', f), '--platform', 'android', '--session', 'medbuddy-e2e',
      '--artifacts-dir', join(here, 'artifacts')]);
  } catch {
    failed++;
  }
}
console.log(`\n${flows.length - failed}/${flows.length} flows passed`);
process.exit(failed ? 1 : 0);
