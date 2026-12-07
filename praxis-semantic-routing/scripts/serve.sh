#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
exec python3 -m http.server "${PORT:-4183}" --bind 127.0.0.1 --directory "$root/public"
