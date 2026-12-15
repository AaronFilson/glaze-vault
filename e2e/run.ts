// End-to-end tests: `npm run e2e` builds and opens the app in development with a throwaway vault,
// works through the scenarios in order as a person would, and stops at the first that fails,
// showing the screen as it was. `npm run e2e -- --keep` keeps the folder with the vault, the files
// the scenarios made and the app's log. `npm run e2e -- --suite lan` runs the LAN suite instead
// (e2e/lan.ts): two apps, one serving the vault to the other. `--suite all` runs both desktop
// suites in parallel against one shared build and Vite server. `--suite android` and `--suite ios`
// run the phone suite (e2e/phone.ts) on a running emulator or booted simulator, with the
// development build E2E_PHONE_APP names (an .apk or .app).
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, openSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { App } from './app.ts';
import { lanScenarios } from './lan.ts';
import { Host, Phone, phoneScenarios } from './phone.ts';
import { scenarios, type Vault } from './scenarios.ts';

const keep = process.argv.includes('--keep');
const suite = process.argv.indexOf('--suite');
const named = suite >= 0 ? process.argv[suite + 1] : '';
const lan = named === 'lan';
const all = named === 'all';
const phoneKind = named === 'android' || named === 'ios' ? named : null;
const ROOT = join(import.meta.dirname, '..');
// The first build compiles SQLCipher and OpenSSL, which takes a while on a cold CI cache.
const startMinutes = Number(process.env.E2E_START_MINUTES) || 30;
const appBinary = join(ROOT, 'target', 'debug', `glaze-vault${process.platform === 'win32' ? '.exe' : ''}`);

// A locked Mac hides every window, and WebKit stops answering a hidden page after a while, so
// the tests would stop part way (ADR 11).
if (!phoneKind && process.platform === 'darwin' && /"CGSSessionScreenIsLocked"=Yes/.test(spawnSync('ioreg', ['-n', 'Root', '-d1']).stdout?.toString() ?? '')) {
  console.log('The screen is locked. Unlock this Mac, then run the tests again: a locked screen hides the app.');
  process.exit(1);
}

/** In GitHub Actions, the failure goes on the run as an annotation too, which can be read without
 * the job's log. */
const annotate = (text: string) => {
  if (!process.env.GITHUB_ACTIONS) return;
  // What the script did and the page's problems first, as the screen can fill the room there is.
  const at = ['\nProblems:\n', '\nLast script:\n'].map((m) => text.indexOf(m)).filter((i) => i >= 0);
  if (at.length) text = text.slice(Math.min(...at)).trim() + '\n\n' + text.slice(0, Math.min(...at));
  const escaped = text.slice(0, 6000).replaceAll('%', '%25').replaceAll('\r', '').replaceAll('\n', '%0A');
  console.log(`::error title=End-to-end tests::${escaped}`);
};
const seconds = (since: number) => `${((Date.now() - since) / 1000).toFixed(1)}s`;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Step {
  name: string;
  run: () => Promise<void>;
}

async function runSteps(label: string, steps: Step[]): Promise<boolean> {
  const prefix = label ? `[${label}] ` : '';
  for (const [index, scenario] of steps.entries()) {
    const at = Date.now();
    try {
      await scenario.run();
      console.log(`  ok    ${prefix}${scenario.name} (${seconds(at)})`);
    } catch (e) {
      console.log(`  FAIL  ${prefix}${scenario.name} (${seconds(at)})\n`);
      console.log((e as Error).message);
      annotate(`${prefix}${scenario.name}: ${(e as Error).message}`);
      const rest = steps.length - index - 1;
      if (rest) console.log(`\n${prefix}${rest} more not run: each starts where the one before left off.`);
      return false;
    }
  }
  return true;
}

async function startVite(logPath: string): Promise<() => Promise<void>> {
  const windows = process.platform === 'win32';
  const log = openSync(logPath, 'a');
  let exited = false;
  const child: ChildProcess = spawn(windows ? 'npx.cmd' : 'npx', ['vite', '--port', '1420', '--strictPort'], {
    cwd: ROOT,
    stdio: ['ignore', log, log],
    detached: !windows,
    shell: windows
  });
  child.on('exit', () => (exited = true));

  const deadline = Date.now() + 60_000;
  for (;;) {
    if (exited) throw new Error('Vite stopped before it was ready.');
    try {
      const res = await fetch('http://localhost:1420');
      if (res.ok) break;
    } catch {
      // Not listening yet.
    }
    if (Date.now() > deadline) throw new Error('Vite did not start on http://localhost:1420 in 60 seconds.');
    await pause(100);
  }

  return async () => {
    if (!child.pid || exited) return;
    if (windows) {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
    } else {
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch {
        // Already gone.
      }
      const stopAt = Date.now() + 5000;
      while (!exited && Date.now() < stopAt) await pause(50);
      if (!exited) {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          // Already gone.
        }
      }
    }
  };
}

