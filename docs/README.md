---
title: Bati — Documentation
type: category
status: active
updated: 2026-12-03
related: [meta/wiki-protocol.md, CONTRIBUTING.md]
---

# Bati — Documentation

> Train like a hero, build like a king.

Single, up-to-date entry point for all Bati (fitness RPG) documentation.

> 🧠 **This folder is maintained as an [LLM wiki](meta/wiki-protocol.md)** (Karpathy pattern): an agent
> keeps pages cross-linked, consistent, and current. This README is the **catalog** —
> read it first. Protocol → [wiki-protocol.md](meta/wiki-protocol.md) ·
> conventions → [CONTRIBUTING.md](CONTRIBUTING.md) · source inbox → [raw/](raw/README.md).

---

## 🚀 Start Here

| Doc | What it covers |
| --- | --- |
| [vision.md](product/vision.md) | Product philosophy, core loop |
| [positioning.md](product/positioning.md) | Register, platform, positioning, principles |
| [roadmap.md](planning/roadmap.md) | ⭐ North star, guardrails, and everything still unfinished |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | How to contribute to the codebase |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to contribute to **this docs wiki** |

---

## 🧭 Product & Vision — [product/](product/README.md)

| Doc | What it covers |
| --- | --- |
| [vision.md](product/vision.md) | Vision, core loop |
| [positioning.md](product/positioning.md) | Product doc (register / platform / principles) |
| [user-guide.md](product/user-guide.md) | Non-technical product guide + navigation map |
| [feature-overview.md](product/feature-overview.md) | Features overview |
| [writing.md](product/writing.md) | How a sentence is built: punctuation, register, and which rules a test holds |
| [lore.md](product/lore.md) | The lore v5: world, voices, protections |

## 🗺️ Planning & Roadmap — [planning/](planning/README.md)

| Doc | What it covers |
| --- | --- |
| [roadmap.md](planning/roadmap.md) | ⭐ The only planning page — guardrails, open work, parking lot, closed decisions |
| [play-health-connect.md](store/play-health-connect.md) | Play Console: Health Connect declaration and Data safety answers, ready to paste (W-04) |

## 🎮 Gameplay Systems — [gameplay/](gameplay/README.md)

| Doc | What it covers |
| --- | --- |
| [quests.md](gameplay/quests.md) | Workout templates |
| [expeditions.md](gameplay/expeditions.md) | Walking, running, riding: the goal, the leagues, the road |
| [adventures.md](gameplay/adventures.md) | Multi-quest campaigns |
| [boss-fights.md](gameplay/boss-fights.md) | Boss fight mechanics |
| [session-flow.md](gameplay/session-flow.md) | Active workout flow + implementation spec |
| [progression.md](gameplay/progression.md) | XP, derived village, flame — the loot loop |
| [statistics-progress.md](gameplay/statistics-progress.md) | Statistics & progress (4 derived views) |
| [coach-planning.md](gameplay/coach-planning.md) | Coach: weekly goal, weak-area & rest nudges |

## 🎨 Design & UI — [design/](design/README.md)

| Doc | What it covers |
| --- | --- |
| [design-system.md](design/design-system.md) | ⭐ Single source of truth: tokens, rules, decision order |
| [ui-checklist.md](design/ui-checklist.md) | UI/UX merge-gate checklist |
| [exercise-colors.md](design/exercise-colors.md) | Muscle → color mapping |

## 🛠️ Technical — [architecture/](architecture/README.md)

| Doc | What it covers |
| --- | --- |
| [technical-architecture.md](architecture/technical-architecture.md) | Tech stack, project structure |
| [database-api.md](architecture/database-api.md) | Database API reference (Drizzle) |
| [performance.md](architecture/performance.md) | RN performance best practices & antipatterns |
| [adding-a-language.md](architecture/adding-a-language.md) | Every surface a new language touches, in order, and the tests that hold each |
| [data-safety.md](architecture/data-safety.md) | The gates that protect a hero's data at an update, and how to write a migration under them |
| [exercise-ownership.md](architecture/exercise-ownership.md) | Seed content vs hero content in one table: name partition, retirement, migration rule |
| [quality-rules.md](architecture/quality-rules.md) | The bug behind each of AGENTS.md's quality rules |
| [strictness.md](architecture/strictness.md) | tsconfig flags, Biome domains, the GritQL plugins, `jest.setup.ts` |
| [ci-gates.md](architecture/ci-gates.md) | Every CI gate and git hook, why it exists and how to run it by hand |
| [wiki-protocol.md](meta/wiki-protocol.md) | How this docs folder is maintained as an LLM wiki |

## 📐 Feature Designs — [designs/](designs/)

One page per feature that needed deciding before it needed writing. They record the approaches
refused as well as the one taken, which is the half a commit message never keeps.

| Doc | What it covers |
| --- | --- |
| [multiplayer/](designs/multiplayer/STATE.md) | Lot 0: the QR scanner with no Google code, the sealed envelope, the sealed link, pairing |
| [p2p-sync/](designs/p2p-sync/STATE.md) | Device-to-device sync on the same Wi-Fi, after Syncthing (issue #232): spec and audit |
| [expeditions.md](designs/expeditions.md) | Walking, running, riding: two currencies that cannot be exchanged, and the road they build |
| [gps-without-google.md](designs/gps-without-google.md) | The local Expo module on Android's `LocationManager`, and why `INTERNET` came back |
| [map-immersion.md](designs/map-immersion.md) | The map style, and the one tile host |
| [error-breadcrumbs.md](designs/error-breadcrumbs.md) | `reportError` and what reaches a feedback mail |
| [warmup-prep.md](designs/warmup-prep.md) | The wait before the first warm-up movement and the start screen, 10 s or GO (the sword it replaced) |
| [rappels.md](designs/rappels.md) | Local training reminders: your days, your hour, six promises not to nag, and no Firebase |
| [animations-pilot-v3-report.md](designs/animations-pilot-v3-report.md) | Exercise illustrations pilot: key poses, flip-books vs video, cost per pose, what blocked; outcome: one comic page per exercise |

## 🖼️ Content & Assets — [content/](content/README.md)

| Doc | What it covers |
| --- | --- |
| [content-generation.md](content/content-generation.md) | Full content spec (exercises, quests, adventures) |
| [content-quick-reference.md](content/content-quick-reference.md) | Developer integration guide (asset map) |
| [workout-best-practices.md](content/workout-best-practices.md) | Workout design & balancing |
| [image-style-prompt.md](content/image-style-prompt.md) | Base style prompt (used by scripts) |

## 📱 Screen Specs — [screens/](screens/README.md)

See [`screens/`](screens/README.md) — one spec per screen (home, quests, session, village, treasury, …).

---

## 📝 Terminology

| Term | Definition |
| --- | --- |
| **Quest** | Single workout template |
| **Adventure** | Multi-quest campaign |
| **Session** | Active workout |
| **Boss** | Epic challenge with HP |
| **Village** | Your fitness fingerprint (derived, read-only — see [progression.md](gameplay/progression.md)) |
| **Expedition** | A session that leaves the walls: walking, running or riding, measured in ground covered |
| **League** | 1000 m of ground covered on an expedition. Never a rep, never a work unit, never boss damage |
| **High Road** | The village building leagues raise, and the only one no amount of lifting can level |
| **Flame** | Consistency streak — days the weekly quota held, rest days included |
| **XP** | Experience points |
