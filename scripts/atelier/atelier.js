#!/usr/bin/env node
// The atelier: the village as images, drawn by the app's own components in a headless browser.
// No emulator, no Metro server. Commands and examples: docs/designs/village/PIPELINE.md, section 6.
//
//   node scripts/atelier/atelier.js render --tier 6 --light nuit
//   node scripts/atelier/atelier.js strip --light jour
//   node scripts/atelier/atelier.js sheet forge --light jour
//   node scripts/atelier/atelier.js clip --tier 6 --seconds 6 --fps 10
//   node scripts/atelier/atelier.js check --tier 1,6,12
//
// Common options: --out DIR, --no-build (reuse the last build), --query 'a=1&b=2' (any dev-iso param),
// --dpr N (capture scale, default 2.625; check keeps 2.625 for its device-px numbers).

const { execFileSync, spawn, spawnSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../..");
// A plain constants file, so Node strips the types and loads it as it is.
const { MAX_BUILDING_LEVEL } = require(path.join(ROOT, "constants/buildingLevels.ts"));
const CACHE = process.env.ENGINE_CACHE ?? path.join(ROOT, "node_modules/.cache");
const BUILD = process.env.ATELIER_BUILD ?? path.join(CACHE, "atelier-web");

// Playwright lives in tools/atelier, out of the root lockfile F-Droid installs (npm run atelier:setup).
const PLAYWRIGHT =
  process.env.ATELIER_PLAYWRIGHT ?? path.join(ROOT, "tools/atelier/node_modules/playwright-core");

/** `--keep`: where the long-lived atelier (serve) says how to reach it. */
const KEEP_FILE = path.join(CACHE, "atelier-keep.json");
/** Created exclusively by the one caller that starts a serve, so concurrent first calls start one. */
const KEEP_CLAIM = `${KEEP_FILE}.claim`;

/** The calibration phone: 1080x2400 at 420 dpi. PIPELINE.md section 6 has the numbers. */
const DPR_REF = 2.625;
let DPR = DPR_REF; // --dpr overrides the capture scale only; the clip stays the calibration phone in CSS px
const VIEW = { width: 412, height: 915 };
const CLIP = { x: 0, y: 0, width: 1080 / DPR_REF, height: 2400 / DPR_REF };
// A page waits this long under harness load (two heavy commands at once); a real hang still fails.
const PAGE_WAIT_MS = 120000;
/** A fixed day: `useJour` and the wave number read the clock, so the same state gives the same image. */
const JOUR_FIXE = "2026-11-04T15:00:00Z";
let HEURE = null; // --at HH:MM: the same day, at that local time (Node and Chromium share the host's zone)
const instantFixe = () => new Date(HEURE ? `2026-11-04T${HEURE}:00` : JOUR_FIXE);
const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ttf": "font/ttf",
};

function git(...args) {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
}

/** `abc1234` or `abc1234-dirty`: what an output's name says about the tree that drew it. */
function versionArbre() {
  const dirty = git("status", "--porcelain") !== "";
  return `${git("rev-parse", "--short", "HEAD")}${dirty ? "-dirty" : ""}`;
}

/** Changes whenever the tree does: the last build is good while this has not moved. */
function empreinteArbre() {
  return crypto
    .createHash("sha1")
    .update(git("rev-parse", "HEAD"))
    .update(git("diff", "HEAD"))
    .update(git("status", "--porcelain"))
    .digest("hex");
}

function construire() {
  const temoin = path.join(BUILD, ".empreinte");
  const empreinte = empreinteArbre();
  if (fs.existsSync(temoin) && fs.readFileSync(temoin, "utf8") === empreinte) return;
  const t = Date.now();
  if (process.env.ENGINE_CACHE)
    fs.mkdirSync(path.join(process.env.ENGINE_CACHE, "metro-tmp"), { recursive: true });
  const r = spawnSync(
    "npx",
    ["expo", "export", "--platform", "web", "--dev", "--output-dir", BUILD],
    {
      cwd: ROOT,
      // Metro's transform cache lives in the temp dir and is shared by every checkout: it bakes the
      // router's absolute app root into node_modules files, so another worktree's build comes out empty.
      env: {
        ...process.env,
        ATELIER_WEB: "1",
        ...(process.env.ENGINE_CACHE && {
          TMPDIR: path.join(process.env.ENGINE_CACHE, "metro-tmp"),
        }),
      },
      encoding: "utf8",
    },
  );
  if (r.status !== 0) {
    console.error(`${r.stdout}\n${r.stderr}`.slice(-3000));
    throw new Error("atelier: the web export failed");
  }
  fs.writeFileSync(temoin, empreinte);
  console.log(`build ${Math.round((Date.now() - t) / 1000)} s`);
}

