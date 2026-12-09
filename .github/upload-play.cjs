// Uploads a signed Android App Bundle (.aab) to Google Play via the Android Publisher REST API v3
// using Node's built-in crypto and fetch (no third-party GitHub Actions touching release secrets).
// Environment variables:
//   ANDROID_PLAY_SERVICE_ACCOUNT_JSON  Google Cloud service-account key JSON
//   AAB_PATH                           Path to the signed .aab file
//   PACKAGE_NAME                       Application ID (default: com.glazecalcapp.vault)
//   PLAY_TRACK                         internal (default) | alpha | beta | production
//   PLAY_RELEASE_STATUS                auto (default) | completed | draft
//   APP_VERSION                        Expected marketing versionName (e.g. 0.1.0)
//   VERSION_CODE                       Expected integer versionCode (e.g. 1000001)
const crypto = require('node:crypto');
const fs = require('node:fs');

function fail(msg) {
  console.error(`::error::${msg}`);
  process.exit(1);
}

function base64Url(input) {
  return Buffer.from(input).toString('base64url');
}

function parseServiceAccount() {
  const raw = process.env.ANDROID_PLAY_SERVICE_ACCOUNT_JSON;
  if (!raw) fail('Missing ANDROID_PLAY_SERVICE_ACCOUNT_JSON in environment.');
  let sa;
  try {
    sa = JSON.parse(raw);
  } catch (err) {
    fail(`ANDROID_PLAY_SERVICE_ACCOUNT_JSON is not valid JSON: ${err.message}`);
  }
  if (sa.type !== 'service_account' || !sa.client_email || !sa.private_key) {
    fail('ANDROID_PLAY_SERVICE_ACCOUNT_JSON must be a Google Cloud service_account key with client_email and private_key.');
  }
  return sa;
}

async function fetchAccessToken(sa) {
  const tokenUri = process.env.PLAY_OAUTH_URL || sa.token_uri || 'https://oauth2.googleapis.com/token';
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: tokenUri,
      iat: now,
      exp: now + 3600,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(unsigned), sa.private_key).toString('base64url');
  const assertion = `${unsigned}.${signature}`;

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    fail(`OAuth token exchange failed (${res.status}) for ${sa.client_email}: ${text}`);
  }
  const data = JSON.parse(text);
  if (!data.access_token) fail('OAuth response did not contain access_token.');
  return data.access_token;
}

