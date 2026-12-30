---
title: How Bati Writes
type: concept
status: active
updated: 2026-10-11
related: [positioning.md, ../gameplay/villagers.md, ../CONTRIBUTING.md, ../meta/wiki-protocol.md]
---

# How Bati Writes

> [positioning.md](positioning.md) owns the tone: dark, minimal, confident. This page owns the
> **sentence**: how it is punctuated, how it is built, and which of these rules a machine holds
> for you. None of them is a preference. Each is a finding from the copy audit of 31 August 2026,
> and each names where it is checked or admits that nothing checks it.

---

## Why this page exists

The note that started it was *"elles font trop AI, en français elles sonnent bizarre"*. That is
impossible to act on as an opinion, so the copy was counted instead of argued about. The counts,
over 1055 strings in each locale file plus the site, the policy and the README:

| Measured | Before |
| :--- | :--- |
| Villager lines that were exactly two sentences | **80 %** of 201, every character between 75 % and 84 % |
| The same figure in English | 76 % |
| Contrastive negations (*"ce n'est pas X, c'est Y"*) | 33 |
| Lone em dashes in French | 32 |
| Strings using `vous` outside the legal pages | 13 |
| English Title Case in French strings | 12 |
| Curly apostrophes against straight ones | 18 against 378 |
| Lone em dashes in the French privacy policy | 7 |
| Lone em dashes in a thousand words of README prose | 11 |

The point of the table is the shape of the problem, not its size. **Nothing here was a mistake
in a single string.** Every line was individually defensible; what read as machine-written was
the uniformity across all of them.

---

## The rules

### 1. No em dash, in either language, anywhere a person reads

The rule started narrower and was widened by decision. French uses the tiret cadratin for dialogue
and, in pairs, to isolate an incise; what French does not have is the single medial hinge
(*"X, not Y"* written with a dash), which is an English construction, and 30 had been translated
across word for word. So the first version of this rule counted rather than banned, and exempted
English, where the hinge is correct usage.

That exemption is gone. The objection was never that the construction is ungrammatical in English.
It is that eleven of them in a thousand words of README prose read as machine-written whatever any
individual dash is doing, and a reader who has learned to notice the tic does not stop noticing it
at the language boundary.

Russian is the one exception, and only in `locales/ru.json`. There the dash is the verb: Russian
drops "is" in the present tense, and the punctuation rules (1956, § 164) require a dash between a
noun subject and a noun predicate, as in *«Bati — не тренер»*. Removing it removes the grammar, so
`locale-style.test.ts` leaves that file out of the scan. The Russian of the store listing and of
`locales/native/ru.json` stays under the ban: none of those lines needs one.

**A comma, a colon, a full stop or a pair of brackets says the same thing and never has to be
defended.** Where a dash separated a term from its gloss in a list, a colon does the same job:
`- **Jest**: ~1200 tests`.

### 2. One apostrophe, one ellipsis

`onboarding.save_error` wrote *"d’enregistrer"* while `exercise_editor.save_failed` wrote
*"d'enregistrer"*, in the same flow, with two different characters. *"Chargement..."* shipped
beside *"Lancement…"*.

Straight `'` and the real `…` are what both files use. The choice matters less than the fact that
there is one; flipping the project to curly apostrophes later is one `sed` plus one constant.

French takes a non-breaking space, U+00A0, before `: ; ! ?`, inside `« »`, and between a number
and its unit, so a narrow screen never wraps a lone `!` onto its own line. Not the narrow U+202F:
nobody has checked that the app's fonts carry it on Android, and a missing glyph is a box. No test
holds this yet, and `locales/native/fr.json` keeps plain spaces because it feeds generated Android
resources.

A string never puts a full stop right after a short date. `shortDate()` ends on one in French,
German and Russian for most months (*"3 févr."*), and *"éteinte le 3 févr.."* shipped. Put the date
in brackets or mid-sentence.

### 3. The contrastive negation, capped

*"This is not X, it is Y."* It has overtaken the em dash as the most-cited tell of machine
writing, and the reason is frequency, not the figure: one is rhetoric, thirty-three is a tic.

**Compressing it is not removing it.** This is the trap, and it is worth the space:

> Rejected: *"Ce que tu fais là est bien fait. Ça vaut mieux qu'héroïque."*

That rewrite is shorter, drops one clause, and is worse. It still runs the opposition
(bien fait / héroïque), and it invented a construction French does not have, comparing a thing to
an adjective. Five other rewrites in the same batch had the same defect, two of them hiding the
opposition inside a residual negation (*"Rien d'autre."*).

The question that fixes it is not *how do I say this in fewer words*. It is **what is this
sentence about once the opposition is gone**. The farmer was never talking about heroism; he was
talking about clean work, and *"C'est du travail propre, et ça se reconnaît de loin"* then wrote
itself.

