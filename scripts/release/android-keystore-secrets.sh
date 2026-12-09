#!/usr/bin/env bash
# Checks an Android upload keystore (.jks / .keystore), its store password, key alias, and key
# password locally with `keytool` (and `jarsigner` if available) before uploading all four
# `ANDROID_KEY*` secrets into the GitHub `release` environment from that same file and prompt.
#   bash scripts/release/android-keystore-secrets.sh path/to/glaze-vault-upload.jks [alias]
# Touches only ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, and
# ANDROID_KEY_PASSWORD (leaves ANDROID_PLAY_SERVICE_ACCOUNT_JSON untouched).
# See docs/mobile-releasing.md.
set -euo pipefail

keystore=${1:?give the Android upload keystore: android-keystore-secrets.sh glaze-vault-upload.jks [alias]}
[ -f "$keystore" ] || { echo "No keystore at $keystore" >&2; exit 1; }
alias_name=${2:-}

unset GITHUB_TOKEN
gh=${GH:-$(command -v gh 2>/dev/null || ls -d "$HOME"/gh_*/bin/gh 2>/dev/null | tail -1 || true)}
[ -n "$gh" ] && { [ -x "$gh" ] || command -v "$gh" >/dev/null 2>&1; } || { echo "Can't find gh: install it or run with GH=/path/to/gh" >&2; exit 1; }
"$gh" auth status >/dev/null 2>&1 || { echo "gh isn't logged in: run '\"$gh\" auth login' first" >&2; exit 1; }
command -v keytool >/dev/null 2>&1 || { echo "Can't find keytool: install a Java JDK first" >&2; exit 1; }
repo=${REPO:-AaronFilson/glaze-vault}

if [ -z "$alias_name" ]; then
  IFS= read -r -p "Upload key alias [upload]: " alias_name
  alias_name=${alias_name%$'\r'}
  alias_name=${alias_name:-upload}
fi
IFS= read -r -s -p "Store password for $(basename "$keystore"): " ks_pass
ks_pass=${ks_pass%$'\r'}
echo
IFS= read -r -s -p "Key password for '$alias_name' (press Enter if same as store password): " key_pass
key_pass=${key_pass%$'\r'}
echo
[ -n "$key_pass" ] || key_pass="$ks_pass"

echo "1/3 Checking keystore password and alias '$alias_name' with keytool..."
entry_info=$(GV_KS_PASS="$ks_pass" keytool -list -v -keystore "$keystore" -storepass:env GV_KS_PASS -alias "$alias_name")
echo "$entry_info" | grep -q "PrivateKeyEntry" || {
  echo "Alias '$alias_name' in $keystore is not a PrivateKeyEntry: nothing was uploaded." >&2
  exit 1
}

echo "2/3 Verifying private-key password for '$alias_name' with keytool..."
tmp_dir=$(mktemp -d /tmp/gv-ks-check.XXXXXX)
cleanup() { rm -rf "$tmp_dir"; }
trap cleanup EXIT
GV_KS_PASS="$ks_pass" GV_KEY_PASS="$key_pass" keytool -importkeystore \
  -srckeystore "$keystore" -srcstorepass:env GV_KS_PASS -srckeypass:env GV_KEY_PASS -srcalias "$alias_name" \
  -destkeystore "$tmp_dir/probe.p12" -deststoretype PKCS12 \
  -deststorepass throwaway123 -destkeypass throwaway123 -noprompt >/dev/null

echo "3/3 Keystore OK: replacing ANDROID_KEY* secrets in the '$repo' release environment..."
openssl base64 -A -in "$keystore" | "$gh" secret set ANDROID_KEYSTORE_BASE64 --repo "$repo" --env release
printf '%s' "$ks_pass" | "$gh" secret set ANDROID_KEYSTORE_PASSWORD --repo "$repo" --env release
printf '%s' "$alias_name" | "$gh" secret set ANDROID_KEY_ALIAS --repo "$repo" --env release
printf '%s' "$key_pass" | "$gh" secret set ANDROID_KEY_PASSWORD --repo "$repo" --env release
unset ks_pass key_pass

echo "Done. Keep your offline backup of $keystore safe."
