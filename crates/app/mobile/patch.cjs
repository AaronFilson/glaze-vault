// What Glaze Vault changes in the mobile projects that `tauri android init` and `tauri ios init`
// make (docs/adr/0027-phones.md), which are made fresh and not checked in. Run after either:
// `node crates/app/mobile/patch.cjs android` or `… ios`. Running it again changes nothing more.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const here = __dirname;
const gen = process.env.GLAZE_VAULT_GEN_DIR || path.join(here, '..', 'gen');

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

function patchAndroidIcons(main) {
  const manifest = path.join(here, '..', 'icons', 'android-icon.json');
  if (!fs.existsSync(manifest)) throw new Error(`Missing Android icon manifest at ${manifest}`);
  const tauriCli = path.join(path.dirname(require.resolve('@tauri-apps/cli/package.json')), 'tauri.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-android-icons-'));
  try {
    execFileSync(process.execPath, [tauriCli, 'icon', manifest, '-o', tmp], { stdio: 'pipe' });
    const res = path.join(main, 'res');
    fs.cpSync(path.join(tmp, 'android'), res, { recursive: true, force: true });
    const icXml = path.join(res, 'mipmap-anydpi-v26', 'ic_launcher.xml');
    if (fs.existsSync(icXml)) {
      fs.copyFileSync(icXml, path.join(res, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'));
    }
    // Remove Tauri's template vector drawables so only Glaze Vault's mipmaps exist.
    for (const rel of [
      ['drawable', 'ic_launcher_background.xml'],
      ['drawable-v24', 'ic_launcher_foreground.xml'],
    ]) {
      fs.rmSync(path.join(res, ...rel), { force: true });
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function patchAndroidGradle(androidDir) {
  const sign = process.env.ANDROID_SIGN_RELEASE === '1';
  const versionName = process.env.ANDROID_VERSION_NAME;
  const versionCode = process.env.ANDROID_VERSION_CODE;

  const gradlePath = must(
    fs.existsSync(path.join(androidDir, 'app', 'build.gradle.kts')) && path.join(androidDir, 'app', 'build.gradle.kts'),
    'android/app/build.gradle.kts'
  );
  let gradle = fs.readFileSync(gradlePath, 'utf8');

  // Tauri 2.13 templates default to targetSdk = 37 (Android 17), which silently blocks all LAN
  // sockets and mDNS in release builds unless ACCESS_LOCAL_NETWORK is declared and requested at
  // runtime. Pinning targetSdk = 36 (while keeping compileSdk = 37) satisfies Google Play's
  // Android 16 target requirement and preserves LAN hostd sync on Android 17 devices.
  if (!/targetSdk\s*=\s*[0-9]+/.test(gradle)) {
    throw new Error(`Could not find targetSdk in ${gradlePath}`);
  }
  gradle = gradle.replace(/targetSdk\s*=\s*[0-9]+/, 'targetSdk = 36');

  if (versionName) {
    if (!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(versionName)) {
      throw new Error(`ANDROID_VERSION_NAME must be X.Y.Z, got '${versionName}'`);
    }
    if (!/versionName\s*=\s*[^\n]+/.test(gradle)) {
      throw new Error(`Could not find versionName in ${gradlePath}`);
    }
    gradle = gradle.replace(/versionName\s*=\s*[^\n]+/, `versionName = "${versionName}"`);
  }

  if (versionCode) {
    if (!/^[1-9][0-9]*$/.test(versionCode)) {
      throw new Error(`ANDROID_VERSION_CODE must be a positive integer, got '${versionCode}'`);
    }
    if (!/versionCode\s*=\s*[^\n]+/.test(gradle)) {
      throw new Error(`Could not find versionCode in ${gradlePath}`);
    }
    gradle = gradle.replace(/versionCode\s*=\s*[^\n]+/, `versionCode = ${versionCode}`);
  }

  // Bundle native debug symbols (.so.dbg) into release .aab BUNDLE-METADATA so Google Play Console
  // symbolizes Rust/C crash and ANR stack traces without increasing customer APK download size.
  if (!gradle.includes('debugSymbolLevel')) {
    if (!/getByName\("release"\)\s*\{/.test(gradle)) {
      throw new Error(`Could not find getByName("release") block in ${gradlePath}`);
    }
    gradle = gradle.replace(
      /(getByName\("release"\)\s*\{\n)/,
      '$1            ndk {\n                debugSymbolLevel = "FULL"\n            }\n'
    );
  }

  if (sign) {
    for (const name of ['ANDROID_KEYSTORE_PATH', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD']) {
      if (!process.env[name]) throw new Error(`ANDROID_SIGN_RELEASE=1 requires ${name} in the environment.`);
    }
    if (!fs.existsSync(process.env.ANDROID_KEYSTORE_PATH)) {
      throw new Error(`ANDROID_KEYSTORE_PATH does not exist: ${process.env.ANDROID_KEYSTORE_PATH}`);
    }
    if (!gradle.includes('signingConfigs {')) {
      const signingBlock =
        '    signingConfigs {\n' +
        '        create("release") {\n' +
        '            storeFile = file(System.getenv("ANDROID_KEYSTORE_PATH") ?: error("Missing ANDROID_KEYSTORE_PATH"))\n' +
        '            storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: error("Missing ANDROID_KEYSTORE_PASSWORD")\n' +
        '            keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: error("Missing ANDROID_KEY_ALIAS")\n' +
        '            keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: error("Missing ANDROID_KEY_PASSWORD")\n' +
        '        }\n' +
        '    }\n';
      if (!/^    buildTypes \{/m.test(gradle)) {
        throw new Error(`Could not find buildTypes block in ${gradlePath}`);
      }
      gradle = gradle.replace(/^    buildTypes \{/m, `${signingBlock}    buildTypes {`);
    }
    if (!gradle.includes('signingConfigs.getByName("release")')) {
      if (!/getByName\("release"\)\s*\{/.test(gradle)) {
        throw new Error(`Could not find getByName("release") block in ${gradlePath}`);
      }
      gradle = gradle.replace(
        /(getByName\("release"\)\s*\{\n)/,
        '$1            signingConfig = signingConfigs.getByName("release")\n'
      );
    }
  }

  fs.writeFileSync(gradlePath, gradle);
}

function android() {
  const androidDir = path.join(gen, 'android');
  const main = path.join(androidDir, 'app', 'src', 'main');
  // Backups: only the finished backups folder, never the live vault.
  const xml = path.join(main, 'res', 'xml');
  fs.mkdirSync(xml, { recursive: true });
  for (const file of ['backup_rules.xml', 'data_extraction_rules.xml']) {
    fs.copyFileSync(path.join(here, 'android', file), path.join(xml, file));
  }
  patchAndroidIcons(main);

  const manifestPath = must(fs.existsSync(path.join(main, 'AndroidManifest.xml')) && path.join(main, 'AndroidManifest.xml'), 'AndroidManifest.xml');
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  manifest = setAttribute(manifest, 'android:allowBackup', 'true');
  manifest = setAttribute(manifest, 'android:fullBackupContent', '@xml/backup_rules');
  manifest = setAttribute(manifest, 'android:dataExtractionRules', '@xml/data_extraction_rules');
  manifest = setAttribute(manifest, 'android:roundIcon', '@mipmap/ic_launcher_round');
  // Glaze Vault targets phones, tablets, and Chromebooks—not Android TV. Leaving Tauri's template
  // LEANBACK_LAUNCHER intent makes Play Console warn about a missing TV banner drawable.
  manifest = manifest.replace(/\s*<!-- AndroidTV support -->\s*<category android:name="android\.intent\.category\.LEANBACK_LAUNCHER"\s*\/>/g, '');
  manifest = manifest.replace(/\s*<category android:name="android\.intent\.category\.LEANBACK_LAUNCHER"\s*\/>/g, '');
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

  patchAndroidGradle(androidDir);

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
