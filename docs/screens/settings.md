---
title: Settings
type: screen
route: /settings
status: active
updated: 2026-07-14
related: [credits.md, home.md]
sources: [app/settings.tsx]
---

# Settings (`/settings`)

## Purpose

Settings is where you personalize the experience.

## Main features on this page

- **Language preference**: switch between English and French.
- **User preferences**: adjust the way the app feels for you.

## Visual rules

- Settings rows should feel like a tidy preference panel.
- Discord, the website and the source code sit under the feedback row. The Play build leaves the source code out: its page leads to the APKs.
- The avatar picker should stay readable and predictable.
- Secondary values should support, not compete with, the labels.
- Section headers (Avatar, Preferences, Backup, Reminder) are the shared `SectionLabel`: 12/700,
  1.5 tracking, ash, upper case.

## Typical user actions

- Change language.
- Review or tweak preferences.

## Implementation note

The settings screen now follows the shared dark surface vocabulary so the preference rows and avatar picker feel calmer and more consistent.
