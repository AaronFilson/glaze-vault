# Privacy Policy — Glaze Vault

**Effective date:** 2026-11-29  
**Developer:** Aaron Filson  
**Repository & support:** <https://github.com/AaronFilson/glaze-vault>

Glaze Vault is built so your studio's glaze recipes, clay bodies, test results, and notes stay on your own devices.

## Data we collect

**None.** Glaze Vault has no accounts, no analytics, no crash-reporting SDKs, no advertising, and no developer-operated servers. The developer does not receive, read, or have access to any data you create in the app.

## Where your data is stored

- **On your device:** Vault data (`vault.db` and `vault.keys`) is stored locally in the app's private storage and encrypted on disk with SQLCipher (AES-256), XChaCha20-Poly1305, HPKE, and Argon2id under your password and recovery key.
- **Phone system backups (optional, off for studio replicas):** When you create a standalone vault on iPhone, iPad, or Android, Glaze Vault excludes the live vault database from system backups and—when **Back up with this phone's backup** is enabled (on by default)—places finished encrypted `.gvbackup` files in the app's `backups` folder so iCloud Backup or Android Auto Backup can retain them. Those backups remain encrypted under your password and recovery key. You can turn this off at any time in **Settings**.
- **Your own LAN host (optional):** If you join a shared vault on your local network, encrypted records and photos sync directly over TLS 1.3 between your device and the host computer (`hostd`) on your local network. Nothing is sent over the internet.

## Permissions the app may request

- **Camera:** Used only on your device when you scan an admin's pairing QR code to join a studio vault, or when you choose **Take photo** in the firing log to photograph test tiles. Photos are stripped of EXIF location and camera metadata before saving.
- **Local network / Wi-Fi discovery:** Used only to find and connect to a Glaze Vault host computer on your own local network.
- **Files / storage picker:** Used only when you explicitly choose to import a file, save a PDF or export, or restore/save a backup.

## Children's privacy

Glaze Vault is a ceramics formulation and studio record-keeping tool not directed at children under 13, and collects no personal information from anyone.

## Changes and contact

Updates to this policy are published in the project repository at <https://github.com/AaronFilson/glaze-vault/blob/main/PRIVACY.md>. For questions or support, open an issue at <https://github.com/AaronFilson/glaze-vault/issues>.
