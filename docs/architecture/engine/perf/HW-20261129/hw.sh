#!/usr/bin/env bash
set -u
O=$1; A() { adb -s 0c7eca63 "$@"; }; P=com.guiforge.bati.perf
A shell setprop log.tag.HardwareConfig VERBOSE
A shell am force-stop $P; A logcat -c
A shell am start -W -a android.intent.action.VIEW -d "'bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich'" $P > $O/am.txt
sleep 10
A logcat -d -v threadtime > $O/open-logcat.txt
A shell dumpsys gfxinfo $P framestats > $O/open-gfx.txt
A shell dumpsys meminfo $P > $O/open-mem.txt
A shell setprop log.tag.HardwareConfig '""'
A shell dumpsys gfxinfo $P reset > /dev/null
A shell input swipe 558 1242 590 1242 300   # short drag: settles level 1, restarts life
sleep 30
A shell dumpsys gfxinfo $P framestats > $O/life-gfx.txt
A shell dumpsys meminfo $P > $O/life-mem.txt
A shell dumpsys gfxinfo $P reset > /dev/null
for i in 1 2 3; do A shell input swipe 890 1242 220 1242 90; sleep 1.5; A shell input swipe 220 1242 890 1242 90; sleep 1.5; done
A shell dumpsys gfxinfo $P framestats > $O/pan-gfx.txt
A shell dumpsys meminfo $P > $O/pan-mem.txt
A logcat -d -v threadtime | grep -E "bati-perf\] level|hardware bitmaps|HardwareConfig" > $O/tail-logcat.txt
