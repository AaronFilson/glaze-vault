# Mobile store releases (iOS & Android)

How Glaze Vault ships to **iOS TestFlight / the App Store** and **Google Play**, what is already
live in store testing, what remains before public launch, and the full account/key setup reference.
Desktop signing and `.dmg`/`.msi`/`.exe`/`.deb`/`.rpm` releases live in
[docs/releasing.md](releasing.md).

> **Current mobile release status:**
> - **Live in store testing (`0.1.0`):** Apple Developer Program and Google Play Console
>   (Individual / Non-trader) accounts are active; `com.glazecalcapp.vault` is registered on both
>   stores with Play App Signing enrolled; all 6 `IOS_*` and 5 `ANDROID_*` secrets are loaded in
>   GitHub's `release` environment; and signed `0.1.0` builds are published on **iOS TestFlight**
>   and **Google Play Internal Testing**.
> - **Remaining before public App Store & Google Play Production launch:**
>   1. Confirm U.S. export classification with counsel (§1 Step 4).
>   2. Finish the physical-device verification checklists on iOS (§2) and Android (§3).
>   3. Upload phone/tablet store screenshots and complete Main Store Listing / App Store metadata (§4).
>   4. Run the **12-tester / 14-day Google Play Closed Test** (`alpha` track, §3) so Production
>      access unlocks on Google Play, then submit both apps for store review.

---

## 1. Account setup & export compliance reference

Steps 1–3 below are complete for `AaronFilson/glaze-vault` and kept here as reference; **Step 4
(export classification)** still gates public customer release:

### Step 1: Decide Individual vs. Organization account

| Consideration | Individual (Personal) | Organization (Company / LLC) |
| --- | --- | --- |
| **Apple cost** | US\$99 / year (one membership covers **both** macOS Developer ID + notarization *and* iOS App Store + TestFlight) | US\$99 / year |
| **Google Play cost** | US\$25 one-time | US\$25 one-time |
| **Registration lead time** | Apple: ~24–48 hours via the Apple Developer app. Google Play: ~2–7 days for ID verification | Needs a legal business entity and a **D-U-N-S number** (free, takes 1–3+ weeks if you do not have one) |
| **Public listing on stores** | Apple shows your legal name. Google Play shows your legal name, country, and developer contact email; if you declare **Non-trader** (free software with no ads or purchases), Play does **not** publish your street address or personal phone number (if you ever monetize and declare **Trader**, Play publishes your verified residential address and phone worldwide) | Shows your business name and business address instead of your personal home address |
| **Google Play Production gate** | **Mandatory closed test:** personal accounts created after Nov 13, 2023 must run a closed test with **at least 12 active opted-in testers for 14 consecutive days** before Production access unlocks | **Exempt** from the 12-tester / 14-day Production gate |

> **Recommendation for Glaze Vault:** As a solo developer distributing free, MIT-licensed software
> with no paid download, in-app purchases, or ads, an **Individual (Personal)** account on both
> stores is the right fit: declare **Non-trader** under EU/UK Digital Services Act (DSA) rules so
> your home street address and personal phone number stay private on Google Play, and use a
> permanent public developer contact email. (Only use an **Organization** account if you already
> have an LLC/company with a D-U-N-S number—or plan to monetize via the stores later, which
> requires Trader status.) Line up 15–18 Android testers early for the 14-day closed test.

### Step 2: Enroll in the Apple Developer Program (US\$99/year)

1. Use an Apple Account with **two-factor authentication** turned on and your legal name.
2. Enroll through the **Apple Developer app** on an iPhone, iPad, or Mac (fastest automated ID
   verification) or at <https://developer.apple.com/programs/enroll/>.
