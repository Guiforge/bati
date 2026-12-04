---
title: Villagers
type: system
status: active
updated: 2026-10-03
related: [../content/image-style-prompt.md, session-flow.md, ../screens/village.md]
sources: [constants/villagers.ts, stores/chorus.ts, components/chorus/VillagerCameo.tsx, components/chorus/VillagerLine.tsx, scripts/generate-villagers.py]
---

# Villagers

A villager saying one line. On the Village it is a cut-out figure standing on the painting; on
every other screen it is a line in the content flow, under the header.

## Why the layer exists

Nothing in Bati had a face. Numbers rose, a village grew, a boss lost HP, and the only character
who ever spoke was the boss — an adversary — through
[`BossTauntOverlay`](../../components/session/BossTauntOverlay.tsx). Two concrete gaps followed:
there was **no tutorial anywhere in the app**, and **nobody reacted to a victory**. Felling a boss
after six sessions produced a screen of statistics.

## The pact

> A villager never appears to fill space. They appear because something just happened, they say it
> in one breath, and they leave.

`BossTauntOverlay` learnt this the hard way: it used to fire on a random 15-45s schedule from one
shared pool, and talked over your set about nothing. Every moment below is keyed to a signal the
app already had. **The chorus never invents a trigger.**

## The cast

Seven named villagers, each anchored to a building the village already paints — so the cast cannot
drift into inventing places that do not exist.

| id | who | building | owns |
|---|---|---|---|
| `smith` | the Smith — gruff, concrete, talks about material | `armory` | records, strength |
| `watcher` | the Watcher — dry, tactical, sees things coming | `watchtower` | bosses, adventures |
| `sage` | the Sage — slow, sententious, takes the long view | `observatory` | guides, rest, returns |
| `champion` | the Champion — brief, technical, peer to peer | `champion_arena` | victories, firsts |
| `herbalist` | the Herbalist — brisk, knowing, unbribable | `druid_grove` | recovery, deloads |
| `minstrel` | the Minstrel — delighted, already telling it | `campfire` | streaks, comebacks |
| `farmer` | the Farmer — calm, unimpressed by hardship | `barn` | the ordinary daily work |

**Villagers do not have glowing eyes.** All six player avatars do, because the player is the
exceptional one. That single rule is what stops a villager reading as a second player character,
and it is written into the generator's style block as well as here.

Five poses: `talk`, `cheer`, `urge`, `concern`, `salute` — each answering a moment rather than
being a spread for its own sake. `urge` and `concern` have art but no trigger yet; they are listed
in `POSES_AWAITING_A_MOMENT` and a test fails if that list stops matching reality either way.

The art is deliberately pre-industrial down to the materials — hand-woven wool, hand-stitched
leather, horn buttons. Left unsaid, the model dresses these people from photographs: the champion's
first pass came back in what read as a modern canvas work jacket.

## The attention budget

Repetition is not felt as "I have read this sentence before". It is felt as *"someone talks at me
every single rest"*. So the interesting part of [`stores/chorus.ts`](../../stores/chorus.ts) is
what it **refuses**:

- **One cameo on screen, ever.** Never two.
- **Priority** — `event` > `guide` > `ambient`. An ambient line is *overwritten, never queued*: a
  reaction that arrives after its moment has passed is worse than no reaction.
- **One ambient cameo per window**, the window refilling after 30 minutes of silence. Events are
  not counted, and there is no separate cooldown — with a budget of one there is never a second
  cameo to space out, so the window *is* the cooldown.
- **18 % chance** on an eligible rest. The absence is what makes the presence worth noticing; a
  villager at every rest is furniture within two sessions.
- **One switch** in Settings — "Villagers". It silences events too, not just atmosphere.
- **Reduced motion** removes the slide and the typing, keeping the villager.

### How those numbers were chosen

Not by taste — by replaying the real rule against real quest shapes. The first pass (three per
window, 90 s cooldown, 35 % draw) produced **two to three villagers in every session**, and on a
long quest it hit the cap 97 % of the time. Which meant the probability decided nothing: the
*budget* set the rate, and the rate was therefore a function of how long your quest happened to be
— 1.9 villagers on a short one, 3.0 on a long one, chosen by nobody.

| setting | short quest | medium | long | very long |
|---|---|---|---|---|
| three per window, 35 % | 2.18 | 2.37 | 2.98 | 3.00 |
| **one per window, 18 %** | **0.75** | **0.79** | **0.98** | **1.08** |

