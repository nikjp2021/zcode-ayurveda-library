#!/usr/bin/env bash
# Deploy the built site to Cloudflare Pages and attach the D1 + Vectorize bindings.
set -euo pipefail

ENV_FILE="${1:-/d/Kimi/Zcode-SSG-library/Cloudflare.env}"
TOKEN=$(grep -o 'cfat_[A-Za-z0-9]*' "$ENV_FILE" | head -1)
ACCOUNT=$(grep -o 'accounts/[0-9a-f]*' "$ENV_FILE" | head -1 | cut -d/ -f2)
export CLOUDFLARE_API_TOKEN="$TOKEN"
BASE="https://api.cloudflare.com/client/v4/accounts/$ACCOUNT"
AUTH=(-H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json")
PROJECT=goal-ayurveda-library
cd "$(dirname "$0")/.."

echo "== Pages projects =="
curl -s "${AUTH[@]}" "$BASE/pages/projects" \
  | python -c "import sys,json;d=json.load(sys.stdin);print(d['success']);[print(' ',x['name'],x.get('subdomain')) for x in d.get('result') or []]"

echo
echo "== Build bindings for the project =="
D1_ID=$(python -c "import re;print(re.search(r'database_id\s*=\s*\"([^\"]+)\"',open('wrangler.toml').read()).group(1))")

python - "$PROJECT" "$D1_ID" <<'PY' > /tmp/bindings.json
import json, sys
project, d1_id = sys.argv[1], sys.argv[2]
print(json.dumps({
  "deployment_configs": {
    "production": {
      "d1_databases": {"DB": {"id": d1_id}},
      "vectorize": {"VECTOR_INDEX": {"index_name": "goal-semantic"}}
    },
    "preview": {
      "d1_databases": {"DB": {"id": d1_id}},
      "vectorize": {"VECTOR_INDEX": {"index_name": "goal-semantic"}}
    }
  }
}))
PY

cat /tmp/bindings.json | python -c "import sys,json;print(json.dumps(json.load(sys.stdin),indent=2))" | head -30

echo
echo "== Deploy =="
npx wrangler pages deploy dist --project-name "$PROJECT" --branch main 2>&1 | tail -20