const dir = mkdtempSync(join(tmpdir(), 'glaze-vault-e2e-'));
let failed = false;

if (all) {
  let stopVite: (() => Promise<void>) | null = null;
  const defaultApp = new App(join(dir, 'default'));
  const lanA = new App(join(dir, 'lan', 'a'), { GLAZE_VAULT_HOST_NO_SERVICE: '1' });
  const lanB = new App(join(dir, 'lan', 'b'));
  const vault: Vault = { password: '', recoveryWords: [], organizationWords: [] };

  try {
    const started = Date.now();
    const checked = spawnSync('node', ['scripts/check-submodules.mjs'], { cwd: ROOT, stdio: 'inherit' });
    if (checked.status !== 0) throw new Error('submodules check failed');
    console.log('Building glaze-vault and hostd');
    const built = spawnSync('cargo', ['build', '--locked', '-p', 'glaze-vault', '-p', 'glaze-vault-hostd'], {
      cwd: ROOT,
      stdio: 'inherit'
    });
    if (built.status !== 0) throw new Error('glaze-vault or hostd did not build');

    stopVite = await startVite(join(dir, 'vite.log'));
    console.log(`Starting default and LAN suites in parallel, with files in ${dir}`);
    await Promise.all([
      defaultApp.start(120_000, appBinary),
      lanA.start(120_000, appBinary),
      lanB.start(120_000, appBinary)
    ]);
    console.log(`Started in ${seconds(started)}\n`);

    const [defaultOk, lanOk] = await Promise.all([
      runSteps(
        'default',
        scenarios.map((s) => ({ name: s.name, run: () => s.run(defaultApp, vault) }))
      ),
      runSteps(
        'lan',
        lanScenarios.map((s) => ({ name: s.name, run: () => s.run({ a: lanA, b: lanB }) }))
      )
    ]);
    if (!defaultOk || !lanOk) failed = true;
  } catch (e) {
    failed = true;
    console.log((e as Error).message);
    annotate((e as Error).message);
  } finally {
    await Promise.allSettled([lanB.stop(), lanA.stop(), defaultApp.stop()]);
    await stopVite?.();
  }
} else {
  // The LAN suite's first app serves through hostd as its child, with no service (ADR 22), and
  // its second runs the debug build the first one's `tauri dev` made.
  const host = phoneKind ? new Host(dir) : null;
  const app = phoneKind ? new Phone(phoneKind, dir) : lan ? new App(join(dir, 'a'), { GLAZE_VAULT_HOST_NO_SERVICE: '1' }) : new App(dir);
  const other = lan ? new App(join(dir, 'b')) : null;
  const vault: Vault = { password: '', recoveryWords: [], organizationWords: [] };
  const run = phoneKind
    ? phoneScenarios.map((s) => ({ name: s.name, run: () => s.run(app as Phone, host!) }))
    : lan
    ? lanScenarios.map((s) => ({ name: s.name, run: () => s.run({ a: app, b: other! }) }))
    : scenarios.map((s) => ({ name: s.name, run: () => s.run(app, vault) }));

  try {
    const started = Date.now();
    if (lan || phoneKind) {
      console.log('Building hostd');
      const args = ['build', '--locked', '-p', 'glaze-vault-hostd', ...(phoneKind ? ['--bins', '--examples'] : [])];
      const built = spawnSync('cargo', args, { cwd: ROOT, stdio: 'inherit' });
      if (built.status !== 0) throw new Error('hostd did not build');
    }
    if (host) {
      console.log(`Starting the host, with its files in ${dir}`);
      await host.start();
    }
    console.log(`Starting the app, with its files in ${dir}`);
    await app.start(startMinutes * 60_000, process.env.E2E_PHONE_APP);
    if (other) {
      await other.start(120_000, appBinary);
    }
    console.log(`Started in ${seconds(started)}\n`);

    if (!(await runSteps('', run))) failed = true;
  } catch (e) {
    failed = true;
    console.log((e as Error).message);
    annotate((e as Error).message);
  } finally {
    await other?.stop();
    await app.stop();
    host?.stop();
  }
}

if (failed || keep) console.log(`\nThe vault, files and log (dev.log) are in ${dir}`);
else {
  // On Windows a killed app's WebView2 and hostd let go of their files a moment after taskkill
  // returns, so the folder is retried, and a folder left behind doesn't fail tests that passed.
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  } catch (e) {
    console.log(`\nThe tests passed, but ${dir} could not be removed: ${(e as Error).message}`);
  }
}
process.exit(failed ? 1 : 0);
