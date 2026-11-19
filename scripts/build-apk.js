#!/usr/bin/env node
/**
 * Builds a release APK on this PC (nothing is uploaded to Expo) and copies it to ./PeopleJars.apk.
 *
 *   npm run apk                  build, signed with the app's real key from credentials.json
 *   npm run apk -- --clean       regenerate the android/ folder from scratch first (slower)
 *   npm run apk -- --debug-key   allow a build signed with the debug key (will NOT install over the real app)
 *   npm run apk -- --all-abis    also include x86 code for emulators (phones only need ARM)
 *
 * Needs JDK 17 and the Android SDK (both come with Android Studio).
 * credentials.json + credentials/android/keystore.jks come from `npm run apk:key` (one time).
 * Each build bumps android.versionCode in app.json so Android accepts it as an update.
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const args = new Set(process.argv.slice(2));
const isWin = process.platform === 'win32';

const say = (msg) => console.log(`\n> ${msg}`);
const fail = (msg) => {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
};

function run(cmd, cmdArgs, opts = {}) {
  const res = spawnSync(cmd, cmdArgs, { stdio: 'inherit', shell: isWin, cwd: root, ...opts });
  if (res.status !== 0) fail(`${cmd} ${cmdArgs.filter((a) => !/password/i.test(a)).join(' ')} failed (exit ${res.status}).`);
  return res;
}

// ---- 1. Tools ---------------------------------------------------------------

function findJdk() {
  const candidates = [
    process.env.JAVA_HOME,
    'C:\\Program Files\\Java\\jdk-17',
    'C:\\Program Files\\Microsoft\\jdk-17',
    'C:\\Program Files\\Eclipse Adoptium\\jdk-17',
    'C:\\Program Files\\Android\\Android Studio\\jbr',
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
  ].filter(Boolean);
  // Also pick up any jdk-17.x folder.
  for (const base of ['C:\\Program Files\\Java', 'C:\\Program Files\\Eclipse Adoptium', 'C:\\Program Files\\Microsoft']) {
    try {
      for (const d of fs.readdirSync(base)) if (/^jdk-?17/.test(d)) candidates.push(path.join(base, d));
    } catch {}
  }
  return candidates.find((p) => fs.existsSync(path.join(p, 'bin', isWin ? 'java.exe' : 'java')));
}

function findSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    path.join(os.homedir(), 'Library', 'Android', 'sdk'),
    path.join(os.homedir(), 'Android', 'Sdk'),
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(path.join(p, 'platform-tools')));
}

const jdk = findJdk();
if (!jdk) fail('No JDK 17 found. Install Android Studio (or JDK 17) or set JAVA_HOME.');
const sdk = findSdk();
if (!sdk) fail('No Android SDK found. Install Android Studio, or set ANDROID_HOME.');

const env = {
  ...process.env,
  JAVA_HOME: jdk,
  ANDROID_HOME: sdk,
  ANDROID_SDK_ROOT: sdk,
  PATH: [path.join(jdk, 'bin'), path.join(sdk, 'platform-tools'), process.env.PATH].join(path.delimiter),
  CI: '1', // no interactive prompts from expo prebuild
  NODE_ENV: 'production',
};
say(`JDK: ${jdk}\n  Android SDK: ${sdk}`);

// ---- 2. Signing key ---------------------------------------------------------

let signing = null;
const credPath = path.join(root, 'credentials.json');
if (fs.existsSync(credPath)) {
  const ks = JSON.parse(fs.readFileSync(credPath, 'utf8')).android?.keystore;
  if (!ks?.keystorePath) fail('credentials.json has no android.keystore. Run `npm run apk:key` again.');
  const file = path.resolve(root, ks.keystorePath);
  if (!fs.existsSync(file)) fail(`Keystore not found at ${file}. Run \`npm run apk:key\` again.`);
  signing = { file, storePassword: ks.keystorePassword, alias: ks.keyAlias, keyPassword: ks.keyPassword };
  say(`Signing with the app's key (${path.relative(root, file)}, alias ${ks.keyAlias}).`);
} else if (args.has('--debug-key')) {
  say('No credentials.json: signing with the DEBUG key. This APK will not install over the real app.');
} else {
  fail(
    'credentials.json is missing, so the APK would be signed with a different key and Android would refuse to\n' +
      '  install it over the app already on your phone.\n\n' +
      '  One-time fix: run `npm run apk:key`, pick the "preview" profile, then\n' +
      '  "credentials.json: Upload/Download credentials..." -> "Download credentials from EAS to credentials.json".\n\n' +
      '  (Or run `npm run apk -- --debug-key` for a throwaway build that cannot update the real app.)',
  );
}

// ---- 3. Version code --------------------------------------------------------

const appJsonPath = path.join(root, 'app.json');
const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
const android = (appJson.expo.android = appJson.expo.android || {});
android.versionCode = (Number(android.versionCode) || 1) + 1;
fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + '\n');
say(`Version ${appJson.expo.version} (versionCode ${android.versionCode})`);

// ---- 4. Native project ------------------------------------------------------

const androidDir = path.join(root, 'android');
const pkgPath = path.join(root, 'package.json');
const pkgBefore = fs.readFileSync(pkgPath, 'utf8');
const prebuildArgs = ['expo', 'prebuild', '--platform', 'android', '--no-install'];
if (fs.existsSync(androidDir) && !args.has('--clean')) prebuildArgs.push('--no-clean');
say(`Generating android/ (${prebuildArgs.includes('--no-clean') ? 'updating' : 'fresh'})`);
run('npx', prebuildArgs, { env });
// Prebuild may rewrite the npm scripts; keep ours.
if (fs.readFileSync(pkgPath, 'utf8') !== pkgBefore) fs.writeFileSync(pkgPath, pkgBefore);

// ---- 5. Gradle --------------------------------------------------------------

/**
 * Newest CMake in the SDK. AGP defaults to CMake 3.22, whose ninja 1.10 cannot handle Windows paths over
 * 260 characters, and react-native-reanimated's object paths go past that. ninja 1.12+ (CMake 3.30+) can.
 */
