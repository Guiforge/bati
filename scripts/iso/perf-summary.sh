#!/usr/bin/env bash
# Bati engine perf report: turn the raw dumps of scripts/iso/perf.sh into summary.md, the tables
# of docs/architecture/engine/SPEC.md "Perf report, one per milestone". Reads files only, never
# touches a device: safe anywhere. The verdict (report.md, report.json) is written by hand.
#
#   scripts/iso/perf-summary.sh <dir>
#
# Raw layout (perf.sh's header says how each is taken):
#   device.txt                                  identity, clk_tck
#   cold-open-<i>-coldstart.txt                 `am start -W`, i = 1..5
#   cold-open-<i>-framestats-<n>.txt            gfxinfo framestats polls; their union is the open's first frames
#   cold-open-<i>-gfxinfo.txt                   gfxinfo summary after the open
#   <open>-logcat.txt                           an open's `Start proc` line and [bati-perf] marks
#   life-gfxinfo.txt, life-task-<before|after>.txt, life-pid.txt
#   rest-gfxinfo.txt, rest-uiautomator-ms.txt
#   meminfo-12-meminfo.txt
#   <pan-0.6|pan-framing|pan-max|growth|quality-<q>>-pass<k>-<gfxinfo|meminfo>.txt, k = 1..3
#   growth-<k>-warmstart.txt                    `am start -W` of the warm start (LaunchState)
#   quality-<rich|standard|lite>-logcat.txt     the marks of that level's open
#   <pan-0.6|pan-framing|pan-max|quality-<q>>-pass<k>-frametimeline.perfetto-trace
#                                               frame timeline of each pan pass (jank types, below)
#   perfetto-<open|pan>.perfetto-trace          the two traces (listed, opened in ui.perfetto.dev)
#   env-<phase>-<before|after>-<display|thermal|battery>.txt
#
# map-ready = logcat time of `[bati-perf] ready` minus logcat time of `Start proc` (ms);
# map-delta = the `ready` mark minus the `mount` mark (performance.now(), ms). perf.sh says why.
# The jank-type columns of the frame timeline table need trace_processor_shell on PATH
# (https://get.perfetto.dev/trace_processor); without it they read "not measured".
set -euo pipefail
dir=${1:-}
[ -d "$dir" ] || { echo "usage: $0 <dir with the raw dumps>" >&2; exit 64; }

# first number after a label in a gfxinfo / meminfo / dumpsys dump
num() { # file regex
  [ -f "$1" ] || { echo "-"; return; }
  local r
  r=$(grep -E "$2" "$1" | sed -n 1p | sed -E "s/.*($2)//" | grep -oE '[0-9]+(\.[0-9]+)?' | sed -n 1p || true)
  echo "${r:--}"
}
med() { # numbers, "-" ignored: median
  { printf '%s\n' "$@" | grep -E '^[0-9.]+$' || true; } | sort -n | awk '{a[NR]=$1} END{ if(NR==0) print "-"; else print a[int((NR+1)/2)] }'
}
frames() { num "$1" 'Total frames rendered:'; }
janky() { num "$1" 'Janky frames:'; }
p50() { num "$1" '50th percentile:'; }
p90() { num "$1" '90th percentile:'; }
p99() { num "$1" '99th percentile:'; }
missed() { num "$1" 'Number Frame deadline missed:'; }
slow_ui() { num "$1" 'Number Slow UI thread:'; }
slow_up() { num "$1" 'Number Slow bitmap uploads:'; }
slow_draw() { num "$1" 'Number Slow issue draw commands:'; }
pct() { awk -v a="$1" -v t="$2" 'BEGIN{ if (t+0>0 && a!="-") printf "%.2f", 100*a/t; else print "-" }'; }
native() { [ -f "$1" ] && awk '/App Summary/{s=1} s&&/Native Heap:/{print $3; exit}' "$1" || echo "-"; }
gfx() { [ -f "$1" ] && awk '/App Summary/{s=1} s&&/Graphics:/{print $2; exit}' "$1" || echo "-"; }
pss() { [ -f "$1" ] && awk '/TOTAL PSS:/{print $3; exit}' "$1" || echo "-"; }
views() { num "$1" ' Views:'; }
mb() { if [ "$1" = "-" ]; then echo "-"; else awk -v k="$1" 'BEGIN{printf "%.1f", k/1024}'; fi; }

