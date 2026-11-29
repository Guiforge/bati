#!/usr/bin/env bash
# Bati engine: the perf run of the new map on Guillaume's Fairphone 6, one per milestone, or on a
# booted emulator AVD. Never run by an agent (no adb in a harness session, hook-blocked) except
# through the device gate; docs/architecture/engine/SPEC.md, Performance (Measurement pipeline,
# Perf report, Targets).
#
#   scripts/iso/perf.sh <serial> <milestone>        e.g. scripts/iso/perf.sh 1A2B3C M5
#   scripts/iso/perf.sh --emulator <serial> <avd>   e.g. scripts/iso/perf.sh --emulator emulator-5554 bati-33
#
# --emulator is rung 1 of SPEC "The ladder", run through scripts/iso/perf-emulator.sh. The serial
# must be emulator-* and `emu avd name` must be the AVD given. Emulator figures are only
# comparable with earlier runs of the same AVD (scripts/iso/perf-compare.mjs), never with the phone.
#
# What it assumes: the .perf build (com.guiforge.bati.perf, `npm run android:release`) of the commit
# REVIEW.md names is already installed, the dev route `bati://dev-iso` draws the new map
# (VillageMap, testID village-map) and takes `quality=` and `zoom=` (G5-11), the hero is past
# onboarding, and the phone is awake and unlocked. Set the screen timeout to 10 minutes or more
# first: the run lasts about 25 minutes and stops, with a message, the moment the screen goes off
# or the .perf app leaves the foreground.
#
# What it never does: install, uninstall, clear data, reboot or wake the screen. On the phone it
# only force-stops the .perf app (cold starts), presses Home (warm starts), resets that app's
# gfxinfo counters, clears the logcat buffers before each cold open, sends taps and swipes to it,
# and writes Perfetto traces under /data/misc/perfetto-traces/ (bati-open, bati-pan and one
# bati-<phase>-pass<k> frame timeline per pan pass, a leftover of the same name deleted first), each
# deleted once pulled; a run stopped mid-trace leaves its trace there.
#
# Every map open is `bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich` (village level 12,
# night: the heavier light, rich: the M5 target) plus the phase's own parameters, so phases differ
# by one thing; the quality phases replace quality=rich with their own level.
#
# Phases, in this order (raw dumps named <phase>-*.txt, then scripts/iso/perf-summary.sh):
#   cold-open      x5: force-stop, `am start -W`, gfxinfo framestats polled until the first 120
#                  frames are in, then the open's logcat once the `[bati-perf] ready` mark is in
#                  (components/village/engine/dev/perfMarks.ts: mount, first commit, ground
#                  loaded, ready; console.error, so tag ReactNativeJS) with ActivityManager's
#                  `Start proc` line, then the gfxinfo summary. perf-summary.sh reads:
#                    map-ready  = logcat time of `[bati-perf] ready` minus logcat time of
#                                 `Start proc` (the process start, the nearest logged point to JS
#                                 start: the release build logs nothing when the bundle starts)
#                    map-delta  = `ready` minus `mount` (both performance.now(), one clock): the
#                                 map's own share of the open, i.e. map ready minus the Village tab
#                                 without the map, which has reached the map's mount when the map
#                                 starts (docs/architecture/engine/questions/G5-20.md)
#   life           a cold open, 5 s to settle, one short drag that restarts the life clock, then
#                  60 s untouched: gfxinfo, and UI, render and JS thread CPU from
#                  /proc/<pid>/task/*/stat before and after
#   rest           started only after the life ends (rich lifeAfterTouchMs after the last touch, plus
#                  margin): 10 s of gfxinfo (0 frames expected), then one `uiautomator dump` timed
#   meminfo-12     dumpsys meminfo on that same screen, village level 12, after the rest
#   pan-0.6        3 passes of 3 pan pairs after a cold open with zoom=0.6, gfxinfo and meminfo
#                  after each pass, and a frame timeline trace per pass (only the SurfaceFlinger
#                  frame timeline and process stats, pulled as <phase>-pass<k>-frametimeline.perfetto-trace;
#                  its jank types separate buffer stuffing from the app's own late frames).
#                  Perfetto now runs during each pass's gfxinfo window, so pan figures of runs
#                  from before this change (M5) were taken without it
#   pan-framing    the same with no zoom (the opening framing)
#   pan-max        the same with zoom=max
#   growth         x3, on a warm start: a cold open with mode=pret (a building ready), Home, then
#                  `am start -W` of the same link with jouer=1 (the growth plays 1.5 s in), gfxinfo
#                  over the 10 s that follow and meminfo
#   quality-<q>    one per quality level, rich, standard and lite, through quality=<q>: a cold
#                  open with its marks, then 3 passes of pans at the framing
#   perfetto       one Perfetto trace of the opening (cold start, 15 s) and one of a pan (12 s),
#                  pulled as perfetto-open.perfetto-trace and perfetto-pan.perfetto-trace
# Each phase snapshots dumpsys display (refresh rate), dumpsys thermalservice and dumpsys battery
# before and after (env-<phase>-<before|after>-*.txt).
#
# Output: docs/architecture/engine/perf/M<n>-<yyyymmdd>/ for the milestone given, or with
# --emulator docs/architecture/engine/perf/emulator/<avd>/<yyyymmdd-HHMMSS>/ (never beside the
# phone's M<n> folders); refuses a folder that already has dumps.
set -Eeuo pipefail
shopt -s inherit_errexit # a failed check inside "$(...)" stops the run too

