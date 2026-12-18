#!/usr/bin/env bash
# Scans the project images for known vulnerabilities with Grype (Anchore, open source, no account needed)
# and writes the result to docs/containerization-scan.md.
# Usage (repository root, images built with `docker compose build`):  ./scripts/scan-images.sh
# Install the scanner once on macOS:  brew install grype
# The images are read from the local Docker daemon; nothing is uploaded and no Docker socket is shared
# with a third-party container.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
TAG="$(grep -E '^IMAGE_TAG=' .env 2>/dev/null | cut -d= -f2 | cut -d' ' -f1)"; TAG="${TAG:-1.0.0}"
OUT=docs/containerization-scan.md
command -v grype >/dev/null || { echo "grype is not installed: brew install grype"; exit 1; }
command -v python3 >/dev/null || { echo "python3 is required to summarise the result"; exit 1; }

{
  echo "# Image vulnerability scan"
  echo
  echo "Tool: Grype $(grype version 2>/dev/null | awk '/^Version:/ {print $2; exit}'), run on $(date -u +%Y-%m-%d) for images tagged \`$TAG\`."
  echo "Counts are all known vulnerabilities per severity (fixed or not). The list below each image shows Critical and High findings that have a fixed version. Regenerate with \`./scripts/scan-images.sh\`."
  echo
  echo "| Image | Critical | High | Medium | Low | Other |"
  echo "|---|---|---|---|---|---|"
} > "$OUT"

DETAILS="$(mktemp)"; JSON="$(mktemp)"; FAILED=0
for name in frontend backend api-mock db; do
  img="mood-swing/$name:$TAG"
  if ! docker image inspect "$img" >/dev/null 2>&1; then
    echo "| \`$img\` | not built | | | | |" >> "$OUT"; continue
  fi
  echo "Scanning $img ..."
  if ! grype "docker:$img" -o json > "$JSON" 2> "$JSON.err" || [ ! -s "$JSON" ]; then
    echo "| \`$img\` | scan failed | | | | |" >> "$OUT"
    { echo; echo "## $img"; echo; echo '```'; head -15 "$JSON.err"; echo '```'; } >> "$DETAILS"
    FAILED=1; continue
  fi
  python3 - "$JSON" "$img" >> "$OUT" 2>> "$DETAILS.tmp" <<'PY' || FAILED=1
import json, sys
data = json.load(open(sys.argv[1]))
img = sys.argv[2]
order = ["Critical", "High", "Medium", "Low"]
count = {k: 0 for k in order}; other = 0
for m in data.get("matches", []):
    s = m["vulnerability"].get("severity", "")
    if s in count: count[s] += 1
    else: other += 1
print(f"| `{img}` | {count['Critical']} | {count['High']} | {count['Medium']} | {count['Low']} | {other} |")
rows = []
for m in data.get("matches", []):
    v = m["vulnerability"]; a = m["artifact"]
    fixed = (v.get("fix") or {}).get("versions") or []
    if v.get("severity") in ("Critical", "High") and fixed:
        rows.append((v["severity"], a["name"], a["version"], v["id"], ", ".join(fixed)))
with open(sys.argv[1] + ".md", "w") as f:
    f.write(f"\n## {img}\n\n")
    if rows:
        f.write("| Severity | Package | Installed | Vulnerability | Fixed in |\n|---|---|---|---|---|\n")
        for r in sorted(rows)[:40]:
            f.write("| " + " | ".join(r) + " |\n")
    else:
        f.write("No Critical or High finding has a fixed version available.\n")
PY
  cat "$JSON.md" >> "$DETAILS" 2>/dev/null || true
done
cat "$DETAILS" >> "$OUT"; rm -f "$DETAILS" "$DETAILS.tmp" "$JSON" "$JSON.err" "$JSON.md"
echo
if [ "$FAILED" = 1 ]; then
  echo "At least one scan did NOT run (see the report). Do not commit this report."
  exit 1
fi
echo "Report written to $OUT. Read it before committing: the numbers come from Grype's database, not from this repository."
