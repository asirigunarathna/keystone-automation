#!/bin/sh
# keystone-qe proven against the real AI-DLC (#622, #635): runs inside oven/bun with this repository
# mounted read-only at /ks. Fails on the first outcome that does not hold.
set -eu
# The released AI-DLC clients install (v2.11.0 = 6a378b53), never an unreleased commit (#638).
AIDLC_REF=${AIDLC_REF:-6a378b53c0a4fe0641ed7d8de8dfff94264d5b6a}
W=$(mktemp -d)
ok() { echo "PASS $1"; }
fail() { echo "FAIL $1"; exit 1; }

git clone -q https://github.com/awslabs/aidlc-workflows "$W/aidlc" 2>/dev/null || fail "clone AI-DLC"
git -C "$W/aidlc" checkout -q "$AIDLC_REF" || fail "checkout $AIDLC_REF"
cp -r /ks/templates/aidlc/keystone-qe "$W/keystone-qe"
cd "$W/aidlc" && bun install --frozen-lockfile --ignore-scripts >/dev/null 2>&1 || fail "AI-DLC install"
for h in claude cursor opencode; do bun scripts/package.ts "$h" >/dev/null 2>&1 || fail "package $h"; done
T="$W/aidlc/dist/claude/.claude/tools"

bun "$T/aidlc-plugin-validate.ts" "$W/keystone-qe" | grep -q "Errors: 0" && ok "plugin validates" || fail "plugin validates"
for h in claude cursor opencode; do
  P="$W/proj-$h"; mkdir -p "$P"; cp -r "$W/aidlc/dist/$h/." "$P/"
  out=$(bun "$T/aidlc-plugin-test.ts" "$W/keystone-qe" --install "$P" --harness "$h" 2>&1) || fail "compose on $h"
  echo "$out" | grep -q "Idempotent second compose: true" && ok "composes idempotently on $h" || fail "idempotent compose on $h"
done

P="$W/fire"; mkdir -p "$P"; cp -r "$W/aidlc/dist/claude/." "$P/"; cd "$P"
# Keystone's own commands install and remove the plugin, as a client runs them.
ks() { KEYSTONE_ROOT="$P" bun /ks/scripts/aidlc.mjs "$@"; }
ks init --harness claude 2>&1 | grep -q "built for claude and composed" && ok "keystone aidlc init builds and composes" || fail "keystone aidlc init"
bun .claude/tools/aidlc.ts engine graph scope keystone-qe-tdd 2>&1 | grep -q keystone-qe-test-design && ok "test-first route compiles" || fail "test-first route"

R="$P/aidlc/spaces/default/intents/261017-proof/inception/requirements-analysis"; mkdir -p "$R" "$P/domains/orders/tests/api"
printf '## FR-1 Place an order\nAC-1: The order is stored with its items and total\n## FR-2 Search\nAC-1: Results come back fast\n' > "$R/requirements.md"
printf "test('stores an order', { tag: ['@smoke', '@req:FR-1', '@ac:FR-1/AC-1'] }, () => {});\n" > "$P/domains/orders/tests/api/order.spec.ts"
fire() { bun .claude/tools/aidlc.ts engine sensor fire "keystone-qe-$1" --stage requirements-analysis --output-path "$R/requirements.md" 2>&1 | tail -1; }
fire testability | grep -q '"note":"tool-unavailable"' && ok "without Keystone: unavailable, never a silent pass" || fail "tool-unavailable"
mkdir -p node_modules/.bin
printf '#!/bin/sh\n[ "$1" = aidlc-sensor ] && shift\nKEYSTONE_ROOT="$PWD" exec bun /ks/scripts/aidlc.mjs "$@"\n' > node_modules/.bin/keystone
chmod +x node_modules/.bin/keystone
fire testability | grep -q '"result":"failed"' && ok "testability finds the undecidable criterion" || fail "testability"
fire traceability | grep -q '"result":"failed"' && ok "traceability finds the untested requirement" || fail "traceability"
fire release-gate | grep -q '"result":"failed"' && ok "release gate refuses without results" || fail "release gate"
for s in test-design performance; do fire "$s" | grep -q '"result":"passed"' && ok "$s answers" || fail "$s"; done
AIDLC_PROJECT_DIR="$P" bun .claude/tools/aidlc-utility.ts doctor --verbose --project-dir "$P" 2>&1 | grep "Plugin check (keystone-qe)" | grep -vq "^ *ok" && fail "doctor checks" || ok "doctor checks pass"
ks remove --harness claude 2>&1 | grep -q "switched off in the claude harness" && ok "keystone aidlc remove switches it off" || fail "keystone aidlc remove"
bun .claude/tools/aidlc.ts engine graph scope keystone-qe-tdd 2>&1 | grep -q keystone-qe-test-design && fail "route gone after remove" || ok "route gone after remove"
[ ! -e aidlc-plugins/keystone-qe ] && ok "plugin deleted" || fail "plugin deleted"
# Release bundles (#638): with KS_BUNDLES=1, the plugin just proven is built for every harness and packed
# for the GitHub Release; teams install them through their host (AI-DLC: harness-engineering, "Distribution").
if [ "${KS_BUNDLES:-}" = 1 ]; then
  mkdir -p /out
  for h in claude codex copilot cursor kiro kiro-ide opencode; do
    bun "$T/aidlc-plugin-build.ts" "$W/keystone-qe" "$h" "$W/bundles/$h" 2>&1 | grep -q "Plugin build: COMPLETE" || fail "bundle for $h"
    tar -czf "/out/keystone-qe-${KS_VERSION:-dev}-$h.tar.gz" -C "$W/bundles/$h" . || fail "pack $h"
  done
  ok "bundles built for 7 harnesses"
fi
echo "keystone-qe proven against AI-DLC $AIDLC_REF"
