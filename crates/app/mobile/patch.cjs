// What Glaze Vault changes in the mobile projects that `tauri android init` and `tauri ios init`
// make (docs/adr/0027-phones.md), which are made fresh and not checked in. Run after either:
// `node crates/app/mobile/patch.cjs android` or `… ios`. Running it again changes nothing more.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const here = __dirname;
const gen = path.join(here, '..', 'gen');

function find(dir, name) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = find(full, name);
      if (found) return found;
    } else if (entry.name === name) return full;
  }
  return null;
}

function must(found, what) {
  if (!found) throw new Error(`${what} was not found: has \`tauri init\` run?`);
  return found;
}

/** Sets `name="value"` on the manifest's <application>, replacing any value there. */
function setAttribute(manifest, name, value) {
  const open = /<application\b[^>]*>/s.exec(manifest);
  if (!open) throw new Error('The manifest has no <application>.');
  let tag = open[0];
  const existing = new RegExp(`\\s${name}="[^"]*"`);
  tag = existing.test(tag) ? tag.replace(existing, ` ${name}="${value}"`) : tag.replace(/<application\b/, `<application ${name}="${value}"`);
  return manifest.replace(open[0], tag);
}

function android() {
  const main = path.join(gen, 'android', 'app', 'src', 'main');
  // Backups: only the finished backups folder, never the live vault.
  const xml = path.join(main, 'res', 'xml');
  fs.mkdirSync(xml, { recursive: true });
  for (const file of ['backup_rules.xml', 'data_extraction_rules.xml']) {
    fs.copyFileSync(path.join(here, 'android', file), path.join(xml, file));
  }
  const manifestPath = must(fs.existsSync(path.join(main, 'AndroidManifest.xml')) && path.join(main, 'AndroidManifest.xml'), 'AndroidManifest.xml');
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  manifest = setAttribute(manifest, 'android:allowBackup', 'true');
  manifest = setAttribute(manifest, 'android:fullBackupContent', '@xml/backup_rules');
  manifest = setAttribute(manifest, 'android:dataExtractionRules', '@xml/data_extraction_rules');
  // The scanner plugin asks for a camera, which would keep the app off devices without one: the
  // code can be typed instead (docs/adr/0029-phones-as-replicas.md).
  if (!manifest.includes('android.hardware.camera.any')) {
    if (!manifest.includes('xmlns:tools=')) {
      manifest = manifest.replace(/<manifest\b/, '<manifest xmlns:tools="http://schemas.android.com/tools"');
    }
    manifest = manifest.replace(
      /(\s*)<application\b/,
      '$1<uses-feature android:name="android.hardware.camera.any" android:required="false" tools:replace="android:required" />$1<application'
    );
  }
  // Finding hosts by mDNS needs multicast, which many phones drop without a lock the app holds
  // (docs/adr/0036-photo-pieces-audit-and-phone-discovery.md).
  const multicast = 'android.permission.CHANGE_WIFI_MULTICAST_STATE';
  if (!manifest.includes(multicast)) {
    manifest = manifest.replace(/(\s*)<application\b/, `$1<uses-permission android:name="${multicast}" />$1<application`);
  }
  // That permission makes Play think Wi-Fi is needed: a phone without it still runs the app, and
  // finds no hosts.
  const wifi = '<uses-feature android:name="android.hardware.wifi" android:required="false" />';
  if (!manifest.includes('android.hardware.wifi')) {
    manifest = manifest.replace(/(\s*)<application\b/, `$1${wifi}$1<application`);
  }
  fs.writeFileSync(manifestPath, manifest);

  // FLAG_SECURE: no recipe in the recent apps picture, and no screenshots.
  const activityPath = must(find(path.join(main, 'java'), 'MainActivity.kt'), 'MainActivity.kt');
  let activity = fs.readFileSync(activityPath, 'utf8');
  if (!activity.includes('FLAG_SECURE')) {
    const secure =
      '    window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)\n';
    if (/super\.onCreate\(savedInstanceState\)\n/.test(activity)) {
      activity = activity.replace(/( *)super\.onCreate\(savedInstanceState\)\n/, (line) => line + secure);
    } else {
      activity = activity.replace(
        /class MainActivity : TauriActivity\(\)\s*(\{\s*\})?/,
        'class MainActivity : TauriActivity() {\n  override fun onCreate(savedInstanceState: Bundle?) {\n    super.onCreate(savedInstanceState)\n' +
          secure +
          '  }\n}'
      );
    }
    for (const name of ['android.os.Bundle', 'android.view.WindowManager']) {
      if (!activity.includes(`import ${name}\n`)) activity = activity.replace(/^(package [^\n]+\n)/, `$1\nimport ${name}\n`);
    }
    if (!activity.includes('FLAG_SECURE')) throw new Error(`MainActivity.kt is not as expected:\n${activity}`);
    fs.writeFileSync(activityPath, activity);
  }
  // The multicast lock, held while the app is on screen, when it may look for hosts. A phone with
  // no Wi-Fi has no WifiManager, and goes without.
  const wifiLine = '    val wifi = applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager ?: return';
  const castLine = '    val wifi = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager';
  if (activity.includes(castLine + '\n')) {
    activity = activity.replace(castLine + '\n', wifiLine + '\n');
    fs.writeFileSync(activityPath, activity);
  }
  if (!activity.includes('MulticastLock')) {
    const lock =
      '\n  private var multicast: WifiManager.MulticastLock? = null\n\n' +
      '  override fun onResume() {\n' +
      '    super.onResume()\n' +
      `${wifiLine}\n` +
      '    multicast = wifi.createMulticastLock("glaze-vault-discovery").apply {\n' +
      '      setReferenceCounted(false)\n' +
      '      acquire()\n' +
      '    }\n' +
      '  }\n\n' +
      '  override fun onPause() {\n' +
      '    multicast?.release()\n' +
      '    multicast = null\n' +
      '    super.onPause()\n' +
      '  }\n';
    const end = activity.lastIndexOf('}');
    if (end < 0) throw new Error(`MainActivity.kt is not as expected:\n${activity}`);
    activity = activity.slice(0, end).replace(/\s*$/, '\n') + lock + activity.slice(end);
    for (const name of ['android.content.Context', 'android.net.wifi.WifiManager']) {
      if (!activity.includes(`import ${name}\n`)) activity = activity.replace(/^(package [^\n]+\n)/, `$1\nimport ${name}\n`);
    }
    fs.writeFileSync(activityPath, activity);
  }
}

