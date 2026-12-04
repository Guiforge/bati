---
title: Architecture & Technical Reference
type: category
status: active
updated: 2026-12-03
related: [../README.md]
---

# Architecture & Technical Reference

> Tech stack, project structure, and the database API.

## Pages

- [technical-architecture.md](technical-architecture.md) — Tech stack, project structure
- [database-api.md](database-api.md) — Database API reference (Drizzle)
- [performance.md](performance.md) — RN performance best practices & antipatterns for this stack
- [backup-and-sync.md](backup-and-sync.md) — the four copies of a hero's history, the key that seals them, and device sync
- [adding-a-language.md](adding-a-language.md) — every surface a new language touches, and the tests that go red until it is there
- [data-safety.md](data-safety.md) — the gates around an update: golden hero, destructive-SQL guard, one migration per release, the copy before a migration, the real-APK upgrade check, the protect card
- [exercise-ownership.md](exercise-ownership.md) — seed content and hero content share one table: the name partition, retirement, and the one rule every migration obeys

- [quality-rules.md](quality-rules.md) — the bug behind each of AGENTS.md's quality rules
- [strictness.md](strictness.md) — tsconfig flags, Biome domains, the GritQL plugins, `jest.setup.ts`
- [ci-gates.md](ci-gates.md) — every CI gate and git hook, why it exists and how to run it by hand

## Related

- [../meta/wiki-protocol.md](../meta/wiki-protocol.md) — how this wiki is maintained