function serveur() {
  const srv = http.createServer((q, r) => {
    let f = path.join(BUILD, decodeURIComponent(q.url.split("?")[0]));
    if (!f.startsWith(BUILD) || !fs.existsSync(f) || fs.statSync(f).isDirectory())
      f = path.join(BUILD, "index.html");
    r.writeHead(200, { "content-type": MIME[path.extname(f)] ?? "application/octet-stream" });
    fs.createReadStream(f).pipe(r);
  });
  return new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok(srv)));
}

// The map's own signal (SPEC, The atelier bridge): every image host of the first frame loaded.
const armerPret = () => {
  window.__batiReady = false;
  window.__BATI__.ready().then(() => {
    window.__batiReady = true;
  });
};
const pret = () => window.__batiReady === true;
/** The opening fade (VillageMap) is over: the camera is fully opaque. */
const fonduFini = () => {
  const cam = document.querySelector('[data-testid="village-camera"]');
  return cam !== null && getComputedStyle(cam).opacity === "1";
};

/** Images loaded (the bridge's ready()), then the opening fade over. */
async function attendre(page, faux, query) {
  await page.waitForFunction(() => globalThis.__BATI__ !== undefined, null, {
    timeout: PAGE_WAIT_MS,
  });
  await page.evaluate(armerPret);
  if (faux) {
    // Real time first, so the fake clock's steps do not depend on the machine; the first frame itself
    // needs a few timers (React's scheduler), so a slow load then gets fixed fake steps.
    for (let i = 0; i < 400 && !(await page.evaluate(pret)); i++) {
      if (i < 100) await page.waitForTimeout(50);
      else await page.clock.runFor(100);
    }
    if (!(await page.evaluate(pret))) throw new Error(`atelier: images never loaded on ${query}`);
    for (let i = 0; i < 100 && !(await page.evaluate(fonduFini)); i++) {
      await page.clock.runFor(100);
    }
    if (!(await page.evaluate(fonduFini)))
      throw new Error(`atelier: the map never faded in on ${query}`);
  } else {
    await page.waitForFunction(() => window.__batiReady === true, null, { timeout: PAGE_WAIT_MS });
    await page.waitForFunction(fonduFini, null, { timeout: PAGE_WAIT_MS });
  }
}

/**
 * Runs `corps(ouvrir, page)` with a phone-sized page; `ouvrir(query)` opens one dev-iso state and waits for it.
 * `faux`: the page runs on Playwright's fake clock, paused, and only moves when `page.clock.runFor`
 * says so (the `clip` and `check` commands). Time then depends on the calls, not on the machine.
 */
async function avecPage(corps, { faux = false } = {}) {
  const { chromium } = require(PLAYWRIGHT);
  const garde = options.keep ? await relier(chromium) : null;
  const srv = garde ? null : await serveur();
  const port = garde ? garde.port : srv.address().port;
  const nav = garde ? garde.nav : await chromium.launch();
  try {
    // the page's clock zone is the host's, so --at means the same time to Node and to the page (baselines assume the host zone)
    const timezoneId = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const ctx = await nav.newContext({ viewport: VIEW, deviceScaleFactor: DPR, timezoneId });
    const page = await ctx.newPage();
    if (faux) {
      await page.clock.install({ time: instantFixe() });
      await page.clock.pauseAt(new Date(instantFixe().getTime() + 1000));
    } else await page.clock.setFixedTime(instantFixe());
    const erreurs = [];
    page.on("pageerror", (e) => erreurs.push(String(e.stack ?? e).slice(0, 600)));
    const ouvrir = async (query) => {
      erreurs.length = 0;
      await page.goto(`http://127.0.0.1:${port}/?${query}`);
      await page.waitForLoadState("networkidle", { timeout: 60000 });
      await attendre(page, faux, query);
      if (erreurs.length) throw new Error(`atelier: the page failed on ${query}\n${erreurs[0]}`);
    };
    return await corps(ouvrir, page);
  } finally {
    await nav.close(); // a connected browser only disconnects: the kept one lives on
    srv?.close();
  }
}

