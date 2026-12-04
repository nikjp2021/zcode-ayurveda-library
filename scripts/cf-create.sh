#!/usr/bin/env bash
# Finish Cloudflare provisioning: Vectorize index + apply D1 schema.
set -euo pipefail

ENV_FILE="${1:-/d/Kimi/Zcode-SSG-library/Cloudflare.env}"
TOKEN=$(grep -o 'cfat_[A-Za-z0-9]*' "$ENV_FILE" | head -1)
ACCOUNT=$(grep -o 'accounts/[0-9a-f]*' "$ENV_FILE" | head -1 | cut -d/ -f2)
export CLOUDFLARE_API_TOKEN="$TOKEN"     # wrangler reads this directly
BASE="https://api.cloudflare.com/client/v4/accounts/$ACCOUNT"
AUTH=(-H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json")
cd "$(dirname "$0")/.."

echo "== D1 database id =="
grep 'database_id' wrangler.toml

echo
echo "== Vectorize: goal-semantic =="
curl -s -X POST "${AUTH[@]}" "$BASE/vectorize/indexes" -d '{
  "name": "goal-semantic",
  "description": "G.O.A.L. semantic search over Zotero abstracts (MiniLM-L6-v2, 384d)",
  "config": { "dimensions": 384, "metric": "cosine" }
}' | python -c "import sys,json;d=json.load(sys.stdin);print(d.get('result') and (d['result']['name'],d['result']['config']) or d.get('errors'))"

echo
echo "== R2: goal-assets =="
curl -s -X POST "${AUTH[@]}" "$BASE/r2/buckets" -d '{"name":"goal-assets","locationHint":"wnam"}' \
  | python -c "import sys,json;d=json.load(sys.stdin);print(d.get('result') or d.get('errors'))"

echo
echo "== Apply schema.sql to D1 (remote) =="
npx wrangler d1 execute goal-editorial --file=schema.sql --remote --config wrangler.toml

echo
echo "== Verify tables =="
npx wrangler d1 execute goal-editorial --remote --config wrangler.toml \
  --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"