#!/usr/bin/env bash
# Checks an Apple Distribution .p12 and its password the way CI does (`security import` into a
# throwaway keychain), and only if that works, puts both into the GitHub `release` environment
# from that same file and that same typed password, so the pair cannot mismatch.
#   bash scripts/release/ios-cert-secrets.sh path/to/dist.p12
# Touches only IOS_DISTRIBUTION_CERTIFICATE_BASE64 and IOS_DISTRIBUTION_CERTIFICATE_PASSWORD.
# Use it when the iOS TestFlight run fails with "MAC verification failed during PKCS12 import",
# or after re-exporting the certificate (it expires 2027-12-01). See docs/mobile-releasing.md.
set -euo pipefail

p12=${1:?give the Apple Distribution .p12: ios-cert-secrets.sh dist.p12}
[ -f "$p12" ] || { echo "No .p12 at $p12" >&2; exit 1; }

# gh: as in set-secrets.sh. A stale GITHUB_TOKEN would override gh's own login, so it is dropped.
unset GITHUB_TOKEN
gh=${GH:-$(command -v gh 2>/dev/null || ls -d "$HOME"/gh_*/bin/gh 2>/dev/null | tail -1 || true)}
[ -n "$gh" ] && { [ -x "$gh" ] || command -v "$gh" >/dev/null 2>&1; } || { echo "Can't find gh: install it or run with GH=/path/to/gh" >&2; exit 1; }
"$gh" auth status >/dev/null 2>&1 || { echo "gh isn't logged in: run '\"$gh\" auth login' first" >&2; exit 1; }
repo=${REPO:-AaronFilson/glaze-vault}

keychain=$(mktemp -u /tmp/gv-cert-check.XXXXXX).keychain-db
cleanup() { security delete-keychain "$keychain" 2>/dev/null || true; }
trap cleanup EXIT

IFS= read -r -s -p "Password for $(basename "$p12"): " password
echo
echo "Password length: ${#password}"

echo "1/3 Importing into a throwaway keychain, as CI does..."
security create-keychain -p throwaway "$keychain"
security import "$p12" -k "$keychain" -P "$password" -A -T /usr/bin/codesign -T /usr/bin/security

# An identity is listed only when the .p12 holds both the certificate and its private key. It
# counts as "valid" only if this Mac also trusts the chain, which needs Apple's WWDR G3
# intermediate (installed with Xcode; CI's runners have it). So the pair is required here, and
# trust is only reported.
echo "2/3 Checking the certificate and private key are paired..."
identities=$(security find-identity -p codesigning "$keychain")
echo "$identities"
echo "$identities" | grep -q '"Apple Distribution: ' || {
  echo "No 'Apple Distribution' certificate + private key pair in $p12: nothing was uploaded." >&2
  exit 1
}
if ! security find-identity -v -p codesigning "$keychain" | grep -q '"Apple Distribution: '; then
  echo "Note: this Mac doesn't trust the identity (likely no Apple WWDR G3 intermediate here)."
  echo "      That's local only: CI's macOS runners have it."
fi

echo "3/3 Import OK: replacing both secrets in the '$repo' release environment..."
printf '%s' "$password" | "$gh" secret set IOS_DISTRIBUTION_CERTIFICATE_PASSWORD --repo "$repo" --env release
openssl base64 -A -in "$p12" | "$gh" secret set IOS_DISTRIBUTION_CERTIFICATE_BASE64 --repo "$repo" --env release
unset password

echo "Done. Re-run the failed iOS TestFlight run in GitHub Actions and approve the deployment."