### 4. A voice is a rhythm before it is a vocabulary

Seven villagers were given seven vocabularies (metal, seasons, remedies, songs) and still spoke
with one mouth, because all seven were built the same way: a statement, a full stop, a short
second sentence commenting on the first.

A reader hears rhythm before vocabulary. So each villager owns a **sentence shape**, and the table
lives in [`constants/villagers.ts`](../../constants/villagers.ts) beside the cast it describes.
The full account is in [gameplay/villagers.md](../gameplay/villagers.md) § The one that was found
by counting.

#### The half of this rule nothing holds

The ratchet in `villagers.test.ts` enforces the negative half: no pool may be more than three
quarters one shape. The positive half — *does the smith actually sound like the smith* — is not
held by anything, and on 10 September 2026 the two came apart. Every pool was legally varied, and
six of the seven villagers still leaned on the same two-beat mould, sitting just under the line.
Scored against their own rows: **smith 37 %, sage 39 %, champion 42 %, farmer 32 %, minstrel 34 %**.
The table was describing an intention, not the lines.

A machine check for it was written, and then thrown away. It is worth knowing why, because the
next person to try will reach for the same design:

- **It rewarded generated copy.** The champion's twenty-four lines replaced by six distinct
  strings, each repeated, scored **100 %** and the suite stayed green. Repetition is what a
  generator produces, and a shape predicate cannot see it.
- **Two predicates of five ranked another villager above their owner.** "Blunt and short" fitted
  the farmer and the sage better than the smith.
- **One measured the opposite of its row.** The champion's row says "no commentary", and ten of
  the ten French lines that passed carried commentary.
- **It contradicted the ratchet beside it.** Write the champion's eight record lines as eight
  nominal verdicts, exactly as the row asks, and the 75 % cap goes red. Any predicate that passes
  both is a compromise between the two rules rather than a reading of either.

So the shape table stays prose, and the two halves of the rule are held by different things: a
machine refuses a pool that is all one shape, and a person is the only one who can say whether
that shape is *this villager's*. What the machine gained instead is
[the duplicate check](../../__tests__/villagers.test.ts), which is what the mutation above was
really exposing: nothing anywhere refused a villager saying the same line twice.

The rule generalises past the villagers: **when a screen's strings all have the same shape, fix
the shape before rewriting the words.**

### 5. The app says `tu`, the documents say `vous`

The game addresses a hero. The privacy policy and the safety notices address a user, and are
allowed the register a document is written in. Everything else is the game talking.

This was an accident of history until it was written down: thirteen strings had drifted across
the line and the GPS work added two more. It is now an allowlist of two key prefixes, and widening
it is a decision about which surface a screen belongs to.

### 6. Sentence case in French

Title Case is correct English and wrong French. Twelve French strings carried it, mostly on
buttons and headers where the English original had been capitalised word by word.

Quest and adventure **titles** are the hard case, and 0057 settled how far the rule reaches into
them. Thirty-one carried more than one capital. Two rules, both without exceptions, take twelve
of them and leave the rest alone.

**A title with no leading article never capitalises past its first word.** *Défi du Gantelet de
Fer*, *Sprint à Travers les Terres d'Ombre*, *Fuite de la Mine Effondrée*: nothing licenses those
capitals, and they are the English original showing through. Eight of those.

**No convention capitalises a verb, or an adjective that follows its noun** — article or not.
*La Parole Doit Passer*, *Le Gant Arcanique* (a gantelet since 0056), *L'Ascension Patiente*, *La Veille des Bras Tendus*.
Four more. (A preposed adjective is a different case and keeps its capital: *La Longue Portée* is
correct.) *Titan* keeps its capital everywhere, being a name.

**What stays is the one shape French genuinely argues about**: article, first noun, then a second
noun behind a preposition. *Le Chemin du Druide*, *L'Épreuve du Colosse*, *La Conquête du Seigneur
de Fer*. Nineteen titles are built that way, they agree with each other, and the *Les Trois
Mousquetaires* convention is a real defence for them. Correcting some and not others is the only
outcome worse than leaving all of them.

**No test holds any of this, deliberately.** Judging a French title by machine needs a
proper-noun list (*Titan* keeps its capital, *Gantelet* does not), and a list like that is widened
to land a build, which is the failure mode the permissions ratchet exists to name. This one stays
a thing a person reads for.

### 7. One word, one meaning, in French

Three French words each named two things, and the collisions put two numbers side by side that
meant different things under the same word. Settled on 2026-09-14:

| Word | Means | Never means |
|---|---|---|
| **flamme** | the streak: "Flamme allumée", "Meilleure flamme", what a kept session counts toward | a set of reps |
| **série** | a set of reps inside a session | the streak |
| **record** | a result beaten on one movement, in that movement's unit | a session's longest, most XP or longest outing |
| **marque** | a session's best: longest, most XP, longest outing, the records card and the victory list that mix both | |
| **séance** | anything logged, outings included: the journal row, the recovery card, what keeps the flame lit | a count that leaves outings out |
| **entraînement** | a count that leaves outings out, because the query does (`isWorkout()`): the total tile beside "Sorties totales", the calendar, the chart, the session-count achievements, the rest advice | |
| **session** | nothing, it is English | |

The séance / entraînement line follows the code, not taste. Merging them would print "552 séances"
beside "40 sorties" that are not in the 552. When a query changes which sessions it counts, the
word on the screen changes with it.

The interface has one word for what a hero picks, does and logs: **séance**, and one for several of
them in a row: **programme** (decided 2026-12-30, every language). It used to say `quête` on the page
of what the tab called a séance, and `aventure` for a programme: a new hero met four names for two
things. `quête` and `aventure` stay in the stories and the seeded titles, never in a line about choosing a session,
on a button, a page title or a rule. The code keeps `quest` and `adventure`. A sentence that needs
the two at once ("a session of this quest") is written from what the hero is doing instead: "Tu es en
train de faire cette séance".

No test holds this table yet. [glossary.md](glossary.md) extends it to every term of the game, in
every language, and is where it becomes one.

### 8. Release notes are written for the hero

`fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt` is the store's "What's new",
and since 2.6.0 it is also the card Home shows after an update (`src/whatsNew.ts`). So a hero
reads it in the app, on their own phone, right after the update, and it gets written for them,
not as a commit log.

The note that started this rule was about 2.6.0's first line, *"Une séance peut être retirée du
journal, XP compris."* It was accurate, and a hero could not tell what it meant: whether the XP
stays or goes, and where the button is. Four rules:

- **Say what the hero can do, and where.** The subject is `tu` (the hero in English), the verb is
  what they do, the place is a screen they know. *"Tu peux retirer une séance du journal, depuis
  sa fiche."*
- **Spell out the consequence a hero would not guess.** No shorthand like *"XP compris"*: say
  what happens. *"L'XP et les dégâts au boss qu'elle avait comptés repartent avec elle."*
- **A fix says what works now.** The hero lived the bug and does not need its mechanics.
  *"Restaurer une sauvegarde marche du premier coup."* beats two lines on which file stayed
  unreadable until when.
- **Biggest change first, fixes last, one idea per line.** No internal vocabulary: no *run*, no
  *step* in the campaign sense, no setting name that is not on screen.

Each language is written, not translated word for word: *"samt XP"* and *"XP compris"* came out of
the same English line and only one of them was clear. Under 500 characters per file, trailing
newline included, which `__tests__/changelog.test.ts` holds; everything else on this list is
read by a person.

---

## Where copy lives

Every sentence, label and name the app writes is in `locales/<language>.json`. A translator who
has translated that file has translated the app. Adding a language starts with an entry in
`APP_LANGUAGES`, after which `tsc` and the tests name everything else it needs:
[`adding-a-language.md`](../architecture/adding-a-language.md) is the walk through them.

A sentence that names several things reads them through `formatList()`
([`src/i18n/list.ts`](../../src/i18n/list.ts)), never a `join(", ")`: "A, B and C" is one string
per language (`common.list_and`). A string that counts a noun is a plural family (`x_one`,
`x_other`, and the forms the language adds), in English too.

Screens read it with `t()`. Code outside a screen reads it through `src/i18n/copy.ts`, which hands
back the same block in every language at once: the muscle, equipment and pattern labels, the
village's tiers and buildings, the level titles, the path names, the bosses' names and taunts, the
badges, and the two pools drawn by the day (`village.flavour`,
`session.empty_variants`). Those blocks are keyed by a code the game owns, and a code with no
entry in `en.json` does not compile. The rest note is the exception among the pools: its lines
count days and sessions, so they are plural families read with `t()`, and the code only takes
the size of each pool from `en.json`.

Five things stay out of those files, each for a reason:

| What | Where | Why |
| :--- | :--- | :--- |
| The widget picker's labels, the iOS permission prompt | `locales/native/<language>.json` | The OS reads them with no JS alive. Expo writes them into string resources at prebuild, and [`plugins/withAndroidWidgetCopy.js`](../../plugins/withAndroidWidgetCopy.js) points the widgets at them |
| The widget's words (`flame`, `days`, `dormant`, `total`, `week`, `sessions`; `days`, `total` and `sessions` are plurals) | `src/widget.tsx` | It runs in a headless task, and reading a locale file there loads all of them. `__tests__/widget.test.ts` fails if it ever does |
| The unit words: reps, s, min, per side | `db/targets.ts` | "s" against " s" is spacing, and a value that is a leading space is what a translation tool trims. They were in the locale files once and drifted |
| Per-language settings | `LANGUAGE_NAMES`, `MACHINE_TRANSLATED`, `WEEK_START`, `CAPITALISED_NOUNS` | Facts about a language, not prose |
| Quests, adventures, movements | the database, one column per seeded language (`SEEDED_LANGUAGES` in `src/i18n/localized.ts`) | Seeded content, written by migrations. Russian since `0080` |

