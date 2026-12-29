---
title: Oaths (Serments)
type: system
status: active
updated: 2026-07-30
related:
  [
    progression.md,
    coach-planning.md,
    statistics-progress.md,
    ../raw/bodyweight-app-research.md,
  ]
sources: [db/oaths.ts, app/oath.tsx, components/home/OathCard.tsx]
---

# Oaths

## Summary

An **Oath** is a target the user sets for themself — "10 pull-ups in a row", "1000 push-ups",
"a 30-day flame". It is stored as **one JSON key in `user_preferences`**: no table, no
migration, no parallel state machine. Progress is a pure function of the session journal,
recomputed on read exactly like [achievements](../../db/achievements.ts).

## Why not a coach goal

[coach-planning.md](coach-planning.md) deliberately rejected typed goals with plan
generation: auto-generated training advice needs validation by a sports professional before
the app can safely tell someone what to do.

An Oath sidesteps that entirely — **the user chooses the target, Bati only counts.** The app
never prescribes, so there is nothing to validate.

## The one stored value

```ts
type Oath = {
  metric: "exercise_pr" | "exercise_volume" | "sessions" | "streak" | "weekly_sessions";
  exerciseId: number | null;   // required by the exercise_* metrics
  target: number;
  swornAt: string;
  fulfilledAt: string | null;  // written once, so the victory screen fires once
};
```

`fulfilledAt` is the only thing ever written after swearing. Everything else is derived.

## Metrics

| Metric | Example | Derived from |
| --- | --- | --- |
| `exercise_pr` | "10 pull-ups in a row" | `MAX(resultValue)` for that exercise |
| `exercise_volume` | "1000 push-ups" | `SUM(resultValue)` for that exercise |
| `sessions` | "100 sessions" | `COUNT(*)` on the journal |
| `streak` | "a 30-day flame" | `getStreakInfo().best` — days of consistency, not days trained |
| `weekly_sessions` | "3 a week, for 8 weeks" | weeks since `swornAt` that hit `weeklyTarget` |

## The oath sets the flame's bar

