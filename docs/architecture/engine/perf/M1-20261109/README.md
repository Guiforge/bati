# G1-03, 2026-11-09: no baseline, the old map crashes on the phone

Fairphone 6 (serial 0c7eca63, LineageOS), `.perf` build of 6924e6d6a (`npm run android:release`,
signed with `bati/android/app/debug.keystore`, installed as an update). `scripts/iso/perf.sh`
stopped in its first cold open: the Village tab never appeared.

The app crashes on every open of the Village tab (`adb logcat -b crash`):

    java.lang.IllegalArgumentException: Invalid number formating character 'N' (i=635, s=M264,12L288,24 ... ZMNaN,NaNL208.5,67.5 ... LNaN,NaN ...)
        at com.horcrux.svg.RenderableViewManager$PathViewManager.setD

An SVG path of the old iso map (cell diamonds joined by smoothed edges, likely `ruban.ts` or
`quartiers.ts`) carries `NaN` coordinates for this hero's village; react-native-svg's parser
throws on them and Fabric takes the process down. Players are not exposed: the old map is behind
`INTEGRATION`, off in published builds.

Decision (Claude, on Guillaume's standing instruction): the old map is not patched for a
measurement of code G8 deletes. The first phone baseline is taken on the new engine at G5; until
then the open-time ceilings stay as SPEC.md amended them on 2026-11-09. The files beside this one
are the partial cold-open-1 dumps of that run, kept as evidence.