function findDir(dir, name) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === name) return full;
      const found = findDir(full, name);
      if (found) return found;
    }
  }
  return null;
}

function patchIosSigning(projectYml) {
  for (const name of ['APPLE_TEAM_ID', 'IOS_CODE_SIGN_IDENTITY', 'IOS_PROVISIONING_PROFILE_SPECIFIER']) {
    if (!process.env[name]) throw new Error(`IOS_SIGN_MANUAL=1 requires ${name} in the environment.`);
  }
  const script = `
require 'yaml'
path = ARGV[0]
team = ENV.fetch('APPLE_TEAM_ID')
identity = ENV.fetch('IOS_CODE_SIGN_IDENTITY')
profile = ENV.fetch('IOS_PROVISIONING_PROFILE_SPECIFIER')
doc = YAML.load_file(path)
(doc['targets'] || {}).each_value do |target|
  next unless target.is_a?(Hash) && (target['type'].nil? || target['type'] == 'application')
  settings = (target['settings'] ||= {})
  groups = [(settings['base'] ||= {})]
  if settings['configs'].is_a?(Hash) && settings['configs']['release'].is_a?(Hash)
    groups << settings['configs']['release']
  end
  groups.each do |cfg|
    cfg['DEVELOPMENT_TEAM'] = team
    cfg['CODE_SIGN_STYLE'] = 'Manual'
    cfg['CODE_SIGN_IDENTITY'] = identity
    cfg['CODE_SIGN_IDENTITY[sdk=iphoneos*]'] = identity
    cfg['PROVISIONING_PROFILE_SPECIFIER'] = profile
    cfg['PROVISIONING_PROFILE_SPECIFIER[sdk=iphoneos*]'] = profile
  end
end
File.write(path, YAML.dump(doc))
`;
  execFileSync('/usr/bin/ruby', ['-e', script, projectYml], { stdio: 'inherit' });
}

function ios() {
  const apple = path.join(gen, 'apple');
  // The snapshot cover and privacy manifest go beside the app's main.mm, and the Xcode project
  // is made again so both are compiled and bundled.
  const mainMm = must(find(path.join(apple, 'Sources'), 'main.mm'), 'main.mm');
  const sources = path.dirname(mainMm);
  fs.copyFileSync(path.join(here, 'ios', 'SnapshotCover.m'), path.join(sources, 'SnapshotCover.m'));
  fs.copyFileSync(path.join(here, 'ios', 'PrivacyInfo.xcprivacy'), path.join(sources, 'PrivacyInfo.xcprivacy'));

  // Full-bleed opaque 1024x1024 AppIcon (no alpha channel, required by App Store Connect).
  const iconSrc = path.join(here, '..', 'icons', 'ios-1024.png');
  if (!fs.existsSync(iconSrc)) throw new Error(`Missing iOS App Store icon at ${iconSrc}`);
  const appiconset = findDir(apple, 'AppIcon.appiconset') || path.join(apple, 'Assets.xcassets', 'AppIcon.appiconset');
  fs.rmSync(appiconset, { recursive: true, force: true });
  fs.mkdirSync(appiconset, { recursive: true });
  fs.copyFileSync(iconSrc, path.join(appiconset, 'AppIcon-1024.png'));
  fs.writeFileSync(
    path.join(appiconset, 'Contents.json'),
    JSON.stringify(
      {
        images: [
          {
            filename: 'AppIcon-1024.png',
            idiom: 'universal',
            platform: 'ios',
            size: '1024x1024',
          },
        ],
        info: { author: 'xcode', version: 1 },
      },
      null,
      2
    ) + '\n'
  );

  if (process.env.IOS_SIGN_MANUAL === '1') {
    patchIosSigning(must(fs.existsSync(path.join(apple, 'project.yml')) && path.join(apple, 'project.yml'), 'project.yml'));
  }

  execFileSync('xcodegen', ['generate', '--spec', 'project.yml'], { cwd: apple, stdio: 'inherit' });

  // Release builds pin the versions App Store Connect sees: the marketing version, and a build
  // number of at most three period-separated integers (Tauri's --build-number appends one more).
  const marketing = process.env.IOS_MARKETING_VERSION;
  const build = process.env.IOS_BUNDLE_VERSION;
  if (marketing || build) {
    const appDir = fs.readdirSync(apple).find((name) => name.endsWith('_iOS') && fs.existsSync(path.join(apple, name, 'Info.plist')));
    const plist = must(appDir && path.join(apple, appDir, 'Info.plist'), 'The iOS app Info.plist');
    if (marketing) execFileSync('plutil', ['-replace', 'CFBundleShortVersionString', '-string', marketing, plist], { stdio: 'inherit' });
    if (build) execFileSync('plutil', ['-replace', 'CFBundleVersion', '-string', build, plist], { stdio: 'inherit' });
  }
}

const which = process.argv[2];
if (which === 'android') android();
else if (which === 'ios') ios();
else {
  console.error('Usage: node crates/app/mobile/patch.cjs android|ios');
  process.exit(2);
}