/** 3 is "skipped, no browser" (SPEC.md, The CLI), so the engine CLI can pass it through. Checked before the build, which takes minutes. */
function verifierNavigateur() {
  let raison = null;
  if (!fs.existsSync(PLAYWRIGHT)) raison = `no Playwright at ${PLAYWRIGHT}`;
  else {
    const exe = require(PLAYWRIGHT).chromium.executablePath();
    if (!fs.existsSync(exe)) raison = `no Chromium at ${exe}`;
  }
  if (raison) {
    process.stderr.write(`${raison}, run npm run atelier:setup\n`);
    process.exit(3);
  }
}

function lireFichier() {
  try {
    return JSON.parse(fs.readFileSync(KEEP_FILE, "utf8"));
  } catch {
    return null; // no file, or half written
  }
}

/** The kept atelier's file when it serves this BUILD, else null. */
const lireGarde = () => {
  const k = lireFichier();
  return k?.build === BUILD ? k : null;
};

async function brancher(chromium) {
  const k = lireGarde();
  if (!k) return null;
  try {
    return { nav: await chromium.connect(k.ws), port: k.port };
  } catch {
    return null; // a dead serve
  }
}

/** `--keep`: the browser and the server of a running `serve` of this build, started when there is none. */
async function relier(chromium) {
  const deja = await brancher(chromium);
  if (deja) return deja;
  let claim = true;
  try {
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(KEEP_CLAIM, String(process.pid), { flag: "wx" });
  } catch {
    claim = false; // another caller is starting one: wait for its file
  }
  if (claim) {
    fs.rmSync(KEEP_FILE, { force: true });
    spawn(process.execPath, [__filename, "serve"], { detached: true, stdio: "ignore" }).unref();
  }
  for (let i = 0; i < 300; i++) {
    await new Promise((ok) => setTimeout(ok, 100));
    const k = await brancher(chromium);
    if (k) return k;
  }
  fs.rmSync(KEEP_CLAIM, { force: true });
  throw new Error("atelier: the kept atelier did not start in 30 s");
}

/** The long-lived atelier: the static server and a browser server, until 10 minutes with no request. */
async function servir() {
  const { chromium } = require(PLAYWRIGHT);
  const srv = await serveur();
  const bs = await chromium.launchServer();
  let dernier = Date.now();
  srv.on("request", () => {
    dernier = Date.now();
  });
  const ws = bs.wsEndpoint();
  const fin = async () => {
    // the file may already be another serve's (another build): only remove our own
    if (lireFichier()?.ws === ws) fs.rmSync(KEEP_FILE, { force: true });
    await bs.close();
    process.exit(0);
  };
  process.on("SIGTERM", fin);
  fs.writeFileSync(
    KEEP_FILE,
    JSON.stringify({ ws, port: srv.address().port, build: BUILD, pid: process.pid }),
  );
  fs.rmSync(KEEP_CLAIM, { force: true });
  // shortcut: idle means no page load for 10 minutes, a capture longer than that dies mid-way; raise it if one ever does
  setInterval(() => {
    if (Date.now() - dernier >= 600000) fin().catch(() => process.exit(1));
  }, 10000);
}

/** `stop`: ends the kept atelier (its serve closes the browser and removes the file). */
function arreter() {
  const pid = lireFichier()?.pid;
  if (!pid) console.error("atelier: no kept atelier running");
  try {
    process.kill(pid, "SIGTERM");
  } catch {
    // already gone: the file below was stale
  }
  fs.rmSync(KEEP_FILE, { force: true });
  fs.rmSync(KEEP_CLAIM, { force: true });
}

const capture = (page, fichier) => page.screenshot({ path: fichier, clip: CLIP });