async function playJson(url, token, method, body) {
  const headers = { Authorization: `Bearer ${token}` };
  let payload;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(url, { method, headers, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  return { ok: res.ok, status: res.status, text, json };
}

async function main() {
  const aabPath = process.env.AAB_PATH;
  if (!aabPath || !fs.existsSync(aabPath)) fail(`Signed .aab not found at AAB_PATH='${aabPath || ''}'.`);
  const pkg = process.env.PACKAGE_NAME || 'com.glazecalcapp.vault';
  const track = process.env.PLAY_TRACK || 'internal';
  const requestedStatus = process.env.PLAY_RELEASE_STATUS || 'auto';
  const appVersion = process.env.APP_VERSION || '';
  const expectedCode = process.env.VERSION_CODE ? Number(process.env.VERSION_CODE) : null;

  if (!['internal', 'alpha', 'beta', 'production'].includes(track)) {
    fail(`Unsupported PLAY_TRACK '${track}' (expected internal, alpha, beta, or production).`);
  }
  if (!['auto', 'completed', 'draft'].includes(requestedStatus)) {
    fail(`Unsupported PLAY_RELEASE_STATUS '${requestedStatus}' (expected auto, completed, or draft).`);
  }

  const apiBase = (process.env.PLAY_API_BASE || 'https://androidpublisher.googleapis.com').replace(/\/$/, '');
  const sa = parseServiceAccount();
  console.log(`Authenticating with Google Play as ${sa.client_email}...`);
  const token = await fetchAccessToken(sa);

  const editsBase = `${apiBase}/androidpublisher/v3/applications/${encodeURIComponent(pkg)}/edits`;
  const created = await playJson(editsBase, token, 'POST', {});
  if (!created.ok) {
    if (created.status === 404) {
      fail(
        `Google Play Console returned 404 for '${pkg}'. Google Play requires the VERY FIRST signed .aab to be ` +
          `uploaded once manually in Play Console (Testing -> Internal testing -> Create new release) to enroll in ` +
          `Play App Signing. Run this workflow with upload_play=false and keep_aab_artifact=true to download the ` +
          `first signed .aab, upload it in Play Console, and subsequent android-* tags will publish automatically. ` +
          `Raw response: ${created.text}`
      );
    }
    if (created.status === 403) {
      fail(
        `Google Play Console denied access (403) to '${pkg}' for ${sa.client_email}. Grant this service account ` +
          `Release Manager permissions on Glaze Vault under Play Console -> Users and permissions. ` +
          `Raw response: ${created.text}`
      );
    }
    fail(`Failed to create Google Play edit (${created.status}): ${created.text}`);
  }

  const editId = created.json.id;
  if (!editId) fail(`Google Play edit response had no id: ${created.text}`);
  console.log(`Created Play edit ${editId} for ${pkg} (track=${track}, status=${requestedStatus}).`);

  const uploadUrl = `${apiBase}/upload/androidpublisher/v3/applications/${encodeURIComponent(pkg)}/edits/${encodeURIComponent(editId)}/bundles?uploadType=media`;
  const aabBlob = await fs.openAsBlob(aabPath, { type: 'application/octet-stream' });
  const uploadRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/octet-stream',
    },
    body: aabBlob,
  });
  const uploadText = await uploadRes.text();
  if (!uploadRes.ok) {
    fail(`Failed to upload .aab bundle (${uploadRes.status}): ${uploadText}`);
  }
  const bundle = JSON.parse(uploadText);
  console.log(`Uploaded bundle: versionCode=${bundle.versionCode}, sha256=${bundle.sha256 || 'n/a'}`);
  if (expectedCode !== null && Number(bundle.versionCode) !== expectedCode) {
    fail(`Uploaded .aab versionCode (${bundle.versionCode}) does not match expected VERSION_CODE (${expectedCode}).`);
  }

  const releaseName = appVersion ? `${appVersion} (${bundle.versionCode})` : String(bundle.versionCode);
  const trackUrl = `${editsBase}/${encodeURIComponent(editId)}/tracks/${encodeURIComponent(track)}`;
  const commitUrl = `${editsBase}/${encodeURIComponent(editId)}:commit`;

  let finalStatus = requestedStatus === 'draft' ? 'draft' : 'completed';
  const setTrack = async (status) => {
    const res = await playJson(trackUrl, token, 'PUT', {
      track,
      releases: [
        {
          name: releaseName,
          versionCodes: [String(bundle.versionCode)],
          status,
        },
      ],
    });
    if (!res.ok) fail(`Failed to assign bundle to track '${track}' with status '${status}' (${res.status}): ${res.text}`);
  };

  await setTrack(finalStatus);
  let committed = await playJson(commitUrl, token, 'POST');
  if (!committed.ok && requestedStatus === 'auto' && committed.status === 400 && /draft/i.test(committed.text)) {
    console.log(
      `::notice::Play Console app is still in Draft state; saving release '${releaseName}' on track '${track}' ` +
        `with status 'draft'. Open Play Console to finish initial store questionnaires and roll out.`
    );
    finalStatus = 'draft';
    await setTrack('draft');
    committed = await playJson(commitUrl, token, 'POST');
  }
  if (!committed.ok) {
    fail(`Failed to commit Google Play edit (${committed.status}): ${committed.text}`);
  }

  console.log(`Committed Play edit ${editId}: track='${track}', release='${releaseName}', status='${finalStatus}'.`);
  if (process.env.GITHUB_ENV) {
    fs.appendFileSync(process.env.GITHUB_ENV, `PLAY_COMMITTED_STATUS=${finalStatus}\n`);
  }
}

main().catch((err) => fail(err && err.stack ? err.stack : String(err)));