A `weekly_sessions` oath is not just a target: its `weeklyTarget` **is** the quota the
[flame](progression.md#flame-consistency-streak) is measured against. Swear three a week and the
flame asks for three; swear nothing and it sits at the WHO baseline of two. That is deliberate —
the hero should have one commitment, chosen by them, rendered in the most visible place on Home,
instead of a promise they made competing with a streak the app imposed.

**Where "two" comes from.** [§7](../raw/bodyweight-app-research.md) of the research dossier:
the WHO 2020 recommendation for adults is 150–300 min/week of moderate activity **plus
muscle-strengthening activities involving all major muscle groups on ≥2 days a week**. That
second half is exactly what a bodyweight app delivers, so it is the floor a hero who has sworn
nothing is measured against — not a number picked for feel. The same section supplies the
reason the presets deck offers 2, 3 and 4 rather than pushing everyone to the maximum:
**"some is better than none"**, and someone sedentary should be allowed to start below the
threshold rather than bounce off it.

§5 supplies the other half of the design: self-chosen goals outperform imposed ones, which is
why Bati asks the hero to swear rather than assigning them a quota.

## Forgiveness is in the definition, not in a token

`weekly_sessions` counts the weeks that hit the quota. A missed week costs that week and nothing
else: nothing resets, and last week's miss cannot undo the eight before it. The flame follows the
same principle at day granularity — one blank week forgiven, two not. Neither needs a "streak
freeze" item, because neither punishes rest in the first place.

## One oath at a time

`swearOath()` replaces any existing oath. A list of simultaneous targets is a todo list, not
an oath — the weight of the commitment is the point.

An oath can tip over where nobody checks (a flame reaching its day on a rest day, a set corrected
in the journal): `isFulfilled` is derived, but `fulfilledAt` and the bonus are written only by
`checkOathFulfilled`. So `swearOath()` (after validating its input) and `breakOath()` first settle
the old oath through `checkOathFulfilled`, the bonus going to the latest session by the same weekly
limit and ceiling. An oath not yet kept pays nothing, nor one with no session
since it was sworn: the form accepts a target already met. The hero is not told:
the XP shows in the journal row, and the oath screen has no string for it yet.

An outing kept under two minutes (the victory screen asks first, `TRIVIAL_SESSION_SECONDS`) is
saved with its ground (leagues, so the road and a `leagues` oath) and its XP, but it does not
count as a session for the flame or the `sessions` and `weekly_sessions` oaths: that takes ten
credited minutes (`countsAsSession`). `session.summary_too_short_body_outing` says so.

## Swearing: presets first

The default path is a deck of ready-made oaths (`OATH_PRESETS` in [db/oaths.ts](../../db/oaths.ts))
— tap one and it's sworn, no target to guess. Exercise presets name their exercise by `enName`
(stable seed content); the screen resolves the id and drops any preset whose exercise is absent.
A preset whose target the hero has passed climbs to the next multiple of its own step, and one
within a tenth of that line (547 of 550) is offered the step after (`standingForPreset`).
A "custom oath" toggle reveals the original metric/target/exercise form for exact targets.

## Surfaces

1. **Home card** (`OathCard.tsx`, since replaced by [OathStrip.tsx](../../components/home/OathStrip.tsx)) — shows the sworn oath's
   progress, or a "swear an oath" CTA when none is set. It never hides: it is the only entry
   point to the feature from Home. The [coach](coach-planning.md)
   ([useSmartAction.ts](../../components/home/useSmartAction.ts)) is purely reactive — it picks
   the next *action*, never a target — so the two do not compete for the objective slot.
2. **Victory screen** ([TonightList.tsx](../../components/session/TonightList.tsx)) —
   the fulfilment card leads, above level-up and achievements: it is the user's own promise.
   Fulfilling an oath pays a flat `OATH_XP_BONUS` (added to the tip-over session's row, so the
   XP `SUM` and level pick it up with no extra state) and fires the big-win confetti burst.
   The bonus is paid **once a calendar week** (`oathBonusPaidThisWeek`, date kept in the synced
   `oathBonusAt` preference): nothing stops a hero from swearing an oath one session away, then
   another, so without it every session could pay 250 XP. A second oath kept the same week is
   fulfilled and celebrated, and its card says the week's XP is already earned. The XP page
   states the rule. `oathBonusAt` also names the session that carried the bonus, and the week
   only counts as paid while that session is in the journal: a session the hero discards takes
   its 250 XP with it and gives the week back. Two things are not closed: two devices that each
   keep an oath offline before merging are each paid, and for an oath that is not weekly the week
   starts on the day the current language says, so changing language can move the boundary.
   A flat bonus never lifts a row above `MAX_SESSION_XP` (`addBonusXpToSession`).
3. **Swear screen** ([app/oath.tsx](../../app/oath.tsx)) — presets deck first, custom form behind
   a toggle. Reached from Settings, or by tapping the home card.
4. **A programme's page** ([RhythmLines.tsx](../../components/adventures/RhythmLines.tsx)): with no oath in
   force, the line gives the weekly one its sheet offers as an example (never as advice: it only follows
   the reminder's days, 3 without any). It lasts the sessions left, through the same `useSwear` as the
   swear screen. An oath in force is shown and leads to that screen, which asks before replacing it.

## The oath does not chase you; your days remind you

An oath used to fire one local notification after three idle days. It is gone, and it is not what
came back. That reminder cost one dependency, `expo-notifications`, and that dependency brought
Firebase Cloud Messaging, ShortcutBadger and the Play install-referrer library with it: twenty-odd
Android permissions, a Google push stack the app never called, and a patch script re-verified on
every Expo SDK bump so the F-Droid build could strip it all back out. It was also a reminder of
*absence*, three days late, which is the one kind the reminders design refuses.

The reminder that exists now ([designs/rappels.md](../designs/rappels.md), roadmap 4.2) belongs to
the hero's days, not to the oath: a local Kotlin module, `modules/bati-reminders`, rings once on
the days and at the hour the hero chose, and stays quiet when the session is done or the rest
advice says so. The oath's part is small and optional:

- the current-oath card of a **weekly** oath offers it in one line ("Want Bati to remind you on
  your days?"), gone once the reminders are on;
- a reminder on a day of the oath's current week can add one line, "Two more and the oath holds
  this week", only while the week can still be kept. Once the week is won it says nothing: it
  used to ask for "one more, for the fun of it", which is a reminder pushing past a kept promise;
- Settings says, in grey, when fewer days are chosen than the oath asks for. It blocks nothing.

The quota never silences a chosen day: the oath counts, the days ring.

## Related

- [progression.md](progression.md) — the journal every metric reads from
- [coach-planning.md](coach-planning.md) — the weekly goal, the one other persisted setting
- [statistics-progress.md](statistics-progress.md) — same derive-on-read philosophy