PHASE=init
trap 'echo "perf.sh: stopped at line $LINENO (phase: $PHASE)" >&2' ERR

EMU=0
if [ "${1:-}" = --emulator ]; then EMU=1; shift; fi
if [ "$#" -ne 2 ] || [ -z "${1:-}" ] || [ -z "${2:-}" ]; then
  echo "usage: $0 <serial> <milestone>  |  $0 --emulator <serial> <avd>   (serial from 'adb devices'; no defaults)" >&2
  exit 64
fi
SERIAL=$1
PKG=com.guiforge.bati.perf
if ! [[ $SERIAL =~ ^[A-Za-z0-9][A-Za-z0-9._:-]*$ ]]; then
  echo "perf.sh: '$SERIAL' is not a valid adb serial" >&2; exit 64
fi
if [ "$EMU" = 1 ]; then
  AVD=$2
  [[ $AVD =~ ^[A-Za-z0-9._-]+$ ]] || { echo "perf.sh: '$AVD' is not a valid AVD name" >&2; exit 64; }
  [[ $SERIAL == emulator-* ]] || { echo "perf.sh: --emulator needs an emulator-* serial, not $SERIAL" >&2; exit 64; }
else
  MILESTONE=${2#M}
  [[ $MILESTONE =~ ^[0-9]+$ ]] || { echo "perf.sh: '$2' is not a milestone (M1, M5, 7, ...)" >&2; exit 64; }
  [[ $SERIAL != emulator-* ]] || { echo "perf.sh: $SERIAL is an emulator; use '$0 --emulator <serial> <avd>'" >&2; exit 64; }
fi
command -v adb >/dev/null || { echo "perf.sh: adb not found" >&2; exit 1; }
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/../.." && pwd)

A() { adb -s "$SERIAL" "$@"; }

if [ "$EMU" = 1 ]; then
  name=$(A emu avd name 2>/dev/null | tr -d '\r' | sed -n 1p || true)
  [ "$name" = "$AVD" ] || { echo "perf.sh: $SERIAL is AVD '${name:-unknown}', not '$AVD'" >&2; exit 1; }
fi
state=$(A get-state 2>/dev/null | tr -d '\r' || true)
[ "$state" = device ] || { echo "perf.sh: $SERIAL is not a connected, authorised device (state: ${state:-none})" >&2; exit 1; }
pkgs=$(A shell pm list packages "$PKG" | tr -d '\r')
[[ $'\n'$pkgs$'\n' == *$'\npackage:'"$PKG"$'\n'* ]] || { echo "perf.sh: $PKG is not installed on $SERIAL (install it yourself first)" >&2; exit 1; }

# Awake and unlocked, checked at the start of every phase and before every measurement.
eveille() { # [focus]: with 'focus', the .perf app must also be the focused window
  local p w f
  p=$(A shell dumpsys power | tr -d '\r')
  [[ $p == *mWakefulness=Awake* ]] || { echo "perf.sh: l'ecran n'est pas allume (allumez et deverrouillez le telephone, puis relancez)" >&2; return 1; }
  w=$(A shell dumpsys window | tr -d '\r')
  if [[ $w == *isKeyguardShowing=true* || $w == *mShowingLockscreen=true* ]]; then
    echo "perf.sh: le telephone est verrouille (deverrouillez-le, puis relancez)" >&2; return 1
  fi
  if [[ $w != *isKeyguardShowing=* && $w != *mShowingLockscreen=* ]]; then
    echo "perf.sh: impossible de savoir si le telephone est verrouille (ni isKeyguardShowing ni mShowingLockscreen dans dumpsys window)" >&2; return 1
  fi
  if [ "${1:-}" = focus ]; then
    f=$(printf '%s\n' "$w" | grep mCurrentFocus | sed -n 1p || true)
    [[ $f == *"$PKG"* ]] || { echo "perf.sh: $PKG n'est pas au premier plan (fenetre active: ${f:-aucune}), arret avant tout geste" >&2; return 1; }
  fi
}
eveille

size=$(A shell wm size | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1 || true)
[[ $size =~ ^[0-9]+x[0-9]+$ ]] || { echo "perf.sh: cannot read the screen size (wm size gave '${size:-nothing}')" >&2; exit 1; }

LIGHT=nuit # the heavier light (pools and veil), on purpose
MAP_BASE="bati://dev-iso?nu=1&palier=12&ambiance=$LIGHT"
MAP="$MAP_BASE&quality=rich"
if [ "$EMU" = 1 ]; then
  out=$root/docs/architecture/engine/perf/emulator/$AVD/$(date +%Y%m%d-%H%M%S)
else
  out=$root/docs/architecture/engine/perf/M$MILESTONE-$(date +%Y%m%d)
fi
if [ -d "$out" ] && [ -n "$(ls -A "$out")" ]; then
  echo "perf.sh: $out already holds a run; move it aside first (one run per folder)" >&2; exit 1
fi
mkdir -p "$out"
echo "perf.sh: writing to $out"
{
  if [ "$EMU" = 1 ]; then echo "milestone: emulator"; echo "avd: $AVD"; else echo "milestone: M$MILESTONE"; fi
  echo "serial: $SERIAL"
  echo "model: $(A shell getprop ro.product.model | tr -d '\r')"
  echo "android: $(A shell getprop ro.build.version.release | tr -d '\r')"
  echo "screen: $size, $(A shell wm density | tr -d '\r' | tail -1)"
  echo "app: $(A shell dumpsys package "$PKG" | tr -d '\r' | grep -E 'versionCode|versionName' | tr -s ' ' | tr '\n' ' ' || true)"
  echo "commit: $(git -C "$root" rev-parse HEAD 2>/dev/null || echo unknown)"
  echo "clk_tck: $(A shell getconf CLK_TCK 2>/dev/null | tr -d '\r' || echo 100)"
  echo "date: $(date -Is)"
  echo "map: $MAP (village level 12, light $LIGHT, quality rich except the quality-<q> phases)"
} > "$out/device.txt"

# ---------- helpers
ui_dump() { A exec-out uiautomator dump --compressed /dev/stdout | tr '>' '\n'; }
frame_swipe() { # "l t r b" of the map's frame, then fractions of it: fx1 fy1 fx2 fy2 ms (no uiautomator dump)
  local l t w h x1 y1 x2 y2
  set -- $1 "${@:2}"
  l=$1; t=$2; w=$(($3 - $1)); h=$(($4 - $2))
  x1=$(awk -v l="$l" -v w="$w" -v f="$5" 'BEGIN{printf "%d", l+w*f}'); y1=$(awk -v t="$t" -v h="$h" -v f="$6" 'BEGIN{printf "%d", t+h*f}')
  x2=$(awk -v l="$l" -v w="$w" -v f="$7" 'BEGIN{printf "%d", l+w*f}'); y2=$(awk -v t="$t" -v h="$h" -v f="$8" 'BEGIN{printf "%d", t+h*f}')
  A shell input swipe "$x1" "$y1" "$x2" "$y2" "${9}"
}
frame_of() { # the map frame's bounds, read once; stops the run when the map is not on screen
  local b
  eveille focus || return 1
  # The dev route draws the map full screen. A uiautomator dump takes about 11 s and misses the app
  # while the map is alive (M8, 2026-11-29), so the frame is the screen, not a lookup.
  b="0 0 ${size%x*} ${size#*x}"
  echo "$b"
}
pan_pairs() { # bounds: 3 pairs of pans across the frame
  local r
  for r in 1 2 3; do
    frame_swipe "$1" 0.8 0.5 0.2 0.5 90; sleep 1.5
    frame_swipe "$1" 0.2 0.5 0.8 0.5 90; sleep 1.5
  done
}
mem() { eveille focus; A shell dumpsys meminfo "$PKG" > "$1"; }
reset_gfx() { eveille focus; A shell dumpsys gfxinfo "$PKG" reset >/dev/null; }
dump_gfx() { eveille focus; A shell dumpsys gfxinfo "$PKG" framestats > "$1"; } # framestats: the summary plus per-frame stages
pan_passes() { # phase: the frame is read once, so no uiautomator dump (UI thread work) falls inside a pass
  local k b pid
  b=$(frame_of)
  for k in 1 2 3; do
    reset_gfx
    pid=$(frametimeline_start "$1-pass$k")
    if ! [[ $pid =~ ^[0-9]+$ ]]; then
      pid=$({ A shell pidof perfetto || true; } | tr -d '\r' | awk '{print $1}')
    fi
    [[ $pid =~ ^[0-9]+$ ]] || { echo "perf.sh: no perfetto pid for the $1 pass $k frame timeline trace" >&2; return 1; }
    sleep 1
    pan_pairs "$b"
    dump_gfx "$out/$1-pass$k-gfxinfo.txt"
    A shell kill -TERM "$pid" || true # perfetto finalizes the file on SIGTERM; the trace may have ended
    perfetto_pull "$1-pass$k" "$out/$1-pass$k-frametimeline.perfetto-trace"
    mem "$out/$1-pass$k-meminfo.txt"
    open_logcat "$out/$1-pass$k-logcat.txt" # the [bati-perf] level lines: the zoom level each pan settled on
  done
}

# Refresh rate, thermal status and battery, for the summary's per-phase table.
env_snap() { # phase before|after
  A shell dumpsys display | tr -d '\r' | grep -E 'RenderFrameRate|renderFrameRate|efreshRate|fps=' > "$out/env-$1-$2-display.txt" || true
  A shell dumpsys thermalservice | tr -d '\r' | head -40 > "$out/env-$1-$2-thermal.txt" || true
  A shell dumpsys battery | tr -d '\r' > "$out/env-$1-$2-battery.txt" || true
}
CUR=
phase() { # name: start a phase (ends the previous one)
  [ -z "$CUR" ] || env_snap "$CUR" after
  CUR=$1; PHASE=$1
  echo "perf.sh: phase $1"
  env_snap "$1" before
}
task_stat() { # pid file: every thread's stat line (tid (comm) state ... utime stime)
  A shell "cat /proc/$1/task/*/stat 2>/dev/null; true" | tr -d '\r' > "$2"
  [ -s "$2" ] || { echo "perf.sh: /proc/$1/task/*/stat is not readable from adb shell on this phone" >&2; return 1; }
}
pid_of() { { A shell pidof "$PKG" || true; } | tr -d '\r' | awk '{print $1}'; }
start_link() { # file link: `am start -W` of a link, its output kept (TotalTime, LaunchState)
  local res
  res=$(A shell am start -W -a android.intent.action.VIEW -d "'$2'" "$PKG" | tr -d '\r')
  printf '%s\n' "$res" > "$1"
  [[ $res == *"Status: ok"* || $res == *TotalTime* ]] || { echo "perf.sh: am start -W on $2 did not report Status: ok or TotalTime" >&2; return 1; }
}
open_cold() { # file-prefix link: force-stop, clear logcat, `am start -W`
  eveille
  A shell am force-stop "$PKG"
  sleep 2
  A logcat -b main,system -c || true
  start_link "$out/$1-coldstart.txt" "$2"
}
first_frames() { # file-prefix: framestats polled until 120 frames are in (framestats keeps the last 120, so union of the polls)
  local n=0 f t
  while [ "$n" -lt 40 ]; do
    n=$((n + 1))
    f="$out/$1-framestats-$(printf %02d "$n").txt"
    A shell dumpsys gfxinfo "$PKG" framestats > "$f"
    t=$(grep -E 'Total frames rendered' "$f" | sed -n 1p | grep -oE '[0-9]+' | sed -n 1p || true)
    [ "${t:-0}" -ge 120 ] && return 0
    sleep 0.25
  done
  echo "perf.sh: $1 rendered fewer than 120 frames in the poll window; the summary counts what there is" >&2
}
open_logcat() { # file: the open's process start and [bati-perf] marks
  A logcat -b main,system -d -v threadtime | tr -d '\r' | grep -E "bati-perf|Start proc [0-9]+:$PKG/|Displayed $PKG" > "$1" || true
}
wait_ready() { # file-prefix: the map is on screen and its `[bati-perf] ready` mark is in logcat, then the logcat is saved
  local i
  for i in $(seq 1 30); do
    open_logcat "$out/$1-logcat.txt"
    grep -q '\[bati-perf\] ready' "$out/$1-logcat.txt" && break
    sleep 1
  done
  grep -q '\[bati-perf\] ready' "$out/$1-logcat.txt" && { eveille focus; return; }
  echo "perf.sh: $1: no [bati-perf] ready mark in 30 s (not the .perf build, or the map never got ready)" >&2
  return 1
}
open_map() { # file-prefix extra-params: a cold open of the map, ready
  open_cold "$1" "$MAP$2"
  wait_ready "$1"
}

PERFETTO_DIR=/data/misc/perfetto-traces
perfetto_start() { # name duration-ms: a background Perfetto trace of the system and the .perf app
  A shell rm -f "$PERFETTO_DIR/bati-$1.perfetto-trace"
  A shell perfetto --background --txt -c - -o "$PERFETTO_DIR/bati-$1.perfetto-trace" > /dev/null <<EOF
buffers { size_kb: 65536 fill_policy: RING_BUFFER }
buffers { size_kb: 4096 fill_policy: RING_BUFFER }
data_sources { config { name: "linux.ftrace" ftrace_config {
  ftrace_events: "sched/sched_switch" ftrace_events: "sched/sched_wakeup" ftrace_events: "power/cpu_frequency" ftrace_events: "power/suspend_resume"
  atrace_categories: "gfx" atrace_categories: "view" atrace_categories: "input" atrace_categories: "am" atrace_categories: "wm" atrace_categories: "dalvik" atrace_categories: "hal"
  atrace_apps: "$PKG"
} } }
data_sources { config { name: "linux.process_stats" target_buffer: 1 process_stats_config { scan_all_processes_on_start: true } } }
data_sources { config { name: "android.surfaceflinger.frametimeline" } }
duration_ms: $2
EOF
}
frametimeline_start() { # name: a background trace of the frame timeline alone; prints perfetto's pid
  A shell rm -f "$PERFETTO_DIR/bati-$1.perfetto-trace"
  A shell perfetto --background --txt -c - -o "$PERFETTO_DIR/bati-$1.perfetto-trace" <<EOF | tr -d '\r' | tail -1
buffers { size_kb: 16384 fill_policy: RING_BUFFER }
data_sources { config { name: "android.surfaceflinger.frametimeline" } }
data_sources { config { name: "linux.process_stats" process_stats_config { scan_all_processes_on_start: true } } }
duration_ms: 30000
EOF
}
perfetto_pull() { # remote-name local-file: wait for the trace to close, pull it, delete it from the phone
  local i
  for i in $(seq 1 30); do
    [ -z "$({ A shell pidof perfetto || true; } | tr -d '\r')" ] && break
    sleep 1
  done
  A pull "$PERFETTO_DIR/bati-$1.perfetto-trace" "$2" >/dev/null
  A shell rm -f "$PERFETTO_DIR/bati-$1.perfetto-trace"
  [ -s "$2" ] || { echo "perf.sh: the $1 Perfetto trace is empty" >&2; return 1; }
}

# ---------- cold-open x5: map ready and map delta from the [bati-perf] marks
phase cold-open
for i in 1 2 3 4 5; do
  open_cold "cold-open-$i" "$MAP"
  first_frames "cold-open-$i"
  wait_ready "cold-open-$i"
  sleep 3
  dump_gfx "$out/cold-open-$i-gfxinfo.txt"
done

# ---------- life: 60 s untouched
phase life
open_map life ""
sleep 5 # the open settles (decodes after ready) before the window
pid=$(pid_of)
[ -n "$pid" ] || { echo "perf.sh: no pid for $PKG" >&2; exit 1; }
echo "pid: $pid" > "$out/life-pid.txt"
# one short drag restarts the life clock, so the 60 s window below is the whole life and holds no
# open and no uiautomator dump
b=$(frame_of)
frame_swipe "$b" 0.5 0.5 0.53 0.5 300
L0=$(date +%s)
sleep 1
A shell dumpsys gfxinfo "$PKG" reset >/dev/null
task_stat "$pid" "$out/life-task-before.txt"
s0=$(date +%s)
sleep 60
task_stat "$pid" "$out/life-task-after.txt"
echo "seconds: $(($(date +%s) - s0))" >> "$out/life-pid.txt"
dump_gfx "$out/life-gfxinfo.txt"
[ "$(pid_of)" = "$pid" ] || { echo "perf.sh: $PKG restarted during the life, the CPU numbers are void" >&2; exit 1; }

# ---------- rest: only once the life has ended (rich lifeAfterTouchMs after the drag, plus margin)
LIFE_S=$(node -e 'console.log(Math.ceil(require(process.argv[1]).rich.lifeAfterTouchMs/1000))' "$root/content/village/map/quality.json")
left=$((L0 + LIFE_S + 20 - $(date +%s)))
[ "$left" -le 0 ] || sleep "$left"
phase rest
reset_gfx
sleep 10
dump_gfx "$out/rest-gfxinfo.txt"
eveille focus
a=$(date +%s%N)
ui_dump > "$out/rest-uiautomator.xml" || true
b=$(date +%s%N)
if grep -q '<hierarchy' "$out/rest-uiautomator.xml"; then
  echo "uiautomator dump ms: $(((b - a) / 1000000))" > "$out/rest-uiautomator-ms.txt"
else
  echo "uiautomator dump failed after $(((b - a) / 1000000)) ms" > "$out/rest-uiautomator-ms.txt"
fi

# ---------- meminfo-12: same screen, village level 12, after the rest
phase meminfo-12
mem "$out/meminfo-12-meminfo.txt"

# ---------- pans at zoom 0.6, the framing and max
phase pan-0.6
open_map pan-0.6 "&zoom=0.6"; sleep 3
pan_passes pan-0.6
phase pan-framing
open_map pan-framing ""; sleep 3
pan_passes pan-framing
# Bounded cache or leak (perf/HW-20261129: Skia's Scratch textures grew 2 to 52 MiB over the
# pans): the same process at rest once its life ended, then one more pass of pans.
phase pans-rest
sleep $((LIFE_S + 20))
dump_gfx "$out/pans-rest-gfxinfo.txt"; mem "$out/pans-rest-meminfo.txt"
b=$(frame_of); reset_gfx; pan_pairs "$b"
dump_gfx "$out/pans-again-gfxinfo.txt"; mem "$out/pans-again-meminfo.txt"
phase pan-max
open_map pan-max "&zoom=max"; sleep 3
pan_passes pan-max

# ---------- growth on a warm start: the process is alive, the link with jouer=1 plays the growth
phase growth
for k in 1 2 3; do
  open_map "growth-$k-prep" "&mode=pret"
  sleep 3
  A shell input keyevent KEYCODE_HOME
  sleep 2
  eveille
  start_link "$out/growth-$k-warmstart.txt" "$MAP&mode=pret&jouer=1"
  reset_gfx # before the growth starts (1.5 s after the link lands)
  sleep 10
  dump_gfx "$out/growth-pass$k-gfxinfo.txt"
  mem "$out/growth-pass$k-meminfo.txt"
done

# ---------- one run per quality level through quality=
for q in rich standard lite; do
  phase "quality-$q"
  open_cold "quality-$q" "$MAP_BASE&quality=$q"
  wait_ready "quality-$q"; sleep 3
  pan_passes "quality-$q"
done

# ---------- perfetto: one trace of the opening, one of a pan
phase perfetto
eveille
A shell am force-stop "$PKG"
sleep 2
perfetto_start open 15000
sleep 1
open_cold perfetto-open "$MAP"
wait_ready perfetto-open
perfetto_pull open "$out/perfetto-open.perfetto-trace"
sleep 3
b=$(frame_of)
perfetto_start pan 12000
sleep 1
pan_pairs "$b"
perfetto_pull pan "$out/perfetto-pan.perfetto-trace"
env_snap "$CUR" after

PHASE=summary
"$here/perf-summary.sh" "$out"
echo "perf.sh: done, summary in $out/summary.md"
