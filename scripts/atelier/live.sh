#!/usr/bin/env bash
# The live audit window (scripts/atelier/live): Metro's dev server on the atelier's routes, bound to localhost.
# Open http://127.0.0.1:8731/live once it says "Waiting on". Ctrl+C stops it. Edits to the code reload the page.
set -euo pipefail
cd "$(dirname "$0")/../.."
# Metro's transform cache lives in TMPDIR and bakes in the router root: per worktree, as atelier.js does
tmp="$(realpath -m "${ENGINE_CACHE:-node_modules/.cache}")/metro-tmp"
mkdir -p "$tmp"
# no TypeScript setup: it rewrites tsconfig.json for the atelier routes
ATELIER_WEB=1 EXPO_NO_TYPESCRIPT_SETUP=1 TMPDIR="$tmp" exec npx expo start --localhost --port "${ATELIER_LIVE_PORT:-8731}" "$@"
