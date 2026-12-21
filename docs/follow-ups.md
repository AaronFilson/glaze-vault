# Follow-ups

Work decided on but not done yet, with the reason it waits.

## Waiting on something

- **Export classification** ([ADR 3](adr/0003-encryption-and-keys.md)): confirm with export
  counsel before the first customer release.
- **Signing and app store releases** ([docs/releasing.md](releasing.md),
  [docs/mobile-releasing.md](mobile-releasing.md)): the Tauri updater key, Apple Developer Program
  and Google Play Console accounts, App Store Connect and Play Console app records (with Play App
  Signing), and signed `0.1.0` builds in **iOS TestFlight** and **Google Play Internal Testing**
  are live; still needed are macOS Developer ID + notarization secrets, Azure Artifact Signing for
  Windows, the 12-tester / 14-day Google Play closed test, store listing screenshots, and final
  privacy/export compliance sign-off ([phase 3 stage 9](plans/phase-3-mobile.md#7-staged-delivery)).

## Next for one person ([ADR 6](adr/0006-one-person-first.md))

- **Glazecalc's recipe tools** ([the plan](plans/recipe-tools.md), [ADR 41](adr/0041-recipe-tools-from-the-core.md),
  Aaron's answers of 2026-12-16): all six stages, in order. What needs a look (materials no longer
  made, lead and barium, the stated cone, batch sheets behind or with lead), swapping materials in
  one recipe and across the vault in one step, matching from what is on hand (a new kind of
  record), replacing lead, and a recipe from a formula. All six are built: what needs a look,
  with each recipe in the list saying why; swapping in one recipe, bodies included and raw lead
  offered its frit, labelled; and swapping across the vault in one save, with **Not fired since its
  materials changed**; matching a recipe with what is on hand, from an On hand list kept per
  collection (a new kind of record, schema 15); and replacing lead, rebuilt or on a frit's base, with
  where the materials are bought asked each time; and a new recipe from a formula, from the
  materials on hand or every material sold where the works buys, its notes naming the formula.
- More import formats ([ADR 10](adr/0010-importing.md)): Digitalfire's material XML (MDT) once a
  real file is at hand to check against, and Glazy's YAML dumps.

## Teams ([ADR 12](adr/0012-teams-on-one-computer.md))

- Phase 2, the LAN host and replicas: [the plan](plans/phase-2-lan-host.md), with every default in
  its section 8 accepted. Stages 1 to 8 are built: key epochs, the change log, tombstones and
  forks ([ADR 17](adr/0017-key-epochs-change-log.md)); the directory as events and shared access
  checks ([ADR 18](adr/0018-directory-events.md)); and signed revisions, key certificates and the
  audit log ([ADR 19](adr/0019-signatures-and-audit-log.md)); and the sync core, a blind host and
  replicas tested without a network ([ADR 20](adr/0020-sync-core.md)); and the transport, pairing
  and `hostd` in the foreground ([ADR 21](adr/0021-transport-and-pairing.md)); and host mode in the
  app ([ADR 22](adr/0022-host-mode.md)); and client mode: joining, the background sync, checkouts
  and photos in pieces ([ADR 23](adr/0023-client-mode.md)); and offline limits, revoking computers
  and the host's backups ([ADR 24](adr/0024-offline-limits-and-revocation.md)). Phase 2 is built.
- Left after stage 8 ([ADR 25](adr/0025-host-backups-from-the-app.md) built the rest): the LAN
  update mirror (ADR 5, after stage 8 in the plan), which needs signed updates first; making someone an
  admin or taking it away from a computer without their key file entry (from the host computer
  for now).
- From the review of 2026-10-29, the rest fixed since: changes to people, roles and collections
  (`network::with_host` in the app) still hold the vault while they wait on the host, since they
  hold the directory there and sync the change at once; other network commands no longer do.
- Left from the transport and host mode (the host key is certified since
  [ADR 34](adr/0034-certified-host-keys.md), and hostd hardened and MSI updates handled since
  [ADR 38](adr/0038-hardening-hostd.md)): trying the Windows service and updates on a real
  install, and an MSI upgrade from an older version; `SMAppService` once macOS 12 support is
  dropped; a new host key when a host moves ([ADR 37](adr/0037-moving-the-host.md) carries the
  old one), which needs computers to take a new certified pin and the old key retired.
- Left from the sync core: the host keeping and signing the audit log (the computers' logs stay
  on them for now); a new organization recovery sheet or key reaching every computer's key file.

## Clay bodies

The ranked list at the end of
[clay body formulation](research/clay-body-formulation.md#12-what-this-means-for-glaze-vault)
is built, along with the mix log's export and printed record. Clay-body chemistry, vitrification,
body makeup, slip specific-gravity water calculations, side-by-side material comparison, and
primary-TDS clay data sheets now live in `@glazecalc/core` (`0.2.1`) and `@glazecalc/catalog`
(`0.2.0`), supporting zero-flux bodies, slips and triaxial blends end to end.

## Phones and tablets ([phase 3 plan](plans/phase-3-mobile.md))

- **Biometric unlock** (Face ID / fingerprint, [phase 3 question 3](plans/phase-3-mobile.md#8-open-questions-for-aaron)):
  deferred out of phase 3; needs its own ADR if customers ask for it, because holding a key in
  the Keychain/Keystore changes what a stolen, unlocked phone gives away.
- **Native share sheet and print controller** ([ADR 33](adr/0033-getting-things-out-on-a-phone.md)):
  currently phones save PDFs and exports through the system file picker; a direct share sheet or
  native print controller can be added once tried on physical phones.
- **Android 17 (`targetSdk = 37`) `ACCESS_LOCAL_NETWORK` prompt:** Android builds currently pin
  `targetSdk = 36` (Android 16) in `crates/app/mobile/patch.cjs` so LAN `hostd` sync and multicast
  discovery remain implicitly allowed under `INTERNET`; before Google Play requires `targetSdk = 37`
  (late 2027), add an explicit `ACCESS_LOCAL_NETWORK` runtime permission request when joining or
  syncing with a LAN host on Android 17+.

## Engineering

- Nobody has installed the app on Windows or Linux by hand yet: CI installs each installer and
  runs its self-test (ADR 35), but no one has used an installed copy there. The first real
  release also tests the updater end to end.
- **Physical mobile device checks:** CI tests Android (API 34 emulator) and iOS (simulator) end
  to end, and `0.1.0` builds are now in **iOS TestFlight** and **Google Play Internal Testing**
  (initial Android hardware testing already caught and fixed raw-bytes `postMessage` IPC for PDFs
  and firing photos plus cloud SAF write mode fallback); remaining physical iPhone/iPad and Android
  hardware checks cover camera/HEIC capture, QR scanning, `FLAG_SECURE` / `SnapshotCover`, iOS
  Local Network prompt + Bonjour, `content://` picker restore/import/export, iCloud/Auto Backup
  restore, and real-device Argon2id unlock latency
  ([mobile release checklist](mobile-releasing.md#testflight-physical-device-verification-checklist)).
- Each installer is installed and opens and unlocks a vault on CI
  ([ADR 35](adr/0035-installer-smoke-test.md)); the rpm is not tried, and nothing tests a signed
  installer or the updater yet.