At one, quest length stops driving the rate — it only changes the odds a villager comes at all,
never how many. A short quest meets someone three times in four; a long one almost always; a very
long one can earn a second because it outlives the window. That is the shape a cosmetic layer
should have: a bit of life, not a presence. `__tests__/chorus-store.test.ts` pins it with a
twenty-rest session that must still produce exactly one.

## Where they speak

| moment | trigger | who | priority |
|---|---|---|---|
| `rest` | `RestView` mounting | the five ordinary villagers | ambient |
| `village_visit` | the Village screen | farmer, minstrel, herbalist | ambient |
| `menu_visit` | Quests, Adventures, Journal | smith, sage, watcher | ambient |
| `boss_defeated` | `isBossDefeat` on the victory screen | watcher, champion | event |
| `comeback` | the victory screen of the first session after 7+ days away (`SaveResult.returningAfter`), after the boss, the first outing and the High Road | sage, minstrel | event |
| `guide_*` | first visit to each of the five tabs | one owner each | guide |

Two of these carry a rule that is not obvious from the trigger:

**All four browsing screens share the ambient window with `rest`.** The promise is *one villager
per half-hour wherever you are*, not one per surface — otherwise wandering Quests → Adventures →
Journal before a session would quietly spend three times the rate the session was tuned for.
`menu_visit` deliberately uses the three villagers `village_visit` does not, so moving between
screens does not keep producing the same faces; and its lines are about being near someone who is
deciding, never about the screen, because a villager commenting on "your journal" is describing
the UI back at you.

**`comeback` is keyed on the last workout date, not on when it was last shown.** `saveSession` reads that date before the session row is written and keeps it from the first pass, so a retried save still knows the gap; the victory screen then marks it greeted (`comebackGreetedAfter`) so a remounted screen does not say it twice. The welcome is said at most once, and can be skipped for good: a rarer cue (boss, first outing, High Road) takes the victory screen, the session ends on a pain stop, or the app is killed before the victory screen mounts. Storing "when did
we greet" would re-greet on every app open during a long absence, reminding someone daily that
they have stopped — which is the exact shame loop the pool is written against. None of the lines
mention the absence either.

## What is tappable, and what is never

The figure floats on **one screen only: the Village**, the one screen with a painting to stand
on. Everywhere else (Home, Quests, Adventures, Journal, the rest screen, victory) a villager is a
[`VillagerLine`](../../components/chorus/VillagerLine.tsx), in the flow, which by construction sits
on top of nothing.

This is the answer to a bug that shipped for a month. A single overlay above every route drew the
figure over content, and because it let touches through, tapping the figure rated a session "Too
Easy" unseen. A rule applied screen by screen ("a cameo never intersects a control") did not hold;
a layer that cannot be over a control does. `__tests__/villager-figure-village-only.test.ts` fails
if any module other than the Village screen renders the figure.

**On the Village.** The figure is a child of the hero painting (`VillageScene`, `testID`
`village-hero`), in the band between the status bar and the village name (`cameoBand`): it scrolls
with the painting and no card or building row is ever under it. A window too short to leave that
band (compact) gets no villager at all rather than one over the title. Figure and bubble are one
touch zone, a real view across that whole band (a `hitSlop` would lose to an adjacent sibling, and the generous zone is the
point). A press in it sends the villager away **on touch down** and stops there: nothing
underneath receives it. A touch anywhere else on the Village reaches the screen as usual, and the
villager leaves too (a capture on the screen's root view, which never claims the touch). There is
no "first tap finishes the line": one touch, gone. For TalkBack the zone is a button
whose label is the speaker and the whole sentence (a user with hints off must still hear it) and
whose hint is "Send away"; it handles `onPress` as well as `onPressIn`, because an accessibility
activation never presses in. The bubble shows the speaker's name above the line and is pinned to the
top of the band, so it does not sit on what the line points at; the typed text stays out of the
tree.

**Everywhere else.** `VillagerLine` has no pressable and no responder, and is plain text for a
screen reader (villager name, then the line). It does not leave on a timer: it stays while its
screen is focused, so the content never jumps up under a finger, and it is dismissed when the
screen loses focus or unmounts.

**Every cue has an owner**: the screen that raised it (`CueOwner` in `stores/chorus.ts`, derived
from the moment, or named by the screen for the shared `menu_visit`). A cue is drawn only by its
owner, only while the owner is focused, and dismissed when the owner blurs or unmounts
(`useCueOwner`); nobody else adopts or dismisses it. Without owners, any focused line drew
whatever was current: the Village guide cued during a load typed on the next tab, the comeback
greeting (once raised on mount, now on focus) showed on the first rest, and tab A's line flashed on
tab B. The Village page, not the figure, owns the cue while its scene is still a skeleton.

On the Village, a window with no room for the figure (`villageCameoBand` is `null`, for instance an
unfolded foldable at 841x701 dp) cues nothing: a guide marked seen and never drawn is a tutorial
burnt unread.

**What an in-flow line may move.** On a tab a first-visit guide arrives after an async read and
pushes the content below it down once, once ever per tab: an accepted cost. On the rest screen the
column is top-anchored and the line is the last child, so the timer, "+10s/+30s" and the set
stepper are where they are whether or not a villager came. The victory screen's level card is
rendered from the first frame (a placeholder until the save lands) so the feel buttons never drop.

The line reads as speech, not instruction: the speaker's name above it, a face (cropped from the
art) beside it, the sentence in regular weight. In the victory banner it is clamped to three lines.
`CAMEO_LINGER_MS` applies to the Village figure alone.

