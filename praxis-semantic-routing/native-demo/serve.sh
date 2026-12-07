#!/usr/bin/env bash
set -euo pipefail

dashboard_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
port="${PORT:-4184}"
exec python3 -m http.server "$port" --bind 127.0.0.1 --directory "$dashboard_dir/public"
