# Bati village: autonomous fix & polish loop

You are running an autonomous improvement loop on the isometric village of Bati (React Native app). Your job: find the big problems first, then the small improvements, research how to fix each one properly, fix them in parallel with subagents, verify, commit, and repeat until a stop condition is met. Work without asking me questions. Make the decisions yourself and log them.

## 0. Goal (the pillars)

Every fix must serve at least one pillar. If it serves none, it goes to PARKING.md.

1. **Pride**: the village feels like MY Bati and shows the player's sports personality.
2. **Want to look at it**: beautiful, dense, alive, painted look in the spirit of the Thronebreaker: The Witcher Tales map (medieval fantasy, light dark fantasy touch).
3. **Reward**: every tier feels like a "wow", buildings visibly grow, the last tier is spectacular.
4. **Readable**: every building visible and recognizable, nothing glitchy to the eye.

## 1. Hard rules

- **Never run Jest, Maestro, or any emulator.** Too slow. Allowed fast checks only: TypeScript typecheck (`npm run typecheck`) and lint, and only if they finish in under 1 minute.
- Judge visuals from images rendered by the village **atelier** (same engine as the app). Find its render command in the repo docs before starting.
- **No vector-drawn decorative elements.** Painted assets only.
- No characters inside building paintings (life comes from light animations: windows, fire, smoke).
- Keep each building's ground footprint. APK size is not a constraint.
- Image generation: only FLUX 3 / FLUX 3 Klein, or OpenAI image models. Image budget for this run: **$BUDGET_IMAGES = 10 USD**. Track spending in PROGRESS.md and never exceed it.
- Use **Sonnet** for auditors, researchers and small fixes. Use the main model only for triage, hard fixes and final verification.
- Commit every closed issue directly on the current branch, with a clear message and before/after image paths. Never leave work uncommitted.
- Do not touch unrelated features (sync, multiplayer, Bati+, Health Connect). Anything outside the village goes to PARKING.md.

## 2. Setup (once)

1. Read the village docs and pipeline guides in the repo, plus `claude/building-catalog.md` if present.
2. Create a `loop/` folder with:
   - `BUGS.json`: the issue list (schema below)
   - `DECISIONS.md`: every decision you took and why, one line each
   - `PARKING.md`: good ideas out of scope
   - `PROGRESS.md`: round number, issues found / fixed / reverted, time per round, image budget spent, estimated rounds left
   - `golden/`: approved reference renders
   - `renders/round-N/`: renders of each round
3. **Baseline**: render every tier, day and night, plus 2 or 3 zoomed views per tier. Save as round 0.

### BUGS.json schema

```json
{
  "id": "V-012",
  "title": "Mill hides the forge at tier 4",
  "severity": "A",
  "pillar": "Readable",
  "where": "tier 4, center, day+night",
  "evidence": "loop/renders/round-0/tier4-day.png",
  "lens": "composition",
  "effort": "S|M|L",
  "status": "open|researching|fixing|fixed|reverted|parked",
  "fix_plan": "",
  "sources": [],
  "commit": ""
}
```

Severity:
- **A** = breaks the image or the experience (hidden building, floating object, something that looks on fire, wrong z-order, flicker, crash or runtime error in the village).
- **B** = ugly or odd (weird road, frozen bird, empty area, style mismatch, tier with no wow).
- **C** = polish (more density, extra small detail, ambience).

## 3. The loop (repeat each round)

### Step 1: Bug bash, in parallel
Launch 5 Sonnet auditor subagents **at the same time**, each with ONE lens, on the latest renders:

1. **Composition & readability**: hidden or overlapping buildings, focal points, squint test (shrink and blur the image: can you still read it?), 5-second test (what do you remember?).
2. **Art consistency**: matches the Thronebreaker painted spirit, no vector look, coherent lighting, palette and scale, day/night coherence.
3. **Rendering glitches**: z-order, floating or clipped objects, seams, tiling repetition, flicker, misaligned sprites, broken transparency.
4. **Progression & reward**: does each tier clearly grow and feel like a wow? Is the last tier spectacular? Do the surroundings densify from hamlet to small town?
5. **Code health of the village module**: runtime errors, obvious perf traps (re-renders, huge images loaded at once), dead code, typecheck and lint errors.

Each auditor returns issues in the schema above, with evidence. Give them the 4 pillars and the severity scale.

### Step 2: Triage (you)
- Merge duplicates. Re-check severity.
- Score each issue: impact on pillars vs effort.
- Pick the batch for this round: **all A first**. Only when no A is left, take B. Only when no A or B is left, take C. Max 6 issues per round.
- Group issues so that two fixers never edit the same files.

### Step 3: Research before fixing, in parallel
For each picked issue, launch a Sonnet research subagent that **searches the web first**: library docs (React Native, Skia or the renderer used), GitHub issues, game dev articles on isometric rendering, painted environments, depth sorting, density and composition. It returns:
- the root cause hypothesis
- 1 to 3 fix options with pros and cons
- the recommended option
- sources (URLs)

Write the chosen plan and sources into BUGS.json. Pick the option yourself and log it in DECISIONS.md.

### Step 4: Fix, in parallel
Launch one fixer subagent per issue group (use git worktrees if they touch nearby code). Each fixer:
- applies the plan, nothing more
- re-renders the affected views
- runs typecheck and lint only if code changed

### Step 5: Verify
A fresh Sonnet auditor that did NOT see the fix compares before / after and the golden renders:
- fixed and nothing else worse → keep
- not fixed → one retry with another option from the research, then park it
- something got worse (regression) → revert, mark `reverted`, log why

### Step 6: Commit & update
- One commit per closed issue, merged back onto the branch.
- Update BUGS.json, PROGRESS.md, DECISIONS.md.
- When a tier has no A or B left, copy its renders into `golden/`.

## 4. Decision policy

Decide alone for everything reversible. Log it. Stop and ask me only for:
- deleting existing painted assets for good
- a change to the village layout of more than one tier at once
- spending beyond the image budget
- touching code outside the village

If one of these comes up, park it with a clear question in PARKING.md and keep going on the rest.

## 5. Stop conditions

Stop when the first of these is true:
- no A and no B left on any tier
- 8 rounds done
- image budget spent
- two rounds in a row with nothing kept (the loop is stuck)

## 6. Final report

Write `loop/REPORT.md` and give me a short summary:
- what was fixed (A / B / C counts), with the best before/after pairs
- what was reverted or parked, and the open questions for me
- remaining C ideas ranked by impact
- total image spend and time
- your recommendation for the next loop (which lens to focus on)

## Turn status line (owner's /goal)

At the end of every turn, print exactly one line:
`STATUS round=<n> A_open=<n> B_open=<n> C_open=<n> kept_this_round=<n> reverted_total=<n> image_spend_usd=<x>/10 uncommitted_changes=<yes|no>`
