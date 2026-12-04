#!/usr/bin/env bash
# Cloudflare resource provisioning for G.O.A.L.
# Reads credentials from the repo-local Cloudflare.env (never printed).
set -euo pipefail

ENV_FILE="${1:-/d/Kimi/Zcode-SSG-library/Cloudflare.env}"
TOKEN=$(grep -o 'cfat_[A-Za-z0-9]*' "$ENV_FILE" | head -1)
ACCOUNT=$(grep -o 'accounts/[0-9a-f]*' "$ENV_FILE" | head -1 | cut -d/ -f2)
export CLOUDFLARE_API_TOKEN="$TOKEN"

BASE="https://api.cloudflare.com/client/v4/accounts/$ACCOUNT"

echo "== account =="
curl -s -H "Authorization: Bearer $TOKEN" "$BASE" | python -c "import sys,json;d=json.load(sys.stdin);print(d['success'], d['result']['name'] if d['success'] else d['errors'])"

echo
echo "== existing D1 databases =="
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/d1/database" | python -c "import sys,json;d=json.load(sys.stdin);print(d['success']);[print(' ',x['uuid'],x['name']) for x in d.get('result') or []]"

echo
echo "== existing R2 buckets =="
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/r2/buckets" | python -c "import sys,json;d=json.load(sys.stdin);print(d['success']);[print(' ',x['name']) for x in (d.get('result') or {}).get('buckets',[])]" 2>/dev/null || echo "(none or endpoint differs)"

echo
echo "== existing Vectorize indexes =="
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/vectorize/indexes" | python -c "import sys,json;d=json.load(sys.stdin);print(d['success']);[print(' ',x['name'],x.get('dimensions'),x.get('metric')) for x in (d.get('result') or {}).get('result',[]) if isinstance(x,dict)]" 2>/dev/null || echo "(none)"

echo
echo "== Pages projects =="
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/pages/projects" | python -c "import sys,json;d=json.load(sys.stdin);print(d['success']);[print(' ',x['name'],x.get('subdomain')) for x in d.get('result') or []]"