function newestCmake() {
  const dir = path.join(sdk, 'cmake');
  try {
    const versions = fs
      .readdirSync(dir)
      .filter((v) => /^\d+\.\d+/.test(v) && fs.existsSync(path.join(dir, v, 'bin', isWin ? 'cmake.exe' : 'cmake')))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    return versions[0] ? { version: versions[0], dir: path.join(dir, versions[0]) } : null;
  } catch {
    return null;
  }
}

const propsEscape = (p) => p.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
const localProps = [`sdk.dir=${propsEscape(sdk)}`];
const cmake = newestCmake();
if (cmake && isWin) {
  const [major, minor] = cmake.version.split('.').map(Number);
  if (major > 3 || (major === 3 && minor >= 30)) {
    localProps.push(`cmake.dir=${propsEscape(cmake.dir)}`);
    say(`Using CMake ${cmake.version} (handles long Windows paths)`);
  } else {
    say(`Only CMake ${cmake.version} is installed; if the build fails on a long path, install CMake 3.30+ in Android Studio's SDK Manager.`);
  }
}
fs.writeFileSync(path.join(androidDir, 'local.properties'), localProps.join('\n') + '\n');

// Real phones are ARM; skipping the x86 emulator builds roughly halves the build time.
const abis = args.has('--all-abis') ? 'armeabi-v7a,arm64-v8a,x86,x86_64' : 'armeabi-v7a,arm64-v8a';

const gradleArgs = ['assembleRelease', '--console=plain', `-PreactNativeArchitectures=${abis}`];
if (signing) {
  gradleArgs.push(
    `-Pandroid.injected.signing.store.file=${signing.file}`,
    `-Pandroid.injected.signing.store.password=${signing.storePassword}`,
    `-Pandroid.injected.signing.key.alias=${signing.alias}`,
    `-Pandroid.injected.signing.key.password=${signing.keyPassword}`,
  );
}
say('Building the release APK with Gradle (the first build takes a while)');
// Windows can only run gradlew.bat through cmd, so quote anything with spaces or cmd symbols.
const quote = (a) => (isWin && /[\s&|<>^()]/.test(a) ? `"${a}"` : a);
// Full path: Windows may be set not to run programs from the current folder by bare name.
const gradlew = path.join(androidDir, isWin ? 'gradlew.bat' : 'gradlew');
const res = spawnSync(quote(gradlew), gradleArgs.map(quote), {
  stdio: 'inherit',
  cwd: androidDir,
  env,
  shell: isWin,
});
if (res.status !== 0) fail(`Gradle build failed (exit ${res.status}).`);

const built = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
if (!fs.existsSync(built)) fail(`Build finished but ${built} is missing.`);

// ---- 6. Check the signature and copy ---------------------------------------

function certDigest(apk) {
  const toolsDir = path.join(sdk, 'build-tools');
  const versions = fs.readdirSync(toolsDir).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  for (const v of versions) {
    const apksigner = path.join(toolsDir, v, isWin ? 'apksigner.bat' : 'apksigner');
    if (!fs.existsSync(apksigner)) continue;
    const out = spawnSync(apksigner, ['verify', '--print-certs', apk], { env, encoding: 'utf8', shell: isWin });
    const m = /certificate SHA-256 digest: ([0-9a-f]+)/i.exec(out.stdout || '');
    return m ? m[1] : null;
  }
  return null;
}

const outName = signing ? 'PeopleJars.apk' : 'PeopleJars-debugkey.apk';
const out = path.join(root, outName);
const digest = certDigest(built);
const previous = signing && fs.existsSync(out) ? certDigest(out) : null;
if (signing && previous && digest && previous !== digest) {
  fail(
    `The new APK is signed with a different key than the existing ${outName}, so it would not install as an update.\n` +
      `  New: ${digest}\n  Old: ${previous}\n  The APK is at ${built}; ${outName} was left as it was.`,
  );
}
fs.copyFileSync(built, out);
const mb = (fs.statSync(out).size / 1024 / 1024).toFixed(1);
say(`Done: ${outName} (${mb} MB), version ${appJson.expo.version} (${android.versionCode})`);
if (digest) console.log(`  Signing certificate SHA-256: ${digest}${previous ? ' (same key as before)' : ''}`);
console.log('  Copy it to your phone and open it to install. Install over the old app; do not uninstall first.\n');
