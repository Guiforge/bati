#!/bin/sh
# G8L-83: the still set as PNG under $HOME/.cache/bati-engine/g8l83/final (hero state, t 7000, bear crest): night 1 to
# 12, day 2 6 12, one pinch at 4 forge, 6 campfire, 9 keep, 12 campfire and windmill. From the root, after a bake.
D=$(dirname "$0"); O=$HOME/.cache/bati-engine/g8l83/final; mkdir -p "$O"
for n in 1 2 3 4 5 6 7 8 9 10 11 12; do
  ENGINE_CACHE=$HOME/.cache/bati-engine/g8l83/s$((n % 3)) "$D/still83.sh" "$O/hero-$(printf %02d $n)-night.png" $n night &
  [ $((n % 3)) -eq 0 ] && wait
done; wait
for n in 2 6 12; do "$D/still83.sh" "$O/hero-$(printf %02d $n)-day.png" $n day; done
for s in 4:forge 6:campfire 9:keep 12:campfire 12:windmill; do
  n=${s%%:*} f=${s#*:}; "$D/still83.sh" "$O/near-$(printf %02d $n)-hero-night-$f.png" $n night $f
done
