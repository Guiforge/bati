#!/usr/bin/env bash
# Optional 2nd arg is appended to the route (e.g. &probe=noshadow).
# Max zoom on the Fairphone: cold open at zoom=max (dev-iso seeds the camera), 20 s, then 6 pans.
set -u
O=$1; X=${2:-}; A() { adb -s 0c7eca63 "$@"; }; P=com.guiforge.bati.perf
A shell am force-stop $P; A logcat -c
A shell am start -W -a android.intent.action.VIEW -d "'bati://dev-iso?nu=1&palier=12&ambiance=jour&quality=rich&zoom=max$X'" $P > $O/am.txt
sleep 20
A shell dumpsys gfxinfo $P framestats > $O/open-gfxinfo.txt
A shell dumpsys meminfo $P > $O/open-meminfo.txt
A shell dumpsys gfxinfo $P reset > /dev/null
for i in 1 2 3; do A shell input swipe 890 1242 220 1242 90; sleep 1.5; A shell input swipe 220 1242 890 1242 90; sleep 1.5; done
sleep 2
A shell dumpsys gfxinfo $P framestats > $O/pan-gfxinfo.txt
A shell dumpsys meminfo $P > $O/pan-meminfo.txt
A logcat -d -v threadtime | grep "bati-perf" | grep -v stack > $O/marks.txt
