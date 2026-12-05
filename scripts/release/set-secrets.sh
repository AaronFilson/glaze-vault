#!/usr/bin/env bash
# Puts signing secrets into the GitHub `release` environment straight from files and prompts,
# so they never pass through the clipboard or shell history (docs/releasing.md). Run it yourself:
#   bash scripts/release/set-secrets.sh updater                       # the Tauri updater key
#   bash scripts/release/set-secrets.sh apple certificate.p12         # macOS Developer ID & notarization
#   bash scripts/release/set-secrets.sh azure                         # Windows Azure Artifact Signing
#   bash scripts/release/set-secrets.sh ios key.p8 dist.p12 app.mobileprovision
#   bash scripts/release/set-secrets.sh android upload.jks service-account.json
#   bash scripts/release/set-secrets.sh list                          # names set so far (values are never shown)
# GitHub secrets cannot be read back, by you or anyone: keep your own offline copy of each key.
set -euo pipefail
# gh: $GH if given, else gh on the PATH, else the copy in ~/gh_*/bin. A stale GITHUB_TOKEN in the
# environment would override gh's own login, so it is dropped.
unset GITHUB_TOKEN
gh=${GH:-$(command -v gh || ls -d "$HOME"/gh_*/bin/gh 2>/dev/null | tail -1 || true)}
[ -n "$gh" ] && [ -x "${gh%% *}" -o -n "$(command -v "${gh%% *}")" ] || { echo "Can't find gh: install it or run with GH=/path/to/gh" >&2; exit 1; }
$gh auth status >/dev/null 2>&1 || { echo "gh isn't logged in: run '$gh auth login' first" >&2; exit 1; }
repo=${REPO:-AaronFilson/glaze-vault}
put() { $gh secret set "$1" --repo "$repo" --env release; }       # value from stdin
var() { $gh variable set "$1" --repo "$repo" --env release --body "$2"; }
ask() { local v; read -r -s -p "$1: " v; echo >&2; printf '%s' "$v"; }
askv() { local v; read -r -p "$1: " v; printf '%s' "$v"; }

case "${1:-}" in
  updater)
    key=${2:-$HOME/.tauri/glaze-vault.key}
    [ -f "$key" ] || { echo "No key at $key: run 'npx tauri signer generate -w $key' first" >&2; exit 1; }
    put TAURI_SIGNING_PRIVATE_KEY < "$key"
    ask "The updater key's password" | put TAURI_SIGNING_PRIVATE_KEY_PASSWORD
    echo "Public key for crates/app/tauri.conf.json plugins.updater.pubkey:"
    cat "$key.pub"; echo ;;
  apple)
    p12=${2:?give the .p12 file: set-secrets.sh apple certificate.p12}
    [ -f "$p12" ] || { echo "No certificate at $p12" >&2; exit 1; }
    openssl base64 -A -in "$p12" | put APPLE_CERTIFICATE
    ask "The .p12 password" | put APPLE_CERTIFICATE_PASSWORD
    askv "Signing identity, as Keychain shows it (Developer ID Application: Name (TEAMID))" | put APPLE_SIGNING_IDENTITY
    askv "Apple Account email" | put APPLE_ID
    ask "App-specific password" | put APPLE_PASSWORD
    askv "Team ID (10 characters)" | put APPLE_TEAM_ID
    echo "Now delete $p12 from this disk (keep the offline copy)." ;;
  azure)
    askv "AZURE_CLIENT_ID (app registration)" | put AZURE_CLIENT_ID
    ask "AZURE_CLIENT_SECRET" | put AZURE_CLIENT_SECRET
    askv "AZURE_TENANT_ID" | put AZURE_TENANT_ID
    var AZURE_SIGNING_ENDPOINT "$(askv 'Signing endpoint, such as https://eus.codesigning.azure.net')"
    var AZURE_SIGNING_ACCOUNT "$(askv 'Signing account name')"
    var AZURE_SIGNING_PROFILE "$(askv 'Certificate profile name')" ;;
  ios)
    p8=${2:?give the App Store Connect API key .p8: set-secrets.sh ios key.p8 dist.p12 app.mobileprovision}
    p12=${3:?give the Apple Distribution .p12: set-secrets.sh ios key.p8 dist.p12 app.mobileprovision}
    profile=${4:?give the App Store .mobileprovision: set-secrets.sh ios key.p8 dist.p12 app.mobileprovision}
    for f in "$p8" "$p12" "$profile"; do
      [ -f "$f" ] || { echo "No file at $f" >&2; exit 1; }
    done
    # The Key ID is in the .p8's name (AuthKey_<KeyID>.p8), so it is taken from there.
    key_id=$(basename "$p8" | sed -n 's/^AuthKey_\([A-Z0-9]\{10\}\)\.p8$/\1/p')
    [ -n "$key_id" ] || key_id=$(askv "App Store Connect API Key ID (10 characters)")
    [[ "$key_id" =~ ^[A-Z0-9]{10}$ ]] || { echo "Not a Key ID: $key_id" >&2; exit 1; }
    issuer=$(askv "App Store Connect Issuer ID (a UUID)")
    [[ "$issuer" =~ ^[0-9a-fA-F-]{36}$ ]] || { echo "Not an Issuer ID: $issuer" >&2; exit 1; }
    openssl base64 -A -in "$p8" | put IOS_APP_STORE_CONNECT_API_KEY_BASE64
    printf '%s' "$key_id" | put IOS_APP_STORE_CONNECT_KEY_ID
    printf '%s' "$issuer" | put IOS_APP_STORE_CONNECT_ISSUER_ID
    openssl base64 -A -in "$p12" | put IOS_DISTRIBUTION_CERTIFICATE_BASE64
    ask "The .p12 password" | put IOS_DISTRIBUTION_CERTIFICATE_PASSWORD
    openssl base64 -A -in "$profile" | put IOS_PROVISIONING_PROFILE_BASE64
    echo "Now delete $p8, $p12, and $profile from this working disk (keep your offline copies)." ;;
  android)
    keystore=${2:?give the upload keystore .jks: set-secrets.sh android upload.jks service-account.json}
    sa=${3:?give the Google Play service account JSON: set-secrets.sh android upload.jks service-account.json}
    for f in "$keystore" "$sa"; do
      [ -f "$f" ] || { echo "No file at $f" >&2; exit 1; }
    done
    openssl base64 -A -in "$keystore" | put ANDROID_KEYSTORE_BASE64
    ask "Upload keystore password" | put ANDROID_KEYSTORE_PASSWORD
    askv "Upload key alias (e.g. upload)" | put ANDROID_KEY_ALIAS
    ask "Upload key password" | put ANDROID_KEY_PASSWORD
    put ANDROID_PLAY_SERVICE_ACCOUNT_JSON < "$sa"
    echo "Keep your offline backup of $keystore safe; delete $sa from this disk if unneeded." ;;
  list)
    echo "Secrets:"; $gh secret list --repo "$repo" --env release
    echo "Variables:"; $gh variable list --repo "$repo" --env release ;;
  *) sed -n '2,9p' "$0"; exit 1 ;;
esac