/** One image from several: drawn by the browser, so no image library is needed. */
async function planche(page, images, fichier, { largeur, colonnes, legendes = [] }) {
  const cases = images
    .map((f, i) => {
      const data = fs.readFileSync(f).toString("base64");
      const leg = legendes[i] ?? "";
      return `<figure><img src="data:image/png;base64,${data}"><figcaption>${leg}</figcaption></figure>`;
    })
    .join("");
  await page.setViewportSize({ width: colonnes * largeur, height: 600 });
  await page.setContent(
    `<style>body{margin:0;background:#0F1518;display:grid;grid-template-columns:repeat(${colonnes},${largeur}px)}
     figure{margin:0;position:relative}img{width:${largeur}px;display:block}
     figcaption{position:absolute;left:6px;top:6px;font:bold 13px sans-serif;color:#fff;background:#0F1518cc;padding:2px 6px}</style>${cases}`,
  );
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  const png = path.extname(fichier) === ".png";
  await page.screenshot({
    path: fichier,
    fullPage: true,
    ...(png ? { type: "png" } : { type: "jpeg", quality: 88 }),
  });
  await page.setViewportSize(VIEW);
}

const options = { keep: false }; // set by main

function lireOptions(argv) {
  const o = { positionnels: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--no-build") o.noBuild = true;
    else if (a === "--day-only" || a === "--keep") o[a.slice(2)] = true;
    else if (a.startsWith("--")) o[a.slice(2)] = argv[++i];
    else o.positionnels.push(a);
  }
  return o;
}

/** docs/designs/village/<track>/scratch/atelier, the track read from the branch's name. */
function dossierSortie(o) {
  const piste = git("rev-parse", "--abbrev-ref", "HEAD").replace(/^track-/, "");
  const d = path.resolve(o.out ?? path.join(ROOT, `docs/designs/village/${piste}/scratch/atelier`));
  fs.mkdirSync(d, { recursive: true });
  return d;
}

/** A dev-iso link: no `ambiance` when there is no light (the clock decides), `jourseul` with --day-only. */
const lien = (base, lumiere, o) =>
  `${base}${lumiere ? `&ambiance=${lumiere}` : ""}&nu=1&fige=1${o["day-only"] ? "&jourseul=1" : ""}${o.query ? `&${o.query}` : ""}`;
const lienCarte = (tier, lumiere, o) => lien(`palier=${tier}`, lumiere, o);

/** --t: the map's clock moves only through the bridge, then two frames draw the result. */
async function avancerTemps(page, o) {
  if (o.t === undefined) return;
  await page.evaluate((ms) => globalThis.__BATI__.advanceTime(ms), Number(o.t));
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.evaluate(
    () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))),
  );
}

/** The stage (visual of the body) of the building the page draws. */
const stadeDe = (page) =>
  page.evaluate(() => {
    const e = globalThis.__BATI__.state().scene.layers.objects.find((x) => x.kind === "building");
    return e?.slot.find((sl) => sl.part === "body")?.visual;
  });

