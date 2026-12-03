#!/bin/bash
# Block the Bash commands that have already destroyed work in this repo. Each one is a rule an
# agent was told and forgot; a hook does not forget.
#
# - git checkout -- <path> / git checkout . / git restore <path>: discards uncommitted edits,
#   including the user's, who edits the same tree in parallel. A test then goes green on the
#   wrong code. Revert your own change with an Edit instead.
# - git stash pop / apply: on a clean tree it pops an *old* WIP stash the user keeps on purpose.
# - maestro test without --device: Maestro ignores ANDROID_SERIAL and picks any device. It once
#   ran clearState on the USB phone and wiped its dev app.
# - adb uninstall / pm uninstall / pm clear on com.guiforge.bati (not .dev): deletes the hero's
#   SQLite database, the one fix for INSTALL_FAILED_UPDATE_INCOMPATIBLE that AGENTS.md forbids.
#   `uninstall -k <pkg>` keeps the data and is let through. This stops the common mistake, not
#   every path to the data: `run-as … rm`, `rm -rf /data/data/…` or a package in a variable pass.
#   A heredoc line that spells the command out is blocked too, since lines are checked one by one.
#
# Exit 2 sends the reason back to Claude and cancels the call. The user's own shell is untouched.

cmd=$(jq -r '.tool_input.command // empty')
[ -z "$cmd" ] && exit 0

block() {
  echo "BLOCKED by .claude/hooks/guard-bash.sh: $1" >&2
  exit 2
}

# One segment per simple command, so a flag in one does not excuse another.
while IFS= read -r seg; do
  if grep -qE '(^|[[:space:]/])git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+checkout([[:space:]].*)?[[:space:]](--|\.)([[:space:]]|$)' <<<"$seg"; then
    block "git checkout of paths discards uncommitted work (yours and the user's). Undo your own edit with Edit, or ask."
  fi
  if grep -qE '(^|[[:space:]/])git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+restore([[:space:]]|$)' <<<"$seg" &&
    { ! grep -qE '(--staged|-S)([[:space:]]|$)' <<<"$seg" || grep -qE '(--worktree|-W)([[:space:]]|$)' <<<"$seg"; }; then
    block "git restore of the working tree discards uncommitted work. Use 'git restore --staged' to unstage, Edit to undo your own change, or ask."
  fi
  if grep -qE '(^|[[:space:]/])git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+stash[[:space:]]+(pop|apply)([[:space:]]|$)' <<<"$seg"; then
    block "the user keeps WIP in stashes; pop/apply on a clean tree restores an old one. Compare with 'git stash show -p' or a worktree, or ask."
  fi
  if grep -qE '(^|[[:space:]/])maestro[[:space:]]+(.*[[:space:]])?test([[:space:]]|$)' <<<"$seg" &&
    ! grep -qE -- '--device([^[:alnum:]_-]|$)' <<<"$seg"; then
    block "maestro test needs --device <serial> (it ignores ANDROID_SERIAL and may pick the USB phone). Use the emulator: --device emulator-5554."
  fi
  # The command itself, not the words: a commit message about the rule must still go through.
  # A trailing ` # …` comment is dropped first, so `# -k` cannot excuse anything.
  code=$(sed -E 's/(^|[[:space:]])#.*//' <<<"$seg")
  if grep -qE '(^|[[:space:]"'\''])(adb([[:space:]]+-[sdeHP]([[:space:]]+[^[:space:]-][^[:space:]]*)?)*[[:space:]]+uninstall|pm[[:space:]]+(uninstall|clear)|cmd[[:space:]]+package[[:space:]]+(uninstall|clear))[[:space:]]' <<<"$code" &&
    grep -qE 'com\.guiforge\.bati([^.[:alnum:]_]|$)' <<<"$code" &&
    ! grep -qE 'uninstall[[:space:]]+([^[:space:]]+[[:space:]]+)*-k[[:space:]]+([^[:space:]]+[[:space:]]+)*["'\'']?com\.guiforge\.bati' <<<"$code"; then
    block "uninstalling or clearing com.guiforge.bati deletes the hero's SQLite database. The dev build installs beside it as com.guiforge.bati.dev (plugins/withAndroidLocalAppId.js); 'pm clear com.guiforge.bati.dev' is fine. Ask before touching the release app."
  fi
done < <(sed -E 's/(&&|\|\||;|\|)/\n/g' <<<"$cmd")

exit 0
