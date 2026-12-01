// Builds hostd for the installers, as Tauri's sidecar (crates/app/tauri.sidecar.conf.json): a
// release build, at crates/app/binaries/hostd-<target triple>, which Tauri puts beside the app.
// `node .github/sidecar.cjs [--target <triple>]`; universal-apple-darwin is both Macs, joined,
// and each on its own too, since Tauri builds the app once for each before joining them.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const args = process.argv.slice(2);
const at = args.indexOf('--target');
const requested = at >= 0 ? args[at + 1] : null;
const host = /host: (\S+)/.exec(execFileSync('rustc', ['-vV'], { encoding: 'utf8' }))[1];
const target = requested ?? host;
const exe = target.includes('windows') ? '.exe' : '';
const out = path.join('crates', 'app', 'binaries');
fs.mkdirSync(out, { recursive: true });

// Match Tauri's MACOSX_DEPLOYMENT_TARGET so native deps (openssl-sys, libsqlite3-sys) share the
// Cargo cache between sidecar.cjs and `tauri build`.
const cargoEnv = { ...process.env };
if (target.includes('apple-darwin') && !cargoEnv.MACOSX_DEPLOYMENT_TARGET) {
  const conf = JSON.parse(fs.readFileSync(path.join('crates', 'app', 'tauri.conf.json'), 'utf8'));
  cargoEnv.MACOSX_DEPLOYMENT_TARGET = conf.bundle?.macOS?.minimumSystemVersion ?? '10.13';
}

const build = (triples) => {
  const targetFlags = triples.flatMap((t) => ['--target', t]);
  execFileSync('cargo', ['build', '--release', '--locked', '-p', 'glaze-vault-hostd', '--bin', 'hostd', ...targetFlags], {
    stdio: 'inherit',
    env: cargoEnv
  });
};

const dest = path.join(out, `hostd-${target}${exe}`);
if (target === 'universal-apple-darwin') {
  const triples = ['aarch64-apple-darwin', 'x86_64-apple-darwin'];
  build(triples);
  const parts = triples.map((t) => path.join('target', t, 'release', 'hostd'));
  triples.forEach((triple, i) => fs.copyFileSync(parts[i], path.join(out, `hostd-${triple}`)));
  execFileSync('lipo', ['-create', '-output', dest, ...parts], { stdio: 'inherit' });
} else if (requested) {
  build([requested]);
  fs.copyFileSync(path.join('target', requested, 'release', `hostd${exe}`), dest);
} else {
  // Host build without --target shares target/release/ with `tauri build`.
  build([]);
  fs.copyFileSync(path.join('target', 'release', `hostd${exe}`), dest);
}
console.log(`hostd for ${target}: ${dest}`);
