// Development builds only (main.tsx loads this when import.meta.env.DEV, or for the phone suite): lets work on the app be
// followed and driven without looking at it, from a script or a coding agent.
//
//     GLAZE_VAULT_DIR=/tmp/test-vault \
//     GLAZE_VAULT_SCREEN=/tmp/screen.txt GLAZE_VAULT_DRIVE=/tmp/drive.txt npm run dev
//
// The core writes the screen as text (devScreen.ts) to GLAZE_VAULT_SCREEN whenever it changes,
// with the page's errors and the last script's results at the end. A script written to
// GLAZE_VAULT_DRIVE is taken once and run (devDriver.ts lists its commands). Without the
// variables, the core's commands say so and the page stops asking.
//
// The screen file has the recipes on screen in plain text, so use a throwaway vault. Passwords
// and recovery words are left out, unless GLAZE_VAULT_SHOW_SECRETS=1 asks for them too, to get a
// script past the recovery key's check.
import { invoke } from '@tauri-apps/api/core';
import { pendingCalls } from './api';
import { pause, runScript } from './devDriver';
import { describeScreen, squash } from './devScreen';

const problems: string[] = [];
let driven: string[] = [];
/** Scripts run since the page loaded, so one finishing can be told from the one before. */
let scriptsRun = 0;
/** Whether the core says to show passwords and recovery words too: GLAZE_VAULT_SHOW_SECRETS. */
let secrets = false;

/** Keeps the page's errors and React's warnings, the newest last, to show with the screen. */
function collectProblems() {
  const keep = (text: string) => {
    problems.push(`${new Date().toLocaleTimeString()} ${squash(text).slice(0, 500)}`);
    if (problems.length > 20) problems.shift();
  };
  window.addEventListener('error', (event) => keep(`error: ${event.message}`));
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    keep(`unhandled rejection: ${reason instanceof Error ? reason.message : JSON.stringify(reason)}`);
  });
  const consoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    keep(`console.error: ${args.map((a) => (a instanceof Error ? a.message : String(a))).join(' ')}`);
    consoleError(...args);
  };
}

function snapshot(): string {
  const parts = [`Glaze Vault screen, ${new Date().toLocaleString()}`, '', describeScreen(document.body, { secrets })];
  if (problems.length) parts.push('', 'Problems:', ...problems.map((p) => '  ' + p));
  const waiting = [...pendingCalls.values()].filter((call) => Date.now() - call.at > 1000);
  if (waiting.length) {
    parts.push(
      '',
      'Waiting on the core:',
      ...waiting.map((call) => `  ${call.command}, ${Math.round((Date.now() - call.at) / 1000)}s`)
    );
  }
  if (driven.length) parts.push('', 'Last script:', ...driven.map((line) => '  ' + line));
  return parts.join('\n') + '\n';
}

const isIoError = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'io';

/** Sends the screen to the core whenever it changes, until the core says nobody asked for it. */
function sendScreen(): () => void {
  let last = '';
  let waiting = false;
  let sending = false;
  let dirty = false;
  let stopped = false;

  // Waits go through the core (pause), since the page's timers nearly stop while it is hidden.
  const send = async () => {
    waiting = false;
    if (stopped) return;
    const text = snapshot();
    // The heading line carries the time, so compare what is below it.
    const body = text.slice(text.indexOf('\n'));
    if (body === last) return;
    sending = true;
    dirty = false;
    try {
      const file = await invoke<{ written: boolean; showSecrets: boolean }>('dev_screen', { text });
      last = body;
      if (!file.written) {
        stop();
      } else if (file.showSecrets !== secrets) {
        secrets = file.showSecrets;
        dirty = true;
      }
    } catch (error) {
      if (isIoError(error)) {
        dirty = true;
      } else {
        // Not in Tauri (npm run dev:ui), or a release core without the command.
        stop();
      }
    } finally {
      sending = false;
      if (dirty && !stopped) soon();
    }
  };
  const soon = () => {
    if (stopped) return;
    if (sending) {
      dirty = true;
      return;
    }
    if (waiting) return;
    waiting = true;
    void pause(50).then(send);
  };

  const observer = new MutationObserver(soon);
  const events = ['input', 'change', 'focusin', 'toggle'];
  // Values typed into inputs and the clock in "Saved …" change without a mutation, so look again
  // now and then too.
  const lookAgain = async () => {
    while (!stopped) {
      await pause(2000);
      soon();
    }
  };
  function stop() {
    stopped = true;
    observer.disconnect();
    events.forEach((type) => document.removeEventListener(type, soon, true));
  }

  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  events.forEach((type) => document.addEventListener(type, soon, true));
  soon();
  void lookAgain();
  return soon;
}

/** Asks the core for a script now and then, and runs it. */
function takeScripts(onDone: () => void) {
  const poll = async () => {
    let script: string | null = null;
    try {
      script = await invoke<string | null>('dev_drive');
    } catch (error) {
      if (!isIoError(error)) return; // No GLAZE_VAULT_DRIVE, or not in Tauri: stop asking.
    }
    if (script !== null) {
      const started = `script ${++scriptsRun}, started ${new Date().toLocaleTimeString()}`;
      driven = [`${started}, running…`];
      onDone();
      const report = await runScript(script, (sofar, running) => {
        driven = [`${started}, running…`, ...sofar, `...  ${running}`];
        onDone();
      });
      driven = [`${started}, done ${new Date().toLocaleTimeString()}`, ...report];
      onDone();
    }
    await pause(50);
    void poll();
  };
  void poll();
}

export function startDevTools() {
  collectProblems();
  const screenChanged = sendScreen();
  takeScripts(screenChanged);
}
