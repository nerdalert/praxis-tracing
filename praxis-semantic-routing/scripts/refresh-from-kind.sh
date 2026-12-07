#!/usr/bin/env bash
# Run only when the presenter explicitly wants a fresh task-owned Kind run.
set -euo pipefail
if [[ ${1:-} != --run-kind || $# != 2 ]]; then
  echo "usage: $0 --run-kind /absolute/path/to/clean-ai-checkout" >&2
  exit 2
fi
ai_checkout=$(cd -- "$2" && pwd)
module=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
task=${SEMANTIC_ROUTER_TASK_ROOT:-$(cd -- "$module/../../.." && pwd)}
cd -- "$task"
./evidence/kind/run-kind-qualification.sh --ai-checkout "$ai_checkout"
echo "Export the specific passing run after reviewing its source locks:"
echo "python3 '$module/scripts/export-evidence.py' /path/to/passing/run '$module/public/evidence.json'"