3. Keep your government photo ID handy and pay the US\$99 annual fee.
4. Once approved, this **same** Apple Developer account also lets you create your macOS **Developer
   ID Application** certificate for [docs/releasing.md §2](releasing.md#2-macos-apple-developer-id-and-notarization).

### Step 3: Register for Google Play Console (US\$25 one-time)

1. Sign in at <https://play.google.com/console/signup> using a **permanent Google account** you will
   not lose (creating a dedicated developer Google account with 2FA is cleaner than tying Play
   ownership to a throwaway address).
2. Have ready:
   - Government photo ID (and matching residential/business address)
   - Payment card for the US\$25 one-time registration fee
   - A phone number and contact email that can receive verification codes (Google verifies both
     before letting you publish)
   - If registering as an Organization: your D-U-N-S number and business documents
3. Complete the identity verification step promptly; it typically takes 2–7 days.

### Step 4: Confirm U.S. export classification with counsel

Do **not** skip this or click "my app only uses HTTPS" by reflex. Glaze Vault bundles its own
cryptography rather than only calling Apple/Android OS TLS APIs:

- **What Glaze Vault ships** ([ADR 3](adr/0003-encryption-and-keys.md)): SQLCipher 4 (AES-256 +
  HMAC-SHA512 via vendored OpenSSL), XChaCha20-Poly1305, HPKE (X25519 + ChaCha20-Poly1305),
  Ed25519, Argon2id, and `rustls` TLS 1.3 (`ring`).
- **Why the simple OS-only exemption does not apply:** Apple's automatic `ITSAppUsesNonExemptEncryption = NO`
  shortcut covers apps that *only* use OS-provided encryption (such as `URLSession` HTTPS) or qualify
  under specific EAR exemptions. Glaze Vault embeds non-OS cryptographic libraries for encrypting
  local vaults and LAN sync.
- **What to ask export counsel:**
  1. Because the full source code is publicly available under MIT at
     <https://github.com/AaronFilson/glaze-vault>, whether the published binary falls outside the EAR
     under **15 CFR § 742.15(b)** (*publicly available encryption source code*) or whether Apple/Google
     store binaries should be classified as mass-market **ECCN 5D992.c** under License Exception
     **ENC § 740.17(b)(1)** (which calls for a simple annual BIS self-classification report by Feb 1).
  2. Which answer to enter in App Store Connect's Export Compliance questions (and whether to add
     `ITSAppUsesNonExemptEncryption` + `ITSEncryptionExportComplianceCode` to
     [crates/app/Info.ios.plist](../crates/app/Info.ios.plist)).
  3. Record the final determination by updating [ADR 3](adr/0003-encryption-and-keys.md) and
     writing a Store Release ADR ([phase-3-mobile.md §9](plans/phase-3-mobile.md#9-adrs-to-write-or-change)).

---

## 2. iOS: App Store Connect & TestFlight

Glaze Vault's bundle identifier is **`com.glazecalcapp.vault`** ([crates/app/tauri.conf.json](../crates/app/tauri.conf.json)).
TestFlight builds are live; the subsections below cover certificate rotation, store metadata for
App Store Review, triggering new builds, and the physical-device checklist.

### Identifiers and certificates

1. In **Apple Developer → Certificates, Identifiers & Profiles → Identifiers**, register an App ID
   for `com.glazecalcapp.vault`.
   - **No special entitlements are needed:** phone host discovery uses Apple's Bonjour `dns_sd.h`
     ([ADR 36](adr/0036-photo-pieces-audit-and-phone-discovery.md)), which needs only the
     `NSLocalNetworkUsageDescription` and `NSBonjourServices` keys already in
     [crates/app/Info.ios.plist](../crates/app/Info.ios.plist)—not Apple's restricted multicast
     entitlement.
2. Create an **Apple Distribution** certificate (same Keychain CSR flow as
   [docs/releasing.md §2](releasing.md#2-macos-apple-developer-id-and-notarization), choosing *Apple
   Distribution* instead of *Developer ID Application*), export it as `.p12`, and keep an offline
   copy.
3. Create an **App Store** provisioning profile for `com.glazecalcapp.vault` using that
   distribution certificate, and download the `.mobileprovision` file.
4. In **App Store Connect → Users and Access → Integrations → App Store Connect API → Team Keys**,
   generate a **Team Key** with **App Manager** (or **Admin**) role, download the `.p8` file (can
   only be downloaded once!), and note the **Key ID** (10 characters) and **Issuer ID** (the
   36-character UUID shown above the keys table).
   - **Individual accounts:** still use the **Team Keys** tab (not an *Individual* API key under
     your user profile—Individual keys have no Issuer ID and do not work with
     `xcrun altool --apiIssuer`).
5. Put these into the GitHub `release` environment:

   ```sh
   bash scripts/release/set-secrets.sh ios api-key.p8 dist.p12 appstore.mobileprovision
   ```

   - To update a single secret later without re-uploading everything:
     ```sh
     printf '%s' '<VALUE>' | gh secret set <SECRET_NAME> --repo AaronFilson/glaze-vault --env release
     ```
   - To verify the `.p8` + Key ID + Issuer ID locally before waiting on a CI build (with
     `AuthKey_<KEY_ID>.p8` in `~/.appstoreconnect/private_keys/`, `chmod 600`):
     ```sh
     xcrun altool --list-apps --apiKey "<KEY_ID>" --apiIssuer "<ISSUER_UUID>"
     ```

6. Make sure the GitHub `release` environment allows `ios-*` tags (safe to re-run):

   ```sh
   bash scripts/release/github-setup.sh
   ```

### App Store Connect record & pre-filled answers

Create the iOS app record in **App Store Connect → Apps → `+` → New App** (platform **iOS**,
Bundle ID **`com.glazecalcapp.vault`**, SKU e.g. `glaze-vault`) **before** pushing your first
`ios-*` tag—registering the Bundle ID in the Developer portal alone is not enough, and without the
App Store Connect app record `xcrun altool` fails with
`Cannot determine the Apple ID from Bundle ID 'com.glazecalcapp.vault' and platform 'IOS'`. The
rest of the store listing below (screenshots, description, App Privacy, DSA declaration, and
review notes) can stay blank during internal TestFlight and only needs to be completed before
App Store Review:

1. **App Information:**
   - **Name:** `Glaze Vault`
   - **Bundle ID:** `com.glazecalcapp.vault`
   - **Category:** Productivity (Primary) / Utilities or Reference (Secondary)
   - **Privacy Policy URL:** `https://github.com/AaronFilson/glaze-vault/blob/main/PRIVACY.md`
   - **Support URL:** `https://github.com/AaronFilson/glaze-vault/issues`
   - **App Encryption Documentation:** leave blank unless distributing on the App Store in France
     (requires a French ANSSI declaration); Glaze Vault uses only standard published algorithms, so
     no U.S. BIS CCATS upload is needed.
2. **App Privacy:** Choose **No, we do not collect data from this app** (*Data Not Collected*),
   then click **Publish**. This matches [PRIVACY.md](../PRIVACY.md) and
   [crates/app/mobile/ios/PrivacyInfo.xcprivacy](../crates/app/mobile/ios/PrivacyInfo.xcprivacy).
3. **Privacy Manifest:** Already bundled automatically by
   [crates/app/mobile/patch.cjs](../crates/app/mobile/patch.cjs) (`PrivacyInfo.xcprivacy` declares
   `NSPrivacyTracking = false` and Required Reason APIs `C617.1`, `35F9.1`, `E174.1`).
4. **EU Digital Services Act (DSA) Trader Status:** In App Store Connect (**Business → Agreements,
   Tax, and Banking** / compliance prompts for EEA distribution), declare **Non-trader** (free,
   open-source software with no paid download, in-app purchases, or advertising), so personal
   street address and phone details are not displayed on EU storefronts.
5. **App Review Notes (copy & adjust when submitting):**
   - Remember [phase-3-mobile.md §8 question 7](plans/phase-3-mobile.md#8-open-questions-for-aaron):
     build store-review builds with `--features review-demo` so reviewers see **Explore a sample
     vault** right on the Setup screen (password: `glaze demo`), or document creating a solo vault.
   - Suggested review notes:
     > Glaze Vault is an encrypted local-first recipe book and kiln/mix log for ceramic studios.
     >
     > **How to test without a studio LAN server:** Tap **Explore a sample vault** on the Setup
     > screen (review build only) to open a pre-populated local vault with glaze recipes, a clay
     > body, a custom material, a mix log entry, and a firing record with test-bar data (password if
     > it locks: `glaze demo`). You can also tap **Create vault** to make a fresh solo vault on
     > device.
     >
     > **Camera permission:** Used both to scan a studio server's pairing QR code (under **Join a
     > vault on this network**) and to photograph fired test tiles in the **Firing log** (**Take
     > photo**).
     >
     > **Local Network permission:** Used only when a user joins a shared vault hosted on their own
     > local network (`_glazevault._tcp` over TLS 1.3). Standalone vaults never use the network.

### Triggering a signed iOS TestFlight build

[.github/workflows/ios-testflight.yml](../.github/workflows/ios-testflight.yml) builds a signed
release `.ipa` (using manual signing from the `release` secrets, the full-bleed opaque
[ios-1024.png](../crates/app/icons/ios-1024.png) icon, `package.json` as
`CFBundleShortVersionString`, and `github.run_number` as `CFBundleVersion`) and uploads it to
TestFlight via `xcrun altool` without triggering desktop releases:

- **Normal TestFlight build:** push an `ios-<version>-<n>` tag matching `package.json` / `Cargo.toml`,
  then click **Review deployments → Approve and deploy** in GitHub Actions:
  ```sh
  git tag ios-0.1.0-3 && git push origin ios-0.1.0-3
  ```
- **App Store Review build (sample vault enabled):** in GitHub Actions → **iOS TestFlight** →
  **Run workflow**, pick an `ios-*` (or `v*`) tag in **Use workflow from**, enable **`review_demo`**
  (passes `--features review-demo`), and approve the deployment.
- **`MAC verification failed during PKCS12 import` in CI:** the stored certificate and password
  don't match. Run `bash scripts/release/ios-cert-secrets.sh dist.p12`. It tests the pair with
  `security import` locally, as CI does, and replaces both secrets only if that works.
- **Compliance prompt in TestFlight (`Missing Compliance → Manage`):** until export counsel
  confirms the final public-release classification (Step 4 above), newly uploaded TestFlight builds
  wait on the **Manage** prompt. Technically, Glaze Vault implements **"Standard encryption
  algorithms instead of, or in addition to, using or accessing the encryption within Apple's
  operating system"** (no proprietary algorithms); answering **No** to French App Store
  availability clears TestFlight immediately without uploading an ANSSI declaration to **App
  Encryption Documentation**.

### TestFlight physical-device verification checklist

Before submitting to App Store Review, test these real-device behaviors on a physical iPhone/iPad
(noted in ADRs 27–36 as not testable in the CI simulator):

- [ ] App switcher snapshot cover appears (`GVSnapshotCover`) when swiping away from the app.
- [ ] Background lock triggers after 30s away (`useBackgroundLock`) and keeps any unsaved draft.
- [ ] **Take photo** opens the iOS camera, strips EXIF location, and saves a JPEG <= 2,560 px.
- [ ] **Choose photo…** picks a HEIC photo from Photos and saves a readable JPEG.
- [ ] **Join a vault on this network → Scan the code** scans a desktop host's QR code, shows the
      iOS Local Network prompt, discovers the host via Bonjour, and handles denial cleanly.
- [ ] Printing a recipe, batch sheet, mix record, and recovery sheet saves a readable PDF through
      the iOS Files picker; CSV export saves cleanly too.
- [ ] Safe areas, bottom navigation bar, **More** menu, and keyboard scrolling (`useFieldAboveKeyboard`)
      work cleanly in portrait and landscape without horizontal overflow or input auto-zoom.
- [ ] iCloud backup restore brings back `backups/` and **Restore from a backup on this phone**
      restores the vault.
- [ ] Measure real-device Argon2id unlock latency (target: ~1s or less on target iPhones).

---

## 3. Android: Google Play Console

Glaze Vault's application ID is **`com.glazecalcapp.vault`**, enrolled in **Play App Signing** with
Internal Testing live. The subsections below cover keystore/service-account reference, Play Console
questionnaires, triggering new `android-*` builds, the 12-tester / 14-day Closed Test, and the
physical-device checklist.

### Signing keys and Play service account

1. **Generate the upload keystore** (back it up offline alongside your Tauri updater key — keep the
   offline copy safe; losing it requires a Play Support upload-key reset):

   ```sh
   keytool -genkeypair -v -keystore glaze-vault-upload.jks -alias upload \
     -keyalg RSA -keysize 2048 -validity 10000
   ```

2. In **Google Play Console → All apps → Create app**, create the app (`Glaze Vault`, default
   language **English (United States)**, **App**, **Free**) and accept the declarations. Google
   Play automatically uses **Play App Signing** when you upload your first `.aab` (Google holds the
   production app-signing key and verifies uploads signed by `glaze-vault-upload.jks`).
3. Create a **Google Cloud Service Account** and grant it Play Console release access:
   1. In [Google Cloud Console](https://console.cloud.google.com/), create or select a project,
      open **APIs & Services → Library**, and **Enable** the **Google Play Android Developer API**.
   2. Open **IAM & Admin → Service Accounts → Create service account** (e.g. `glaze-vault-play-ci`),
      skip optional Cloud IAM project roles, open the service account's **Keys** tab → **Add key →
      Create new key → JSON**, and save `play-service-account.json`. Copy its
      `...@...iam.gserviceaccount.com` email address.
   3. In **Google Play Console → Users and permissions → Invite new users** (do Step 2 first so
      `Glaze Vault` exists in the app picker), paste that service account email, add
      **`Glaze Vault`** under **App permissions**, check the **Releases** permissions (**Release to
      production, exclude devices, and use Play App Signing**, **Release apps to testing tracks**,
      and **Manage testing tracks and edit tester lists** — or **Admin** for the app), and click
      **Invite user → Send invite** (service accounts accept immediately; if the Play API caches a
      `403` right after inviting, wait a few minutes or toggle an app permission and save to flush
      Play's auth cache).
4. Make sure the GitHub `release` environment and tag ruleset allow `android-*` tags (safe to
   re-run):

   ```sh
   bash scripts/release/github-setup.sh
   ```

5. Store and locally verify the 5 `ANDROID_*` secrets in the GitHub `release` environment:

   ```sh
   bash scripts/release/set-secrets.sh android glaze-vault-upload.jks play-service-account.json
   ```

   - If you ever rotate or re-upload just the keystore secrets without touching
     `ANDROID_PLAY_SERVICE_ACCOUNT_JSON`:
     ```sh
     bash scripts/release/android-keystore-secrets.sh glaze-vault-upload.jks upload
     ```

### Play Console App content & store listing answers

Complete these under **Policy and programs → App content** and **Grow → Store presence → Main store
listing**:

- **Trader Status (EU/UK DSA):** Declare **Non-trader** (free, MIT-licensed software with no paid
  download, in-app purchases, subscriptions, or ads) so Google Play does **not** publish your
  personal street address or phone number (only your legal name, country, and public developer
  contact email). Use a permanent public contact email you plan to keep.
- **Privacy Policy URL:** `https://github.com/AaronFilson/glaze-vault/blob/main/PRIVACY.md`
- **App Access:**
  - For normal builds: choose **All functionality in my app is available without any access
    restrictions** (or if explaining initial setup, note that Glaze Vault has no accounts or cloud
    servers—tap **Create vault** on the Setup screen to create a local vault on device).
  - If submitting a `--features review-demo` build: choose **All or some functionality in my app is
    restricted** and add instructions to tap **Explore a sample vault** on the Setup screen
    (password if it locks: `glaze demo`).
- **Ads:** **No, my app does not contain ads.**
- **Content Rating (IARC):** Category **Utility, Productivity, Communication, or Other**; answer
  **No** to all violence/sexuality/gambling/user-generated internet content sharing/location
  sharing/digital purchases prompts.
- **Target Audience and Content:** Select **18 and over** only (ceramics formulation and studio
  operations tool; selecting under-18 brackets triggers Families Policy requirements).
- **Data Safety:**
  - Does your app collect or share any of the required user data types? **No.**
  - Is all user data encrypted in transit? **Yes** (TLS 1.3 when syncing with a local LAN host).
- **Advertising ID:** **No** (the app does not include or use `AD_ID`).
- **Government apps / Financial features / Health apps / News apps:** **No** to all four.
- **Store settings & Main store listing:**
  - **App category:** App → **Productivity**
  - **Contact details:** Public developer support email; Website:
    `https://github.com/AaronFilson/glaze-vault`
  - **App name:** `Glaze Vault`
  - **Short description (<= 80 chars):**
    `Encrypted ceramic glaze & clay recipes, UMF chemistry, firing & mix logs.`
  - **App icon (512 × 512):** upload [crates/app/icons/play-512.png](../crates/app/icons/play-512.png)
  - **Feature graphic (1024 × 500):** upload
    [crates/app/icons/play-feature-1024x500.png](../crates/app/icons/play-feature-1024x500.png)
- **Permissions / Device compatibility notes:**
  - `android.hardware.camera.any` and `android.hardware.wifi` are marked `required="false"` and
    Tauri's template `LEANBACK_LAUNCHER` Android TV category is stripped in
    [crates/app/mobile/patch.cjs](../crates/app/mobile/patch.cjs), so phones, tablets, and
    Chromebooks without a camera or Wi-Fi remain eligible without triggering Android TV banner
    checks.
  - `CHANGE_WIFI_MULTICAST_STATE` is used solely for LAN `_glazevault._tcp` discovery while the app
    is in the foreground.
  - `targetSdk` is pinned to **`36`** (Android 16, Google Play's required target API level, with
    `compileSdk = 37`) in [crates/app/mobile/patch.cjs](../crates/app/mobile/patch.cjs) so Android 17
    devices continue allowing LAN `hostd` sync via `INTERNET` without silently dropping local
    packets under API 37's `ACCESS_LOCAL_NETWORK` runtime gate.
  - All 64-bit native `.so` libraries (`arm64-v8a` and `x86_64`) are linked and verified in CI for
    Android 15/16 **16 KB memory page-size alignment** (`PT_LOAD >= 0x4000`).
  - Native debug symbols (`ndk.debugSymbolLevel = "FULL"` with Rust `line-tables-only` DWARF line
    tables) and R8 mapping files are automatically bundled into the `.aab`'s `BUNDLE-METADATA`
    (while `base/lib/*.so` stays stripped for end-user downloads), so Play Console symbolizes Rust,
    C, and Kotlin crash/ANR stack traces out of the box.
  - Note: `FLAG_SECURE` in `MainActivity.kt` protects recipes in the Android recent-apps switcher,
    so Play Console's automated **Pre-launch report** screenshots will appear blank — that is
    expected, not an error.

### Triggering a signed Android Google Play build

[.github/workflows/android-play.yml](../.github/workflows/android-play.yml) builds a signed
universal release `.aab` (`arm64-v8a`, `armeabi-v7a`, `x86_64`) with bundled native debug symbols
(`.so.dbg`), installs Glaze Vault's adaptive + monochrome launcher icons
([crates/app/icons/android-icon.json](../crates/app/icons/android-icon.json)), pins `versionName`
from `package.json` and a monotonic `versionCode` (`MMmmppRRRR`), verifies manifest rules, 16 KB
ELF alignment, and `jarsigner` + upload-keystore `SHA256` signatures, and uploads to Google Play via
[.github/upload-play.cjs](../.github/upload-play.cjs):

1. **One-time first `.aab` manual upload (Play App Signing bootstrap — *completed for
   `com.glazecalcapp.vault` with `android-0.1.0-1`; kept for reference*):**
   Google Play's Developer Publishing API returns `404 Package not found` until the **very first**
   signed `.aab` for `com.glazecalcapp.vault` has been uploaded once by hand in the Play Console UI:
   - Push `git tag android-0.1.0-1 && git push origin android-0.1.0-1`:
     - Either cancel that auto-triggered run before approving and use **Actions → Android Google Play
       → Run workflow** on `android-0.1.0-1` with **`upload_play` unchecked** (which automatically
       saves the signed `.aab` artifact and finishes green), **or** simply approve the
       `android-0.1.0-1` run (the Play API step will exit with `404`, and the workflow automatically
       saves the signed `.aab` artifact on failure so you do not have to rebuild).
   - Download `glaze-vault-0.1.0-...-signed-aab` from the run's **Artifacts**, open **Play Console →
     Testing → Internal testing → Create new release**, upload that `.aab` (enrolling in Play App
     Signing), and save/roll out to internal testers.
2. **Normal Internal Testing build (every build after the first):**
   Push an `android-<version>-<n>` tag matching `package.json` / `Cargo.toml`, then click
   **Review deployments → Approve and deploy** in GitHub Actions:
   ```sh
   git tag android-0.1.0-2 && git push origin android-0.1.0-2
   ```
   (While the Play Console app is still in initial `Draft` status before all store questionnaires
   are finished, `upload-play.cjs` automatically falls back from `completed` to a `draft` release on
   the track so the upload still succeeds.)
3. **Closed Testing (`alpha`) or Store Review (`review_demo`) build:**
   In GitHub Actions → **Android Google Play** → **Run workflow**, pick an `android-*` (or `v*`) tag
   in **Use workflow from**, set **`track`** to `alpha` (Closed testing) or check **`review_demo`**
   (only for Play Review sample-vault builds, never for customer releases), and approve the
   deployment.

### Running the 12-tester / 14-day closed test (Individual accounts)

Because your Play Console account is an Individual / Personal account:

1. Upload or promote a signed `.aab` (without `review_demo`) to the **Closed testing (`alpha`)**
   track in Play Console, configure a tester email list or Google Group, and submit the closed track
   for review (Google typically reviews initial closed-track setup in 1–3 days).
2. **Recruit 15–18 real testers** (not 12!) with real Android phones. The rule requires **12 testers
   opted in continuously for 14 consecutive days**; if you start with 12 and one person uninstalls or
   leaves on day 9, the 14-day clock resets.
3. Once the closed-testing track review is approved, send testers the **Join on Android / Join on the
   web** opt-in link and ask them to:
   - Opt in via the Play Store link,
   - Install Glaze Vault on a real Android device,
   - Open it and try creating a vault / recipe / firing photo / backup a few times across the 14-day
     window (Google checks engagement, not just opt-in emails), and
   - Leave it installed until Production access is approved.
4. After 14 continuous days, click **Apply for production** in the Play Console dashboard and answer
   the short questionnaire about how you recruited testers, gathered feedback, and verified readiness.

### Android physical-device verification checklist

- [ ] Recent-apps switcher hides screen contents (`FLAG_SECURE`).
- [ ] Home-screen launcher icon shows the Glaze Vault jar (including Android 13+ themed monochrome
      icons if enabled).
- [ ] **Take photo** opens the Android camera; **Choose photo…** picks a gallery photo; both resize
      and save cleanly.
- [ ] **Back up now…**, **Restore from a backup → Choose backup file…**, **Import**, CSV export,
      and PDF print save/read cleanly through Android `content://` Storage Access Framework URIs.
- [ ] Joining a studio host via QR scan + Wi-Fi multicast discovery works on a real LAN.
- [ ] Auto Backup size cap (24 MB) falls back to `-no-photos` backup and warns in Settings as
      designed ([ADR 28](adr/0028-a-phones-own-vault.md)).

---

## 4. Store assets & review-build command

Prepare these before submitting either store listing:

- **App icons:**
  - **Google Play Console (512 × 512 full-bleed PNG):** ready at
    [crates/app/icons/play-512.png](../crates/app/icons/play-512.png) (Android adaptive + monochrome
    launcher mipmaps are generated automatically from
    [crates/app/icons/android-icon.json](../crates/app/icons/android-icon.json) during
    `node crates/app/mobile/patch.cjs android`).
  - **App Store Connect (1024 × 1024 opaque PNG, no alpha):** ready at
    [crates/app/icons/ios-1024.png](../crates/app/icons/ios-1024.png) (full-bleed vector source in
    [crates/app/icons/ios-source.svg](../crates/app/icons/ios-source.svg), bundled automatically into
    iOS builds by [crates/app/mobile/patch.cjs](../crates/app/mobile/patch.cjs)).
- **Feature graphic (Google Play, 1024 × 500 PNG):** ready at
  [crates/app/icons/play-feature-1024x500.png](../crates/app/icons/play-feature-1024x500.png)
  (vector source in [crates/app/icons/play-feature-source.svg](../crates/app/icons/play-feature-source.svg)).
- **Screenshots:** `npm run store:screenshots` takes every set from the preview page
  (`ui/preview/`, the app's screens with sample records) in the installed Google Chrome, and
  writes them to `store-screenshots/` (not committed); `-- --only iphone` takes one set. Run it
  again after the screens change.
  - `iphone/`: 1320 × 2868, App Store Connect's iPhone 6.9" display. `ipad/`: 2752 × 2064,
    its iPad 13" display, in landscape. Six of each: a recipe, its unity formula against a limit
    set, the recipe list, a test bar's results, a mix record and the lock screen on an iPhone; a
    recipe with its limits, a clay body, a vitrification chart, a line blend, a team's batch sheet
    and the lock screen on an iPad.
  - `android-phone/`: 1080 × 1920 (9:16) for Play's phone screenshots. `android-tablet/`:
    2560 × 1440 (16:9), which fits both Play's 7" and 10" tablet slots.
  - Chrome draws them, not the phones' webviews, so the fonts are this computer's (San Francisco
    and New York on a Mac, also in the Android sets) and nothing shows a status bar. Android
    hardware cannot take them anyway: `FLAG_SECURE` blocks screenshots there.
- **Building a store-review binary with sample vault enabled:**
  Trigger [.github/workflows/ios-testflight.yml](../.github/workflows/ios-testflight.yml) or
  [.github/workflows/android-play.yml](../.github/workflows/android-play.yml) manually with
  **`review_demo: true`**. Locally, pass `--features review-demo` to `tauri ios build` /
  `tauri android build` (never pass `review-demo` in normal customer builds).
