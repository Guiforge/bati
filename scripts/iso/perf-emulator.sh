#!/usr/bin/env bash
# Bati engine device gate, rung 1 of docs/architecture/engine/SPEC.md "The ladder": build the .perf
# release for an emulator that is ALREADY booted (this script never starts, wipes or uninstalls
# anything), install it, run scripts/iso/perf.sh --emulator, and compare the run with the two
# before it of the same AVD (scripts/iso/perf-compare.mjs, red when a figure is 15 % worse twice).
#
#   scripts/iso/perf-emulator.sh <serial> <avd>     e.g. scripts/iso/perf-emulator.sh emulator-5554 bati-33
#
# The supervisor puts this line in deviceGate.commands of tools/harness/config.json:
#   "commands": ["scripts/iso/perf-emulator.sh emulator-5554 bati-33"]
#
# Notes from past runs:
#  - a .perf build made from a git worktree needs the main checkout's android/app/debug.keystore,
#    else INSTALL_FAILED_UPDATE_INCOMPATIBLE (copied here when missing);
#  - an x86_64 AVD needs `adb install --abi <abi>` with an APK built for that ABI (read from
#    ro.product.cpu.abi, passed to the build as reactNativeArchitectures).
# Exit status: perf-compare's (0 green or first run, 1 red, 2 unreadable), or the failing step's.
set -Eeuo pipefail
shopt -s inherit_errexit

if [ "$#" -ne 2 ] || [ -z "${1:-}" ] || [ -z "${2:-}" ]; then
  echo "usage: $0 <serial> <avd>" >&2; exit 64
fi
SERIAL=$1
AVD=$2
[[ $SERIAL =~ ^emulator-[0-9]+$ ]] || { echo "perf-emulator.sh: '$SERIAL' is not an emulator-* serial" >&2; exit 64; }
[[ $AVD =~ ^[A-Za-z0-9._-]+$ ]] || { echo "perf-emulator.sh: '$AVD' is not a valid AVD name" >&2; exit 64; }
command -v adb >/dev/null || { echo "perf-emulator.sh: adb not found" >&2; exit 1; }
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/../.." && pwd)

name=$(adb -s "$SERIAL" emu avd name 2>/dev/null | tr -d '\r' | sed -n 1p || true)
[ "$name" = "$AVD" ] || { echo "perf-emulator.sh: $SERIAL is AVD '${name:-unknown}', not '$AVD'" >&2; exit 1; }
abi=$(adb -s "$SERIAL" shell getprop ro.product.cpu.abi | tr -d '\r')
[[ $abi =~ ^[A-Za-z0-9_-]+$ ]] || { echo "perf-emulator.sh: cannot read the ABI of $SERIAL" >&2; exit 1; }

key=$root/android/app/debug.keystore
if [ ! -f "$key" ]; then
  main=$(dirname "$(git -C "$root" rev-parse --path-format=absolute --git-common-dir)")
  if [ "$main" != "$root" ] && [ -f "$main/android/app/debug.keystore" ]; then
    cp "$main/android/app/debug.keystore" "$key"
  fi
fi

echo "perf-emulator.sh: building the .perf release for $abi"
trap '(cd "$root/android" && ./gradlew --stop) >/dev/null 2>&1 || true' EXIT
(cd "$root/android" && BATI_CONTENT=dev ./gradlew :app:createBundleReleaseJsAndAssets --rerun assembleRelease -PbatiLocalId=.perf "-PreactNativeArchitectures=$abi")
(cd "$root/android" && ./gradlew --stop) || true

adb -s "$SERIAL" install -r --abi "$abi" "$root/android/app/build/outputs/apk/release/app-release.apk"
"$here/perf.sh" --emulator "$SERIAL" "$AVD"

runs=()
while IFS= read -r d; do runs+=("$d"); done < <(find "$root/docs/architecture/engine/perf/emulator/$AVD" -mindepth 2 -maxdepth 2 -name summary.md -exec dirname {} \; | sort | tail -3) # a failed run has no summary.md
if [ "${#runs[@]}" -lt 2 ]; then
  echo "perf-emulator.sh: first run for $AVD, nothing to compare with yet"
  exit 0
fi
exec node "$here/perf-compare.mjs" "${runs[@]}"