**Victory** reserves the line's slot inside the hero banner (top, beside the trophy, so an empty
slot is just artwork) from the first render, at a fixed height, villager or not. The cue fires after the save, so the line cannot be known at the first
frame, and a slot that appeared with it would push the feel buttons from under the finger. The line
is clamped to the slot, whose height (88 dp at font scale 1, three lines) grows with the system
font scale, so the third line is never cut at 1.3. Nothing pressable is under or around it: on a
boss victory the banner used to be one imagebutton (it opens the felled boss), so a tap on the line
opened the boss and TalkBack met a focusable line inside a focusable card. The boss now opens from
the banner *below* the slot (`victory-boss-open`), a sibling of the slot, never its ancestor.

## The typing

Guides and events type themselves out, on the Village and in `VillagerLine` alike, at 24 ms a character: about three seconds for a
120-character guide, which reads as deliberate rather than slow. **Ambient lines never type**: a
sentence appearing letter by letter between two sets is time taken from the session.

Reduced motion switches it off entirely. A typewriter is motion.

Two details that are easy to get wrong and are pinned by tests:

- The untyped remainder is rendered **transparent rather than omitted**, so the bubble or line is
  its final size from the first character instead of growing line by line under the reader's eye.
- What a screen reader gets is the **whole sentence**, not the part typed so far (the hint of the
  Village's "Send away" button, the label of `VillagerLine`'s block): a label that changes every
  24 ms is unusable. The text itself is `accessible={false}` so the half-typed version never
  reaches the tree.

On the Village, `CAMEO_LINGER_MS` is measured from the *end* of the typing, not from the start: a
flat total meant the guides, which are the longest lines in the app, got the least time to be read.
And it scales with the line (`cameoLingerMs`): 70 ms a character, about 140 words a minute, with
the flat value as a floor. A tester reading in a second language lost the long lines before the
end of them; the answer is a pace for the slower reader, not a setting, and a tap still sends the
villager away sooner.

## The guides

Five, one per tab, one villager and one sentence each, seen once ever. **One bubble, not three**:
"short and skippable" is true by construction rather than by a Skip button, and a screen you are
looking at needs one sentence; if it needs three, the screen is the problem. A guide on a tab is
a line that stays until you leave; on the Village it is the figure, and a touch sends it away.

A guide is marked seen when it is **drawn** (`useGuideSeen`, called by both drawers), never when
it is cued: a Village that failed to load mounts no figure, and the Home guide used to be replaced
by the comeback greeting before it rendered. The comeback now speaks on the victory screen, where
no guide is ever cued.

Settings → **Review the guides** clears the whole `guidesSeen` set at once. One key rather than
five booleans, because forgetting one of five is exactly how a hero ends up with four guides back
and no idea which one they missed.

## Anti-repetition

1. **Large pools** — twelve lines minimum per villager for ambient. Lower than the eighteen
   villageFlavour.ts argues for, and deliberately: these pools are *per villager*, so five voices
   carrying `rest` is sixty distinct lines drawn at most three times a session.
2. **A persisted ring** of the last 12 lines said, in one `userPreferences` key. It survives a
   cold start, which is exactly where `BossTauntOverlay`'s in-memory pool is weakest — the first
   rest of a fresh session.
3. **Cast rotation** — the same villager never speaks twice running.

The ring keys on `villagers.<id>.<moment>:index`, not on the text, so switching language keeps the
memory: `en[3]` and `fr[3]` are the same line. `__tests__/i18n-keys.test.ts` descends into the
arrays, so its parity check is what guarantees they stay the same length.

## The writing rules, and where they come from

These are not taste. Each one is a finding, and each is why a line is shaped the way it is.

**Process, not the person.** "You held the last one", never "you're strong". Praising the process
after a success predicts better coping with the *next* failure; praising the person builds a
self-worth that is contingent on the result and collapses the first time the result is bad. A
villager comments on what was done, never on what the hero is.

