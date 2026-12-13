#!/usr/bin/env bash
# ════════════════════════════════════════════════════════════════════════════
#  Merge Marzi's WhatsApp-channel key into the societyos/<env> Secrets Manager
#  secret as MARZI_CHANNEL_KEY, then recreate the backend container so it picks
#  up the new env. POST /v1/marzi-events/:id/booking-link uses it to open a
#  paid Marzi event on marzi.life already signed in; without it the app opens
#  the plain booking page.
#
#  The key is a secret: it is read from stdin (typed without echo, or piped),
#  never taken as an argument (visible in `ps`) and never printed.
#
#  ⚠️ Terraform owns the secret_string but not this key (so it never lands in
#  git). Re-run this after any `terraform apply` that rewrites the secret, or
#  after Marzi rotates WHATSAPP_CHANNEL_KEY.
#
#  SSH uses a temporary Lightsail certificate: the long-lived PEMs are no
#  longer accepted by the instance.
#
#  Usage:  bash infra/instance/set-marzi-channel-key.sh          (paste when asked)
#          pbpaste | bash infra/instance/set-marzi-channel-key.sh
# ════════════════════════════════════════════════════════════════════════════
set -euo pipefail
REGION=ap-south-1
PROFILE=marzi
SID=societyos/dev
INSTANCE=societyos-dev-backend
HERE=$(cd "$(dirname "$0")" && pwd)

if [ -t 0 ]; then
  printf 'Marzi channel key (not shown): ' >&2
  IFS= read -rs KEY
  printf '\n' >&2
else
  IFS= read -r KEY || true
fi
[ -n "${KEY:-}" ] || { echo "✗ no key given" >&2; exit 1; }

WORK=$(mktemp -d)
chmod 700 "$WORK"
trap 'rm -rf "$WORK"' EXIT

echo "→ merging MARZI_CHANNEL_KEY into $SID"
aws secretsmanager get-secret-value --secret-id "$SID" --profile "$PROFILE" --region "$REGION" \
  --query SecretString --output text > "$WORK/sec.json"
chmod 600 "$WORK/sec.json"
SECRET_VALUE="$KEY" node "$HERE/lib/env-secret.mjs" \
  "$WORK/sec.json" "$WORK/sec_new.json" "$WORK/backend.env" MARZI_CHANNEL_KEY
unset KEY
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
echo "✓ Marzi channel key applied + backend recreated — a paid event's Book now opens marzi.life signed in"