const COMMANDES = {
  async render(o, sortie, v) {
    // the legacy CLI draws by day; with --at the clock decides, unless --light says otherwise
    const lumiere = o.light ?? (o.at ? undefined : "jour");
    const seul = o.bld !== undefined;
    const tier = o.tier ?? "12";
    const nom = seul ? `${o.bld}-r${o.rang}` : `t${tier}`;
    const f = o.file ?? path.join(sortie, `render-${nom}-${lumiere ?? "heure"}-${v}.png`);
    await avecPage(async (ouvrir, page) => {
      const t = Date.now();
      await ouvrir(
        seul ? lien(`bld=${o.bld}&rang=${o.rang}`, lumiere, o) : lienCarte(tier, lumiere, o),
      );
      await avancerTemps(page, o);
      await capture(page, f);
      console.log(`${Date.now() - t} ms`);
    });
    return f;
  },

  async strip(o, sortie, v) {
    const lumiere = o.light ?? "jour";
    const tiers = Array.from({ length: 12 }, (_, i) => i + 1);
    const f = path.join(sortie, `strip-${lumiere}-${v}.jpg`);
    await avecPage(async (ouvrir, page) => {
      const t = Date.now();
      const images = [];
      for (const tier of tiers) {
        const png = path.join(sortie, `strip-${lumiere}-t${tier}-${v}.png`);
        await ouvrir(lienCarte(tier, lumiere, o));
        await capture(page, png);
        images.push(png);
      }
      await planche(page, images, f, {
        largeur: 270,
        colonnes: 6,
        legendes: tiers.map((n) => `palier ${n}`),
      });
      console.log(`${Date.now() - t} ms`);
    });
    return f;
  },

  async sheet(o, sortie, v) {
    const code = o.positionnels[0];
    if (!code) throw new Error("atelier: sheet <building code>");
    const lumieres = (o.light ?? "jour").split(",");
    const choisis = o.rangs?.split(",").map(Number); // given: exactly those, else every rank, one per stage
    const f = o.file ?? path.join(sortie, `sheet-${code}-${lumieres.join("-")}-${v}.jpg`);
    await avecPage(async (ouvrir, page) => {
      // Ranks above a building's ceiling clamp to its last stage, so 1..MAX_BUILDING_LEVEL covers every stage.
      const candidats = choisis ?? Array.from({ length: MAX_BUILDING_LEVEL }, (_, i) => i + 1);
      const legendes = [];
      const images = [];
      let dernier; // the last stage drawn in this light
      for (const [lumiere, rang] of lumieres.flatMap((l) => candidats.map((r) => [l, r]))) {
        await ouvrir(lien(`bld=${code}&rang=${rang}`, lumiere, o));
        const stade = await stadeDe(page);
        if (stade === undefined)
          throw new Error(`atelier: no building drawn for ${code} rang ${rang}`);
        if (!choisis && dernier?.[0] === lumiere && dernier[1] === stade) continue;
        dernier = [lumiere, stade];
        const png = path.join(sortie, `sheet-${code}-r${rang}-${lumiere}-${v}.png`);
        await capture(page, png);
        images.push(png);
        legendes.push(`${code} rang ${rang}, ${stade}, ${lumiere}`);
      }
      const parLumiere = images.length / lumieres.length;
      await planche(page, images, f, {
        largeur: 360,
        colonnes: choisis || lumieres.length > 1 ? parLumiere : Math.min(5, parLumiere),
        legendes,
      });
    });
    return f;
  },
};

// clip and check live in check.js; they take the helpers they share with the commands above.
const AIDES = { avecPage, capture, planche, lienCarte, git, ROOT, DPR: DPR_REF, VIEW };
COMMANDES.clip = (o, sortie, v) => require("./check").clip(o, sortie, v, AIDES);
COMMANDES.check = (o, sortie, v) => require("./check").check(o, sortie, v, AIDES);

async function main() {
  const [commande, ...reste] = process.argv.slice(2);
  if (commande === "serve") return servir();
  if (commande === "stop") return arreter();
  const f = COMMANDES[commande];
  if (!f) {
    console.error(`atelier: ${Object.keys(COMMANDES).join(" | ")} (see PIPELINE.md, section 6)`);
    process.exit(2);
  }
  const o = lireOptions(reste);
  if (o.file !== undefined && commande !== "render" && commande !== "sheet") {
    console.error("atelier: --file is for render and sheet only");
    process.exit(2);
  }
  if (o.dpr !== undefined) {
    DPR = Number(o.dpr);
    if (!(Number.isFinite(DPR) && DPR > 0)) {
      console.error(`atelier: --dpr must be a number > 0, got "${o.dpr}"`);
      process.exit(2);
    }
  }
  if (o.at !== undefined) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(o.at)) {
      console.error(`atelier: --at must be HH:MM, got "${o.at}"`);
      process.exit(2);
    }
    HEURE = o.at;
  }
  options.keep = o.keep === true;
  verifierNavigateur();
  if (!o.noBuild) construire();
  if (o.file === undefined) return console.log(await f(o, dossierSortie(o), versionArbre()));
  // --file: exactly there; the sheet's single captures go to a folder of their own, thrown away after
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "atelier-"));
  o.file = path.resolve(o.file);
  fs.mkdirSync(path.dirname(o.file), { recursive: true });
  try {
    console.log(await f(o, tmp, "x"));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