**Autonomy-supportive, never controlling.** "You could", "whenever you like", a plain observation
— never "you must", "come on, one more!". Controlling language produces reactance, which lowers
exactly the autonomous motivation the layer exists to support. No villager ever commands effort.
The herbalist's "Drink. You'll regret it in an hour otherwise." is the pattern: the reason
belongs to the hero's body, never to the speaker's authority.

**Specific beats generic.** Externally-sourced motivation drops off sharply after six to eight
weeks when it is decoration; what keeps working is tied to something real. *"{{delta}} more than last time"* is the shape the evidence supports, and *"well done!"* is
the shape it does not. Records are no longer cued ("Tonight" lists them), so no shipped line
quotes a number today; the store still fills `{{delta}}` and `{{exercise}}` for the next one.

**Never guilt.** A study of 58,881 posts about the five most profitable fitness apps found one
through-line in the distress: nagging notifications, broken streaks, small slips framed as
failures — shame, then avoidance, then quitting. **No villager ever notices an absence as a
reproach.** Whatever the layer grows into, that rule does not bend.

**Sarcasm never points at the hero.** It may point at the villager, the boss, the world, or the
absurdity of chopping imaginary wood. Sarcasm aimed at the hero is shame wearing a smile, and it
lands on the wrong side of the rule above.

**The mechanism that actually works here is social recognition** — it raised intrinsic motivation
in the gamified-fitness study rather than crowding it out. A villager acknowledging you *is* the
payload. The joke is the wrapper.

### The two that a machine checks

> **Ambient never cites data. An event speaks only about its data.**

An ambient villager has no data — nothing just happened for them to have data *about* — so a
number in an ambient line is either invented or contradicts the counter beside it. The inverse
holds too: a `_beat` line without its `{{delta}}` is a comparison to nothing.

`__tests__/villagers.test.ts` enforces what it can: no digits in an ambient pool, `{{delta}}`
present in every beat line, the length caps (90 characters ambient, 140 for events, 200 for
guides), `en`/`fr` the same length everywhere, and no orphan pool nobody is cast to speak.

### The one that was found by counting

Seven villagers were written with seven vocabularies and still spoke with one mouth. The count
says why: 80% of the 201 French lines were exactly two sentences, the second commenting on the
first, and every villager sat between 75% and 84% of it. English had drifted to the same 76%. A
reader hears rhythm before vocabulary, so seven subjects on one rhythm is one narrator in seven
hats, and no amount of smithing metaphors fixes that.

So each villager owns a **sentence shape**, and it is the shape a new line has to match. The
table is in `constants/villagers.ts`, beside the cast it describes: the smith is blunt and often
verbless, the sage takes one long breath on a subordinate clause, the herbalist commands and then
gives the clinical reason, the minstrel performs, the farmer runs one sentence on with *et* and
*alors*, the champion delivers a verdict, the watcher files a report.

Dominant, not exclusive: a shape applied to twelve consecutive lines is a new metronome. The test
checks the only part a machine can see, which is that **no pool may be more than three quarters
one shape**, in either language. The pools now sit at 59% (fr) and 56% (en) two-sentence, worst
pool 67%. A ratchet like the others: tighten it as the pools get more varied, never loosen it to
land a batch.

### And one that only French needs

The hero's avatar has no fixed gender, so **no French line may agree a participle with them**.
`tu t'es …` is the trap — it forces *arrêté* or *arrêtée* and there is no third option. Checked.

## Where the lines live

`locales/en.json` and `locales/fr.json`, under `villagers.<id>.<moment>`, read through i18next so a
language switch moves the villagers with everything else. **Every villager has their own pool for
every moment they carry**: the smith and the champion both react to a record and say entirely
different things about it, because a voice is not a label on a shared sentence.

`villagers.units.delta_reps` / `delta_seconds` carry the plural forms, so the English says "1 rep"
and not "1 reps".

## Where the art comes from

[`scripts/generate-villagers.py`](../../scripts/generate-villagers.py), then `to-webp.py`, then
`cutout.py --family villagers` — in that order, because `cutout.py` rewrites the file as WebP in
place. See [image-style-prompt.md](../content/image-style-prompt.md) for the style rules and the
two failures this family hit.

## Not built

No sound. The only audio is `src/sounds.ts`, which plays three generated beeps for the session
countdown through `modules/bati-beeps`; giving a villager a voice is a content project, not a
plumbing one. No dialogue tree, no reply choices, no villager-given
quests, no affinity, no villager who remembers a session by name. The layer supports all of it
without being rebuilt; none of it is here.