# HWUI's GPU cache (gfxinfo prints MiB as "MB"): "texture_mib entries scratch_mib scratch_entries rendertarget_mib max_mib"
cache() { # gfxinfo file
  [ -f "$1" ] || { echo "- - - - - -"; return; }
  awk '/Max resource usage:/ { for (i = 1; i <= NF; i++) if ($i ~ /MB$/) { mx = $i; sub(/MB/, "", mx) } }
    # the section a line sits under (Image, Scratch, Other), in whatever order gfxinfo lists them
    /^  [A-Za-z]+:$/ { sec = $1 }
    /^ *Texture:/ && sec == "Image:" && !t { t = $2; e = $4; gsub(/\(/, "", e) }
    /^ *Texture:/ && sec == "Scratch:" && !st { st = $2; se = $4; gsub(/\(/, "", se) }
    /^ *RenderTarget:/ && !r { r = $2 }
    END { printf "%s %s %s %s %s %s\n", (t ? t : "-"), (e ? e : "-"), (st ? st : "-"), (se ? se : "-"), (r ? r : "-"), (mx ? mx : "-") }' "$1"
}
bitmaps() { [ -f "$1" ] && awk '/Bitmap \(malloced\):/ { print $NF; exit }' "$1" || echo "-"; }
# Median ms per frame stage, from a framestats dump: "wait ui sync draw swap" (Flags 0 frames only)
stages() { # gfxinfo framestats file
  [ -f "$1" ] || { echo "- - - - -"; return; }
  awk -F, '
    /^Flags,/ { for (i = 1; i <= NF; i++) c[$i] = i; next }
    c["IntendedVsync"] && $1 == "0" && NF > 5 && $(c["FrameCompleted"]) > 0 && $(c["SyncStart"]) > 0 {
      n++
      w[n] = ($(c["Vsync"]) - $(c["IntendedVsync"])) / 1e6
      u[n] = ($(c["SyncQueued"]) - $(c["Vsync"])) / 1e6
      y[n] = ($(c["IssueDrawCommandsStart"]) - $(c["SyncStart"])) / 1e6
      d[n] = ($(c["SwapBuffers"]) - $(c["IssueDrawCommandsStart"])) / 1e6
      p[n] = ($(c["FrameCompleted"]) - $(c["SwapBuffers"])) / 1e6
    }
    function med(a,   i, j, t) { for (i = 2; i <= n; i++) { t = a[i]; for (j = i - 1; j >= 1 && a[j] > t; j--) a[j + 1] = a[j]; a[j + 1] = t } return a[int((n + 1) / 2)] }
    END { if (!n) { print "- - - - -"; exit } printf "%.1f %.1f %.1f %.1f %.1f\n", med(w), med(u), med(y), med(d), med(p) }' "$1"
}

# The first 120 frames of an open, from the union of its framestats polls: "count largest_ms missed".
# Framestats keeps the last 120 frames per window, so polls are deduplicated by IntendedVsync.
first120() { # cold-open-<i>
  local fs=("$dir/$1"-framestats-*.txt)
  [ -f "${fs[0]}" ] || { echo "- - -"; return; }
  awk -F, '
    /^Flags,/ { for (i = 1; i <= NF; i++) c[$i] = i; next }
    /^---PROFILEDATA---/ { next }
    # Flags other than 0 mark a frame Android says to ignore (1 = window visibility changed, the first frame of an open)
    c["IntendedVsync"] && $1 == "0" && NF > 5 {
      v = $(c["IntendedVsync"]); e = $(c["FrameCompleted"]); d = c["FrameDeadline"] ? $(c["FrameDeadline"]) : 0
      if (v > 0 && e > v) printf "%s %.3f %d\n", v, (e - v) / 1e6, (d > 0 && e > d)
    }' "${fs[@]}" | sort -n -u -k1,1 | head -120 |
    awk '{ n++; if ($2 > m) m = $2; x += $3 } END { if (n) printf "%d %.1f %d\n", n, m, x; else print "- - -" }'
}

# An open's marks from its logcat: "map-ready map-delta", "-" for what is missing.
marks() { # logcat file
  [ -f "$1" ] || { echo "- -"; return; }
  awk '
    function ms(s,  a) { split(s, a, ":"); return ((a[1] * 60 + a[2]) * 60 + a[3]) * 1000 }
    function after(name,  m) { m = substr($0, index($0, "[bati-perf] " name " ") + length("[bati-perf] " name " ")); return m + 0 }
    /Start proc [0-9]+:/ && st == "" { st = ms($2) }
    /\[bati-perf\] mount / && mo == "" { mo = after("mount") }
    /\[bati-perf\] ready / && rd == "" { rd = after("ready"); rt = ms($2) }
    END {
      r = (st != "" && rt != "") ? sprintf("%.0f", rt - st) : "-"
      if (r != "-" && r + 0 < 0) r += 86400000 # the open crossed midnight
      d = (mo != "" && rd != "") ? sprintf("%.0f", rd - mo) : "-"
      print r, d
    }' "$1"
}

# Marks table rows: one per mark name, ms since each run's first mark (the `, stack:` duplicates
# do not end in a number, so they are skipped). Files in run order, at most 5.
mark_rows() { # logcat files
  awk '
    FNR == 1 { run++ }
    /\[bati-perf\] .* [0-9.]+$/ {
      line = $0; sub(/^.*\[bati-perf\] /, "", line)
      v = line; sub(/^.* /, "", v); name = line; sub(/ [0-9.]+$/, "", name)
      if (!(run in t0)) t0[run] = v
      if (!(name in seen)) { seen[name] = 1; order[++n] = name }
      if (!((name, run) in val)) val[name, run] = sprintf("%.0f", v - t0[run])
    }
    END {
      for (i = 1; i <= n; i++) {
        row = "| " order[i] " |"; m = 0; delete a
        for (r = 1; r <= 5; r++) {
          if ((order[i], r) in val) { row = row " " val[order[i], r] " |"; a[++m] = val[order[i], r] + 0 } else row = row " - |"
        }
        for (x = 1; x <= m; x++) for (y = x + 1; y <= m; y++) if (a[y] < a[x]) { z = a[x]; a[x] = a[y]; a[y] = z }
        print row " " (m ? a[int((m + 1) / 2)] : "-") " |"
      }
    }' "$@"
}

# Frame timeline jank of one trace: "frames stuffing app other", "-" each when it cannot be read.
TPQ="select count(*) as frames, coalesce(sum(a.jank_type like '%Buffer Stuffing%'), 0) as stuffing, coalesce(sum(a.jank_type like '%App Deadline Missed%'), 0) as app, coalesce(sum(a.jank_type not like '%None%' and a.jank_type not like '%Buffer Stuffing%' and a.jank_type not like '%App Deadline Missed%'), 0) as other from actual_frame_timeline_slice a join process p using(upid) where p.name like 'com.guiforge.bati%';"
tp_dir=$(mktemp -d)
trap 'rm -rf "$tp_dir"' EXIT
printf '%s\n' "$TPQ" > "$tp_dir/q.sql"
jank() { # trace file
  local r
  command -v trace_processor_shell >/dev/null || { echo "not measured|not measured|not measured|not measured"; return; }
  r=$({ trace_processor_shell -q "$tp_dir/q.sql" "$1" 2>/dev/null || true; } | awk 'NF { l = $0 } END { print l }' | tr -d '"' | tr ',' '|')
  [[ $r =~ ^[0-9a-z]+\|[0-9a-z]+\|[0-9a-z]+\|[0-9a-z]+$ ]] && echo "$r" || echo "-|-|-|-"
}

# One row of counters over 3 passes (medians): pans, the growth and each quality level share it.
counters_row() { # label file-prefix
  local f=() m=() a=() b=() u=() s=() d=() t=() mp=() up=() k G
  for k in 1 2 3; do
    G="$dir/$2-pass$k-gfxinfo.txt"
    f+=("$(frames "$G")"); m+=("$(missed "$G")"); a+=("$(p90 "$G")"); b+=("$(p99 "$G")")
    u+=("$(slow_ui "$G")"); s+=("$(slow_up "$G")"); d+=("$(slow_draw "$G")"); t+=("$(pss "$dir/$2-pass$k-meminfo.txt")")
    mp+=("$(pct "$(missed "$G")" "$(frames "$G")")"); up+=("$(pct "$(slow_up "$G")" "$(frames "$G")")")
  done
  echo "| $1 | $(med "${f[@]}") | $(med "${m[@]}") | $(med "${mp[@]}") | $(med "${a[@]}") | $(med "${b[@]}") | $(med "${u[@]}") | $(med "${s[@]}") | $(med "${up[@]}") | $(med "${d[@]}") | $(mb "$(med "${t[@]}")") |"
}
COUNTERS_HEAD="| frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |"
COUNTERS_RULE="|---|---|---|---|---|---|---|---|---|---|---|"

# CPU seconds per thread class over the life: "ui render js" in % of one core.
life_cpu() {
  local b="$dir/life-task-before.txt" a="$dir/life-task-after.txt" pid secs tck
  [ -f "$b" ] && [ -f "$a" ] || { echo "- - -"; return; }
  pid=$(num "$dir/life-pid.txt" 'pid:'); secs=$(num "$dir/life-pid.txt" 'seconds:')
  tck=$(num "$dir/device.txt" 'clk_tck:'); [ "$tck" = "-" ] && tck=100
  awk -v pid="$pid" -v secs="$secs" -v tck="$tck" '
    # tid (comm, may hold spaces and parens) state ... : utime and stime are fields 14 and 15
    {
      tid = $1; l = index($0, "("); r = 0
      for (i = length($0); i > 0; i--) if (substr($0, i, 1) == ")") { r = i; break }
      comm = substr($0, l + 1, r - l - 1); n = split(substr($0, r + 2), f, " ")
      t = f[12] + f[13]
      k = (tid == pid) ? "ui" : (comm == "RenderThread") ? "render" : (comm ~ /^mqt_(v_)?js/) ? "js" : ""
      if (k == "") next
      if (FNR == NR) before[tid] = t; else used[k] += t - (tid in before ? before[tid] : 0)
    }
    END {
      if (secs + 0 <= 0) { print "- - -"; exit }
      printf "%.1f %.1f %.1f\n", 100 * used["ui"] / tck / secs, 100 * used["render"] / tck / secs, 100 * used["js"] / tck / secs
    }' "$b" "$a"
}

refresh() { # display snapshot: the active rate, whichever line this Android writes
  local f=$1 r re
  [ -f "$f" ] || { echo "-"; return; }
  # active rates only: a bare refreshRate or fps= line can be one of the supported modes
  for re in 'mActiveRenderFrameRate=' 'renderFrameRate[ =:]'; do
    r=$(num "$f" "$re"); [ "$r" != "-" ] && { echo "$r"; return; }
  done
  echo "-"
}
thermal() { num "$1" 'Thermal Status:'; }
battery() { # level %, temperature in C
  local l t
  l=$(num "$1" '^ *level:'); t=$(num "$1" '^ *temperature:')
  [ "$t" = "-" ] || t=$(awk -v t="$t" 'BEGIN{printf "%.1f", t/10}')
  echo "$l % / $t C"
}

out="$dir/summary.md"
{
  echo "# Perf summary, $(basename "$dir")"
  echo
  echo "Raw dumps beside this file. Verdict per target by hand in report.md."
  if [ -f "$dir/device.txt" ]; then echo; sed 's/^/    /' "$dir/device.txt"; fi

  echo
  echo "## Refresh rate, thermal and battery per phase"
  echo
  echo "| phase | refresh Hz before | refresh Hz after | thermal before | thermal after | battery before | battery after |"
  echo "|---|---|---|---|---|---|---|"
  for ph in cold-open life rest meminfo-12 pan-0.6 pan-framing pan-max growth quality-rich quality-standard quality-lite perfetto; do
    e="$dir/env-$ph"
    [ -f "$e-before-display.txt" ] || continue
    echo "| $ph | $(refresh "$e-before-display.txt") | $(refresh "$e-after-display.txt") | $(thermal "$e-before-thermal.txt") | $(thermal "$e-after-thermal.txt") | $(battery "$e-before-battery.txt") | $(battery "$e-after-battery.txt") |"
  done

  echo
  echo "## cold-open (x5, the new map at village level 12)"
  echo
  echo "| run | TotalTime ms | WaitTime ms | map-ready ms | map-delta ms (ready - mount) | first frames | largest ms | deadline missed | slow bitmap uploads | [bati-perf] lines |"
  echo "|---|---|---|---|---|---|---|---|---|---|"
  tt=(); lg=(); mr=(); md=()
  for i in 1 2 3 4 5; do
    c="$dir/cold-open-$i-coldstart.txt"
    [ -f "$c" ] || continue
    read -r n m x <<< "$(first120 "cold-open-$i")"
    read -r r d <<< "$(marks "$dir/cold-open-$i-logcat.txt")"
    t=$(num "$c" 'TotalTime:'); tt+=("$t"); lg+=("$m"); mr+=("$r"); md+=("$d")
    lines=$({ grep -c 'bati-perf' "$dir/cold-open-$i-logcat.txt" 2>/dev/null || true; } | sed -n 1p)
    echo "| $i | $t | $(num "$c" 'WaitTime:') | $r | $d | $n | $m | $x | $(slow_up "$dir/cold-open-$i-gfxinfo.txt") | ${lines:-0} |"
  done
  echo
  echo "Median map-ready: $(med "${mr[@]}") ms (target: G1 baseline, then down); median map-delta: $(med "${md[@]}") ms (target: <= +150 ms; ready - mount, a stand-in for the Village tab without the map, not comparable to the +304 ms emulator figure)."
  echo "Median TotalTime: $(med "${tt[@]}") ms; median largest opening frame: $(med "${lg[@]}") ms."
  if ls "$dir"/cold-open-*-logcat.txt >/dev/null 2>&1 && grep -qh 'bati-perf' "$dir"/cold-open-*-logcat.txt; then
    echo
    echo "| mark | run 1 | run 2 | run 3 | run 4 | run 5 | median |"
    echo "|---|---|---|---|---|---|---|"
    mark_rows "$dir"/cold-open-*-logcat.txt
  fi

  echo
  echo "## life (60 s untouched, tier 12)"
  echo
  L="$dir/life-gfxinfo.txt"
  read -r cu cr cj <<< "$(life_cpu)"
  echo "| frames | deadline missed | missed % | janky | p50 ms | p90 ms | p99 ms | UI thread CPU % | render thread CPU % | JS thread CPU % |"
  echo "|---|---|---|---|---|---|---|---|---|---|"
  echo "| $(frames "$L") | $(missed "$L") | $(pct "$(missed "$L")" "$(frames "$L")") | $(janky "$L") | $(p50 "$L") | $(p90 "$L") | $(p99 "$L") | $cu | $cr | $cj |"

  echo
  echo "## rest (10 s after the life ended, 0 frames expected; uiautomator dump < 3 s)"
  echo
  R="$dir/rest-gfxinfo.txt"
  echo "| frames | janky | deadline missed | uiautomator dump |"
  echo "|---|---|---|---|"
  echo "| $(frames "$R") | $(janky "$R") | $(missed "$R") | $(sed -n 1p "$dir/rest-uiautomator-ms.txt" 2>/dev/null | sed 's/^uiautomator dump //') |"

  echo
  echo "## Pans (medians of 3 passes)"
  echo
  echo "Check before reading: the three rows differ only by zoom=0.6 / none / zoom=max on the dev route; if the route ignores zoom= they measure the same framing (questions/G5-20.md item 3)."
  echo
  echo "| phase $COUNTERS_HEAD"
  echo "$COUNTERS_RULE"
  for ph in pan-0.6 pan-framing pan-max; do
    [ -f "$dir/$ph-pass1-gfxinfo.txt" ] && counters_row "$ph" "$ph"
  done

  echo
  echo "## growth (warm start, medians of 3 runs, the 10 s after the link)"
  echo
  echo "Check before reading: the growth plays only if the dev route honours mode=pret and jouer=1 on the new map; otherwise this row is an idle map (questions/G5-20.md item 4)."
  echo "LaunchState per run: $(for k in 1 2 3; do f="$dir/growth-$k-warmstart.txt"; [ -f "$f" ] && { grep -oE 'LaunchState: [A-Z]+' "$f" | sed 's/LaunchState: //' || echo "-"; }; done | tr '\n' ' ')"
  echo
  echo "| phase $COUNTERS_HEAD"
  echo "$COUNTERS_RULE"
  [ -f "$dir/growth-pass1-gfxinfo.txt" ] && counters_row growth growth

  echo
  echo "## quality (one cold open per level through quality=, pans at the framing, medians of 3 passes)"
  echo
  echo "| level | map-ready ms | map-delta ms $COUNTERS_HEAD"
  echo "|---|---|---${COUNTERS_RULE#|---}"
  for q in rich standard lite; do
    [ -f "$dir/quality-$q-pass1-gfxinfo.txt" ] || continue
    read -r r d <<< "$(marks "$dir/quality-$q-logcat.txt")"
    row=$(counters_row "$q" "quality-$q")
    echo "| $q | $r | $d ${row#| "$q" }"
  done

  echo
  echo "## Frame timeline per pan pass (jank types)"
  echo
  echo "gfxinfo's deadline missed counts a stuffed buffer queue and a slow frame alike; Buffer Stuffing is a frame waiting for a buffer behind an earlier late frame, App Deadline Missed is the app's own frame late. The frame timeline needs Android 12 (API 31) or later; an older AVD gives 0 timeline frames. Perfetto runs during each pass's gfxinfo window, so pan figures of runs from before this change (M5) were taken without it."
  echo
  echo "| phase | pass | gfxinfo deadline missed | timeline frames | Buffer Stuffing | App Deadline Missed | other jank |"
  echo "|---|---|---|---|---|---|---|"
  for ph in pan-0.6 pan-framing pan-max quality-rich quality-standard quality-lite; do
    for k in 1 2 3; do
      f="$dir/$ph-pass$k-frametimeline.perfetto-trace"
      [ -f "$f" ] || continue
      echo "| $ph | $k | $(missed "$dir/$ph-pass$k-gfxinfo.txt") | $(jank "$f" | sed 's/|/ | /g') |"
    done
  done
  f="$dir/perfetto-pan.perfetto-trace"
  [ -f "$f" ] && echo "| perfetto-pan | - | - | $(jank "$f" | sed 's/|/ | /g') |"

  echo
  echo "## Perfetto traces (open in ui.perfetto.dev)"
  echo
  for tr in open pan; do
    f="$dir/perfetto-$tr.perfetto-trace"
    if [ -s "$f" ]; then echo "- $tr: $(basename "$f"), $(($(wc -c < "$f") / 1024)) KiB"; else echo "- $tr: missing"; fi
  done

  echo
  echo "## meminfo-12 (village level 12, after the rest)"
  echo
  M="$dir/meminfo-12-meminfo.txt"
  echo "| TOTAL PSS MB | Native Heap MB | Graphics MB | Views |"
  echo "|---|---|---|---|"
  echo "| $(mb "$(pss "$M")") | $(mb "$(native "$M")") | $(mb "$(gfx "$M")") | $(views "$M") |"
  echo
  echo "## Textures and frame stages"
  echo
  echo "The budget is HWUI's \`Max resource usage\` (twelve screens); textures plus render targets above it re-upload bitmaps every frame. Stage medians in ms over the dump's frames: wait = Vsync - IntendedVsync, ui = Vsync to SyncQueued, sync = SyncStart to IssueDrawCommandsStart (the upload stage), draw, swap."
  echo
  echo "| dump | Texture MiB | entries | Scratch MiB | entries | RenderTarget MiB | budget MiB | Bitmap malloced MB | PSS MB | wait | ui | sync | draw | swap |"
  echo "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|"
  for G in "$dir"/cold-open-1-gfxinfo.txt "$dir"/life-gfxinfo.txt "$dir"/rest-gfxinfo.txt "$dir"/pan-*-pass3-gfxinfo.txt "$dir"/pans-rest-gfxinfo.txt "$dir"/pans-again-gfxinfo.txt; do
    [ -f "$G" ] || continue
    M=${G%-gfxinfo.txt}-meminfo.txt
    [ -f "$M" ] || M="$dir/meminfo-12-meminfo.txt"
    echo "| $(basename "$G" -gfxinfo.txt) | $(cache "$G" | sed 's/ / | /g') | $(mb "$(bitmaps "$M")") | $(mb "$(pss "$M")") | $(stages "$G" | sed 's/ / | /g') |"
  done
} > "$out"
cat "$out"