A JSON file has no comments, so a note a translator needs (why a word was refused, what must stay
short) goes in [`glossary.md`](glossary.md), on the row of the term.

## Where each rule is checked

A rule nobody enforces is a rule that lasted one release. Most of these are held by
[`__tests__/locale-style.test.ts`](../../__tests__/locale-style.test.ts), which is a ratchet like
the permissions test: the fix is always to write the string correctly, never to widen the rule.

| Rule | Held by | Blind to |
| :--- | :--- | :--- |
| No em dash, any language | `locale-style.test.ts` | `locales/*.json`, the README, both legal pages, the whole store listing and its changelogs, `app.json` and `locales/native/`, which hold what the Android widget picker shows. Not `docs/`, and not code comments |
| One apostrophe, one ellipsis | `locale-style.test.ts` | anything outside `locales/*.json` |
| `tu` outside the legal pages | `locale-style.test.ts` | English, which has no such distinction |
| No sentence shape over three quarters of a pool | [`__tests__/villagers.test.ts`](../../__tests__/villagers.test.ts) for the villagers, [`__tests__/seed-copy-shape.test.ts`](../../__tests__/seed-copy-shape.test.ts) for quest descriptions, adventure descriptions and step narratives, both languages | any pool of reader-facing prose that is neither of those: the boss taunts, the rest messages and the village's weather are in `locales/*.json` and under none of the villagers' rules. A new one is a blind spot until it is added to `seed-copy-shape.test.ts` |
| Release notes under 500 characters | [`__tests__/changelog.test.ts`](../../__tests__/changelog.test.ts) | whether a hero understands them. § 8 is read by a person |
| No villager repeats a line, across all their pools | `villagers.test.ts` | every other pool of copy. The seeded catalogue is unchecked for repetition |
| Each villager sounds like **themselves** | **nothing, and one attempt was thrown away for being worse than nothing** | see § 4, *The half of this rule nothing holds* |
| No participle agreed with the hero | `villagers.test.ts` | same |
| Ambient lines cite no data | `villagers.test.ts` | same |
| Contrastive negation | **nothing, and nothing ever will** | |
| Em dash in a **migration** | `locale-style.test.ts`, minus the seven files in its `SEED_DEBT` list | the rows those seven already wrote into installed databases. Only a new migration reaches those, which is why 0057 rewrites four quest descriptions the list still exempts |
| Every other rule, applied to the **seeded content** | **nothing** | `locale-style.test.ts` reads `locales/*.json` and has never been able to open a database row, so the largest body of prose a hero reads is the one body nothing checks. 0047 and 0057 emptied it by hand; nothing stops it refilling |
| Sentence case | **nothing, on purpose** | a machine needs a proper-noun list to judge a French title, and a list like that gets widened to land a build. See § 6 |
| Dash *density* once the dash is gone | **nothing** | a page of nothing but short sentences reads as generated too |

### The blind spots are the point

The dash rule reaches every reader-facing file, the store listing and its published release notes
included, plus `app.json` and `locales/native/`: the widget picker and the iOS permission prompt
are reader surfaces that `locales/*.json` cannot see. The others stop at `locales/*.json`, so **the apostrophe, the
ellipsis and the register are unchecked everywhere else**, and a new page that starts carrying
prose is a blind spot until someone adds it to `readerFacingFiles()` in the test.

And the rules at the bottom of the table are not oversights. A machine can count dashes; it cannot
tell an antithesis that earns its place from the thirty-fourth one in a row. That judgement is the
reason a person still reads the copy.

---

## Before shipping a batch of copy

1. **Count before you rewrite.** How many strings on this screen have the same shape? That number
   is usually the whole finding.
2. **Read the French out loud.** The lone hinge and the contrastive negation both survive silent
   reading and both die when spoken.
3. **For each negation, ask what the sentence is about without it.** If the answer is "nothing",
   the sentence was the figure.
4. **Run `npm test`.** The ratchets above catch what they can, and they fail loudly with the
   offending key and its first seventy characters.

---

## Related

- [positioning.md](positioning.md): the tone these rules serve
- [../gameplay/villagers.md](../gameplay/villagers.md): the seven sentence shapes, and the count that found them
- [../CONTRIBUTING.md](../CONTRIBUTING.md): conventions for the wiki itself
