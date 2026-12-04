#!/usr/bin/env bash
# ════════════════════════════════════════════════════════════════════════════
#  Merge the APNs auth key into the societyos/<env> Secrets Manager secret, then
#  recreate the backend container so it picks up the new env. push.service reads
#  APNS_KEY_P8_BASE64 + APNS_KEY_ID to send to iPhones directly.
#
#  The key is an Apple Developer → Keys → "Apple Push Notifications service"
#  key (.p8) for team U5LQVFM7WJ. One key serves both apps and both
#  environments (sandbox and production).
#
#  ⚠️ Terraform owns the secret_string but not these keys (so the private key
#  never lands in git). Re-run this after any `terraform apply` that rewrites
#  the secret, or after rotating the key.
#
#  SSH uses a temporary Lightsail certificate: the long-lived PEMs are no
#  longer accepted by the instance.
#
#  Usage:  bash infra/instance/set-apns-secret.sh <path-to-AuthKey_XXXX.p8> <KEY_ID>
# ════════════════════════════════════════════════════════════════════════════
set -euo pipefail
P8="${1:?usage: set-apns-secret.sh <path-to-AuthKey.p8> <KEY_ID>}"
KEY_ID="${2:?usage: set-apns-secret.sh <path-to-AuthKey.p8> <KEY_ID>}"
REGION=ap-south-1
PROFILE=marzi
SID=societyos/dev
INSTANCE=societyos-dev-backend
TEAM_ID=U5LQVFM7WJ

grep -q 'BEGIN PRIVATE KEY' "$P8" || { echo "✗ $P8 is not a .p8 private key" >&2; exit 1; }

WORK=$(mktemp -d)
chmod 700 "$WORK"
trap 'rm -rf "$WORK"' EXIT

echo "→ merging APNS_KEY_P8_BASE64 / APNS_KEY_ID / APNS_TEAM_ID into $SID"
B64=$(base64 -i "$P8" | tr -d '\n')
aws secretsmanager get-secret-value --secret-id "$SID" --profile "$PROFILE" --region "$REGION" \
  --query SecretString --output text > "$WORK/sec.json"
B64="$B64" KEY_ID="$KEY_ID" TEAM_ID="$TEAM_ID" WORK="$WORK" python3 -I -c '
import json, os
w = os.environ["WORK"]
d = json.load(open(f"{w}/sec.json"))
d["APNS_KEY_P8_BASE64"] = os.environ["B64"]
d["APNS_KEY_ID"] = os.environ["KEY_ID"]
d["APNS_TEAM_ID"] = os.environ["TEAM_ID"]
json.dump(d, open(f"{w}/sec_new.json", "w"))
open(f"{w}/backend.env", "w").write("".join(f"{k}={v}\n" for k, v in d.items()))
'
aws secretsmanager put-secret-value --secret-id "$SID" --profile "$PROFILE" --region "$REGION" \
  --secret-string "file://$WORK/sec_new.json" --query VersionId --output text | sed 's/^/  new version: /'

echo "→ fetching a temporary SSH certificate for $INSTANCE"
aws lightsail get-instance-access-details --instance-name "$INSTANCE" --protocol ssh \
  --profile "$PROFILE" --region "$REGION" --output json > "$WORK/access.json"
WORK="$WORK" python3 -I -c '
import json, os
w = os.environ["WORK"]
a = json.load(open(f"{w}/access.json"))["accessDetails"]
open(f"{w}/key", "w").write(a["privateKey"])
open(f"{w}/key-cert.pub", "w").write(a["certKey"])
open(f"{w}/target", "w").write(a["username"] + "@" + a["ipAddress"])
'
chmod 600 "$WORK/key"
TARGET=$(cat "$WORK/target")
SSHOPT=(-i "$WORK/key" -o "CertificateFile=$WORK/key-cert.pub" -o UserKnownHostsFile=/dev/null \
  -o StrictHostKeyChecking=no -o ConnectTimeout=20)

echo "→ refreshing backend container env"
scp "${SSHOPT[@]}" "$WORK/backend.env" "$TARGET:/opt/societyos/backend.env"
ssh "${SSHOPT[@]}" "$TARGET" 'cd /opt/societyos && docker compose up -d --force-recreate backend'
echo "✓ APNs key applied + backend recreated — check /v1/readyz: push.apns should be \"up\""
