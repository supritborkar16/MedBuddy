// Run every agent-device flow in e2e/flows, each from an empty personal.db.
// Needs: Metro running, Android emulator booted. No server or database.
// Usage: npm run e2e [-- 02-not-listed]      Env: METRO_PORT (default 8081)
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const port = process.env.METRO_PORT ?? '8081';
// /--/dev-reset wipes personal.db (dev builds only) and goes Home; the query hides Expo Go's floating button.
const appUrl = `exp://127.0.0.1:${port}/--/dev-reset?__expo_disable_fab=1&__expo_disable_onboarding=1`;
const only = process.argv[2];
const flows = readdirSync(join(here, 'flows')).filter((f) => f.endsWith('.ad') && (!only || f.includes(only))).sort();
const win = process.platform === 'win32';
// npm CLIs are .cmd shims on Windows and need a shell; quote args so paths with spaces survive it.
const tool = (cmd, args) => execFileSync(cmd, win ? args.map((a) => (/\s/.test(a) ? `"${a}"` : a)) : args,
  { stdio: 'inherit', shell: win, env: { ...process.env, AD_VAR_APP_URL: appUrl } }); // URL via env: cmd would eat its '&'

tool('adb', ['reverse', `tcp:${port}`, `tcp:${port}`]); // the emulator reaches Metro at 127.0.0.1 (appUrl)
let failed = 0;
for (const f of flows) {
  console.log(`\n=== ${f}`);
  try {
    tool('agent-device', ['test', join(here, 'flows', f), '--platform', 'android', '--session', 'medbuddy-e2e',
      '--artifacts-dir', join(here, 'artifacts')]);
  } catch {
    failed++;
  }
}
console.log(`\n${flows.length - failed}/${flows.length} flows passed`);
process.exit(failed ? 1 : 0);
