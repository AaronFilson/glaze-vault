// Runs multiple package.json scripts or shell commands in parallel, buffering each child's output
// so lines do not interleave, and exiting non-zero if any fails.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const { scripts = {} } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const args = process.argv.slice(2);
if (!args.length) {
  console.error('Usage: node scripts/run-parallel.mjs <script-or-command>...');
  process.exit(2);
}

const tasks = args.map((arg) => {
  const eq = arg.indexOf('=');
  if (eq > 0) return { name: arg.slice(0, eq), cmd: arg.slice(eq + 1) };
  if (Object.hasOwn(scripts, arg)) return { name: arg, cmd: scripts[arg] };
  return { name: arg, cmd: arg };
});

const run = ({ name, cmd }) =>
  new Promise((resolve) => {
    const started = Date.now();
    const chunks = [];
    const child = spawn(cmd, { cwd: ROOT, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => chunks.push(d));
    child.stderr.on('data', (d) => chunks.push(d));
    child.on('error', (err) => {
      chunks.push(Buffer.from(`${err.message}\n`));
      resolve({ name, code: 1, ms: Date.now() - started, output: Buffer.concat(chunks).toString('utf8') });
    });
    child.on('close', (code) => {
      resolve({ name, code: code ?? 1, ms: Date.now() - started, output: Buffer.concat(chunks).toString('utf8') });
    });
  });

let failed = false;
await Promise.all(
  tasks.map(async (task) => {
    const res = await run(task);
    const secs = (res.ms / 1000).toFixed(2);
    const status = res.code === 0 ? 'ok' : `FAIL (${res.code})`;
    if (res.code !== 0) failed = true;
    process.stdout.write(`\n=== ${res.name}: ${status} (${secs}s) ===\n`);
    if (res.output.trim()) process.stdout.write(res.output.endsWith('\n') ? res.output : `${res.output}\n`);
  })
);

process.exit(failed ? 1 : 0);
