# Mobile developer sign-up and store release

How to sign up for Apple and Google developer accounts **today**, what waits on approvals or
counsel, and how Glaze Vault ships to TestFlight, the App Store, and Google Play. Desktop signing
and `.dmg`/`.msi`/`.exe`/`.deb`/`.rpm` releases live in [docs/releasing.md](releasing.md).

---

## 1. What to do today (start these in parallel)

Store identity checks and closed-testing clocks take days to weeks. Doing these four items today
starts every wait timer at once:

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
> requires Trader status.) Start lining up 15–18 Android testers today for the 14-day closed test.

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

## 2. iOS: App Store Connect & TestFlight (once Apple approves)

Glaze Vault's bundle identifier is **`com.glazecalcapp.vault`** ([crates/app/tauri.conf.json](../crates/app/tauri.conf.json)).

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
  git tag ios-0.1.0-1 && git push origin ios-0.1.0-1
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

## 3. Android: Google Play Console (once Google verifies your identity)

Glaze Vault's application ID is **`com.glazecalcapp.vault`**.

### Signing keys and Play service account

1. **Generate the upload keystore** (back it up offline alongside your Tauri updater key — keep the
   offline copy safe; losing it requires a Play Support upload-key reset):

   ```sh
   keytool -genkeypair -v -keystore glaze-vault-upload.jks -alias upload \
     -keyalg RSA -keysize 2048 -validity 10000
   ```

2. In **Google Play Console**, create the app (`Glaze Vault`, default language English, App, Free)
   and enroll in **Play App Signing** (recommended: Google holds the app signing key and you sign
   `.aab` uploads with `glaze-vault-upload.jks`).
3. Create a **Google Cloud Service Account** linked to your Play Console (**Setup → API access** or
   Google Cloud IAM → Service Accounts → JSON key) with **Release Manager** permission for CI
   uploads to the Internal Testing track.
4. Store the secrets in the GitHub `release` environment:

   ```sh
   bash scripts/release/set-secrets.sh android glaze-vault-upload.jks play-service-account.json
   ```

### Play Console declarations

- **Trader Status (EU/UK DSA):** New Play Console accounts must submit this declaration
  immediately. Because Glaze Vault is completely free with no in-app purchases, subscriptions, or
  ads, declare **Non-trader** so Google Play does **not** publish your personal street address or
  phone number (only your legal name, country, public developer contact email, and a standard
  EU/UK notice that consumer trader rights do not apply). Use a permanent public contact email you
  plan to keep.
- **Privacy Policy URL:** `https://github.com/AaronFilson/glaze-vault/blob/main/PRIVACY.md`
- **Data Safety:**
  - Does your app collect or share any of the required user data types? **No.**
  - Is all user data encrypted in transit? **Yes** (TLS 1.3 when syncing with a local host).
- **App Access:** If submitting a build with `--features review-demo`, provide instructions for
  tapping **Explore a sample vault** (or creating a standalone vault — no login server exists).
- **Permissions / Device compatibility:**
  - `android.hardware.camera.any` and `android.hardware.wifi` are marked `required="false"` in
    [crates/app/mobile/patch.cjs](../crates/app/mobile/patch.cjs), so tablets/Chromebooks without a
    camera or Wi-Fi remain eligible.
  - `CHANGE_WIFI_MULTICAST_STATE` is used solely for LAN `_glazevault._tcp` discovery while the app
    is in the foreground.
  - Note: `FLAG_SECURE` in `MainActivity.kt` protects recipes in the Android recent-apps switcher,
    which also means Play Console's automated **Pre-launch report** screenshots will appear blank —
    that is expected, not an error.

### Running the 12-tester / 14-day closed test (Individual accounts only)

If your Play Console account is a Personal account created after November 13, 2023:

1. Build a signed Android App Bundle (`.aab`) and upload it to a **Closed testing** track in Play
   Console (using a Google Group or email list).
2. **Recruit 15–18 real testers** (not 12!) with real Android phones. The rule requires **12 testers
   opted in continuously for 14 consecutive days**; if you start with 12 and one person uninstalls or
   leaves on day 9, the 14-day clock resets.
3. Ask testers to:
   - Opt in via the Play Store web/app link,
   - Install the app on a real Android device,
   - Actually open it and try creating a vault / recipe / firing photo / backup a few times across
     the 14-day window (Google checks engagement, not just opt-in emails), and
   - Leave it installed until Production access is approved.
4. After 14 continuous days, click **Apply for production** in the Play Console dashboard and answer
   the short questionnaire about your closed test and app readiness.

### Android physical-device verification checklist

- [ ] Recent-apps switcher hides screen contents (`FLAG_SECURE`).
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

- **App icon:** 512 × 512 PNG for Play Console ([crates/app/icons/icon.png](../crates/app/icons/icon.png));
  1024 × 1024 opaque PNG (no alpha) for App Store Connect is ready at
  [crates/app/icons/ios-1024.png](../crates/app/icons/ios-1024.png) (full-bleed vector source in
  [crates/app/icons/ios-source.svg](../crates/app/icons/ios-source.svg), bundled automatically into
  iOS builds by [crates/app/mobile/patch.cjs](../crates/app/mobile/patch.cjs)).
- **Feature graphic (Google Play):** 1024 × 500 PNG/JPEG.
- **Screenshots:**
  - iPhone 6.9" / 6.7" (1320 × 2868 or 1290 × 2796) and iPad 13" (2064 × 2752 or 2048 × 2732)
  - Android phone (1080 × 1920+) and 7"/10" tablet screenshots
- **Building a store-review binary with sample vault enabled:**
  For iOS, trigger [.github/workflows/ios-testflight.yml](../.github/workflows/ios-testflight.yml)
  manually with **`review_demo: true`**. Locally (or for Android), pass `--features review-demo`
  to `tauri ios build` / `tauri android build` (never pass `review-demo` in normal customer builds).
