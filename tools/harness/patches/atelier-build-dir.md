# Patch before the first run: one web build per worktree

The atelier builds the web app into `node_modules/.cache/atelier-web`. Worktrees share the main
checkout's `node_modules` through a symlink, so two parallel visual tasks would build into the same
folder and `--no-build` would capture another worktree's code. The harness gives each session its
own folder in `ATELIER_BUILD`; the atelier must read it.

In `scripts/atelier/atelier.js`, replace

```js
const BUILD = path.join(ROOT, "node_modules/.cache/atelier-web");
```

with

```js
// The harness gives each worktree its own build folder (tools/harness/patches/atelier-build-dir.md).
const BUILD = process.env.ATELIER_BUILD ?? path.join(ROOT, "node_modules/.cache/atelier-web");
```

Then prove a worktree can build and capture (Metro may refuse a `node_modules` that is a symlink
pointing outside the worktree):

```bash
git worktree add ../bati-harness/try feat/village-engine
ln -s "$PWD/node_modules" ../bati-harness/try/node_modules
(cd ../bati-harness/try && ATELIER_BUILD=$PWD/.cache/atelier-web node scripts/atelier/atelier.js render --tier 1 --light jour --out /tmp/try)
ls -l /tmp/try
git worktree remove --force ../bati-harness/try
```

If Metro refuses the symlink ("not watched", "Failed to get the SHA-1"), add to `metro.config.js`:

```js
config.watchFolders = [...(config.watchFolders ?? []), fs.realpathSync(path.join(__dirname, "node_modules"))];
```
