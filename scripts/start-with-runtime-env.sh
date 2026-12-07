#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "$ROOT/.env.runtime" ]]; then
  set -a
  source "$ROOT/.env.runtime"
  set +a
fi

exec node "$ROOT/server.mjs"
