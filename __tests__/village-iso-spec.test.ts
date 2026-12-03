import { readFileSync } from "node:fs";
import { DONNEES_BLD } from "@/components/village/buildingDataTable";
import {
  ambiances,
  batiments,
  biomes,
  EXPORTS_PAR_STADE,
  NOMS_ACCROCHE,
  nomImage,
  ORDRE_COUCHES,
  type PointsAccroche,
  vieDe,
} from "@/components/village/isoSpec";
import raw from "@/constants/isoSpec.json";
import { rawColors } from "@/constants/rawColors";
import ambiancesJson from "@/content/village/map/ambiances.json";
import { buildingCodes, buildingDefinitions } from "@/db/schema";
import heightsRaw from "@/scripts/iso/exports/heights.json";

describe("isoSpec.json, data for the future (§7) and the reperes", () => {
  test("every building code has exactly one entry, and nothing else does", () => {
    const codes = Object.keys(raw.batiments).filter((k) => !k.startsWith("_"));
    expect(codes.toSorted()).toEqual([...buildingCodes].toSorted());
    expect(Object.keys(batiments).toSorted()).toEqual([...buildingCodes].toSorted());
  });

  test("raw batiments entries keep only the repere", () => {
    for (const [code, entry] of Object.entries(raw.batiments)) {
      if (code.startsWith("_")) continue;
      expect({ code, keys: Object.keys(entry) }).toEqual({ code, keys: ["repere"] });
    }
  });

  test("emprise comes from content/village/buildings/<code>/building.json footprint", () => {
    for (const code of buildingCodes) {
      const { footprint } = JSON.parse(
        readFileSync(`${process.cwd()}/content/village/buildings/${code}/building.json`, "utf8"),
      );
      expect({ code, emprise: batiments[code].emprise }).toEqual({ code, emprise: footprint });
    }
  });

  test("tiers match db/schema.ts, tier 3 has two stages, 57 stages in all", () => {
    for (const code of buildingCodes) {
      const b = batiments[code];
      expect(b.tier).toBe(buildingDefinitions[code].tier);
      expect(b.stades).toEqual(b.tier === 3 ? ["rough", "solid"] : ["rough", "solid", "grand"]);
    }
    expect(buildingCodes.reduce((n, code) => n + batiments[code].stades.length, 0)).toBe(57);
  });

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one table-driven check over all canvases, splitting it would change the test
  test("footprint canvases: centred anchor, far corner plus margin, one per building footprint", () => {
    // Free height above the footprint's back corner (0, 0), in px, by footprint (tallest canvas).
    const libre = new Map<string, number>();
    for (const [nom, c] of Object.entries(raw.canvases)) {
      if (c.anchor !== "footprintBottom") continue;
      const [fw = 0, fh = 0] = c.footprint;
      // The footprint's bottom corner sits at w / 2; its side corners lie fh and fw cells away.
      expect({ nom, w: c.w }).toEqual({
        nom,
        w: 2 * ((Math.max(fw, fh) * raw.S) / 2 + raw.anchorMarginPx),
      });
      const cle = `${fw}x${fh}`;
      const h = c.h - raw.anchorMarginPx - ((fw + fh) * raw.S) / 4;
      libre.set(cle, Math.max(h, libre.get(cle) ?? 0));
    }
    // One height unit on screen; the camera is tilted 60 degrees.
    const pxParHauteur =
      raw.pxPerUnit * Math.sin((raw.cameraRotationDeg[0] ?? 0) * (Math.PI / 180));
    const hauteurs: Record<string, { stades: Record<string, { hauteurMax: number }> }> =
      heightsRaw.batiments;
    // Blockout headroom only means something for old art; measured art checks its own top (sommet).
    const mesures = buildingCodes.map((code) => ({ code, mesure: DONNEES_BLD[code]?.mesure }));
    for (const { code, mesure } of mesures.filter((x) => x.mesure)) {
      expect({ code, sommet: (mesure?.sommet ?? -1) >= 0 }).toEqual({ code, sommet: true });
    }
    for (const code of mesures.filter((x) => !x.mesure).map((x) => x.code)) {
      const cle = batiments[code].emprise?.join("x") ?? "null";
      // 74a0caa43 mirrored the high road (1x2 -> 2x1); a mirrored canvas has the same w and h (max and sum of the sides).
      const miroir = batiments[code].emprise?.toReversed().join("x") ?? "null";
      const hauteurMax = Math.max(
        ...Object.values(hauteurs[code]?.stades ?? {}).map((s) => s.hauteurMax),
      );
      // 200 px is what tower1x1 leaves above the wizard tower, the tightest existing canvas.
      const marge = (libre.get(cle) ?? libre.get(miroir) ?? 0) - hauteurMax * pxParHauteur;
      expect({ code, cle, assez: hauteurMax > 0 && marge >= 200 }).toEqual({
        code,
        cle,
        assez: true,
      });
    }
  });

  test("every repere is a non-empty phrase", () => {
    for (const code of buildingCodes) expect(batiments[code].repere.trim()).not.toBe("");
  });

  test("decorSaison sits right after the sprite, below the effects", () => {
    const i = ORDRE_COUCHES.indexOf("sprite");
    expect(i).toBeGreaterThanOrEqual(0);
    expect(ORDRE_COUCHES[i + 1]).toBe("decorSaison");
    expect(ORDRE_COUCHES.indexOf("effets")).toBeGreaterThan(i + 1);
  });

  test("nuit is complete, jour is allowed but absent", () => {
    expect(ambiancesJson.allowed).toEqual(["night", "day"]);
    const nuit = ambiances.nuit;
    expect(nuit?.lumiere.L).toHaveLength(3);
    expect(
      Object.keys(nuit?.matieres ?? {}).filter((k) => !k.startsWith("_")).length,
    ).toBeGreaterThan(0);
    expect(nuit?.emissifs.amber).toMatch(/^#/);
    expect(nuit?.tons.top).toBeGreaterThan(0);
    expect(nuit?.flaques.maxSill).toBeGreaterThan(0);
    expect(ambiances.jour).toBeUndefined();
  });

  test("isoSpec.json no longer holds ambiances, biomes or vieParAmbiance", () => {
    expect(
      Object.keys(raw).filter((k) => ["ambiances", "biomes", "vieParAmbiance"].includes(k)),
    ).toEqual([]);
  });

  // Hardcoded from isoSpec.json before the move to ambiances.json: the values must not drift.
  test("biomes.defaut feu, fierte and vivant keep their values", () => {
    expect({
      feu: biomes.defaut.feu,
      fierte: biomes.defaut.fierte,
      vivant: biomes.defaut.vivant,
    }).toEqual({
      feu: {
        flamme: "isoFlamme",
        coeur: "isoFlammeCoeur",
        lueur: "isoLueur",
        fumee: "isoFumee",
        encre: "isoInk",
      },
      fierte: {
        tissu: "isoBanniere",
        lisere: "resourceGold",
        hampe: "isoTronc",
        eclat: "isoEclat",
        fenetre: "isoLueur",
        encre: "isoInk",
      },
      vivant: { luciole: "isoLuciole" },
    });
  });

  // Literals from constants/isoSpec.json at 58eb64fa5, before the move: the whole mapping is pinned.
  test("biomes.defaut keeps its ground, decors, water, world and variants", () => {
    const { sol, decors, eau, monde, variantes } = biomes.defaut;
    expect(JSON.parse(JSON.stringify({ sol, decors, eau, monde, variantes }))).toEqual({
      sol: {
        herbe: "isoPre",
        herbeAlt: "isoPreAlt",
        herbeOmbre: "isoPreOmbre",
        chemin: "isoChemin",
        cheminOmbre: "isoCheminOmbre",
        falaise: "isoCliff",
        falaiseOmbre: "isoCliffShadow",
        flaque: "isoAmberPool",
        encre: "isoInk",
        parcelle: "isoTerre",
        socleOmbre: "isoSocleShadow",
        rueEmpierree: "isoRueEmpierree",
        ruePave: "isoRuePave",
        lisiere: "isoForetSol",
      },
      decors: {
        famille: "decor",
        couleurs: { arbre: "isoTree", bosquet: "isoTree", rochers: "isoRock" },
      },
      eau: {
        famille: "eau",
        couleurs: {
          eau: "isoEauNuit",
          eauOmbre: "isoEauNuitOmbre",
          coeur: "isoEauNuitCoeur",
          ecume: "isoEcumeNuit",
          voile: "isoShadowVeil",
          berge: "isoTerreSombre",
          bergeOmbre: "isoCheminOmbre",
        },
      },
      monde: {
        graine: 20261030,
        couleurs: {
          foretLoin: "isoForetLoin",
          foretSol: "isoForetSol",
          arbreRond: "isoArbreRond",
          arbreConifere: "isoArbreConifere",
          arbreClair: "isoArbreClair",
          tronc: "isoTronc",
          roche: "isoRocheMonde",
          // G8L-06: the night's edge is a near-black vignette, no longer the blue veil
          voile: "isoNuitVignette",
          voileNul: "isoNuitVignetteNul",
          encre: "isoInk",
        },
      },
      variantes: {
        graine: 7,
        tache: 4,
        herbe: [
          { couleur: "isoPreProfond", poids: 2 },
          { couleur: "isoPreAlt", poids: 3 },
          { couleur: "isoPre", poids: 5 },
          { couleur: "isoPreMousse", poids: 1 },
          { couleur: "isoPreClair", poids: 2 },
          { couleur: "isoPreSauge", poids: 2 },
          { couleur: "isoPreSec", poids: 1 },
        ],
        chemin: [
          { couleur: "isoCheminSombre", poids: 2 },
          { couleur: "isoChemin", poids: 5 },
          { couleur: "isoCheminClair", poids: 2 },
        ],
        terre: [
          { couleur: "isoTerre", poids: 4 },
          { couleur: "isoTerreAlt", poids: 2 },
          { couleur: "isoTerreSombre", poids: 2 },
        ],
        decals: {
          touffe: { couleur: "isoTouffe", poids: 4, surChemin: false, trait: 1.2 },
          fleur: { couleur: "isoFleur", poids: 1, surChemin: false, trait: 1.2 },
          caillou: { couleur: "isoCaillou", poids: 3, surChemin: true, trait: 1.2 },
          feuille: { couleur: "isoFeuille", poids: 0, surChemin: true, trait: 1.2 },
          buisson: { couleur: "isoBuisson", poids: 2, surChemin: false, trait: 1.2 },
          herbeHaute: { couleur: "isoHerbeHaute", poids: 3, surChemin: false, trait: 1.2 },
          rocaille: { couleur: "isoRocaille", poids: 1, surChemin: false, trait: 1.2 },
        },
        chance: 0.15,
        chanceBord: 0.24,
        bordChemin: "isoRocaille",
        galet: { rx: 1.8, ry: 1, trait: 1.1 },
        assombri: { couleur: "isoInk", opacites: [0.4, 0.24, 0.1] },
      },
    });
  });

  test("vieDe keeps what each ambiance draws", () => {
    expect({ nuit: vieDe("nuit"), jour: vieDe("jour") }).toEqual({
      nuit: { lucioles: true, lueurFeux: true, animaux: true, oiseaux: false },
      jour: { lucioles: false, lueurFeux: false, animaux: true, oiseaux: true },
    });
  });

  test("the defaut biome reads its colours from rawColors tokens", () => {
    expect(Object.keys(ambiancesJson.biomes)).toEqual(["default"]);
    expect(biomes.defaut.sol.herbe).toBe("isoPre");
    expect(biomes.defaut.sol.encre).toBe("isoInk");
  });

  test("every colour of a biome, ground, decor and water, is a token of rawColors", () => {
    const b = ambiancesJson.biomes.default;
    const noms = [
      ...Object.values(b.ground),
      ...Object.values(b.decor.colours),
      ...Object.values(b.water.colours),
    ];
    expect(noms.length).toBeGreaterThan(15);
    expect(noms.filter((n) => !(n in rawColors))).toEqual([]);
    // The typed reader resolves the same names, and gives the families of the pieces.
    expect(Object.values(biomes.defaut.eau.couleurs).toSorted()).toEqual(
      Object.values(b.water.colours).toSorted(),
    );
    expect([biomes.defaut.decors.famille, biomes.defaut.eau.famille]).toEqual(["decor", "eau"]);
  });

  test("schema of the per-stage exports and anchor points", () => {
    expect(NOMS_ACCROCHE).toEqual(["faite", "porte", "cheminee", "avantToits"]);
    expect(EXPORTS_PAR_STADE).toHaveLength(8);
    // forge rough's shape: no door, so porte is null in both forms.
    const exemple = {
      px: { faite: [448, 200], porte: null, cheminee: [500, 300], avantToits: [[200, 700]] },
      grid: { faite: [1, 1, 2], porte: null, cheminee: [1.2, 0.8, 1.6], avantToits: [[0, 1, 1.1]] },
      foyer: null,
      fenetres: [],
    } satisfies PointsAccroche;
    expect(Object.keys(exemple.px)).toEqual(NOMS_ACCROCHE);
    expect(Object.keys(exemple.grid)).toEqual(NOMS_ACCROCHE);
    expect(nomImage("forge", "solid", "nuit")).toBe("forge/solid.nuit.webp");
  });
});
