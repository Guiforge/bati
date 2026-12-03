import { graineJour, type Pose, poseRepos, rareDuJour } from "@/components/village/animalLife";

export const ROLES = [
  "smith",
  "farmer",
  "herbalist",
  "watcher",
  "sage",
  "minstrel",
  "champion",
] as const;

export type Role = (typeof ROLES)[number];

/** [0, 1) from a string and a salt; a hash, no state. */
export function hasard(graine: string): () => number {
  let a = 2166136261;
  for (const ch of graine) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The day number in the hero's own timezone: the seed of the day. */
export const jourDe = (ms: number, decalageMinutes: number): number =>
  Math.floor((ms - decalageMinutes * 60000) / 86400000);

/** The pose an animal holds between waves for the day (T31). */
export const reposDuJour = (jour: number, nom: string): Pose =>
  poseRepos(nom, hasard(graineJour(jour, nom, "repos"))());

/** The rare act is played in one wave of the first FENETRE_RARE planned after the map is mounted, on a rare day. */
export const FENETRE_RARE = 5;
/** Which wave since mount (0 first) plays the animal's rare act today, by the seed of the day. */
export const vagueRare = (jour: number, nom: string): number =>
  Math.floor(hasard(`${jour}:${nom}:rarevague`)() * FENETRE_RARE);
/** Whether the wave `rang` since mount plays the rare act: a rare day, and that one wave only (a surprise, not a routine). */
export const rareLe = (jour: number, nom: string, rang: number) =>
  rareDuJour(hasard(graineJour(jour, nom, "rare"))()) && rang === vagueRare(jour, nom);

/** The moment whose pool of lines (`villagers.<role>.<moment>`) a trade speaks from when touched. */
export const MOMENT_REPLIQUE: Record<Role, "rest" | "menu_visit" | "boss_defeated"> = {
  smith: "rest",
  farmer: "rest",
  herbalist: "rest",
  sage: "rest",
  minstrel: "rest",
  watcher: "menu_visit",
  champion: "boss_defeated",
};

/** The line of a pool of `taille`: the same villager says the same one all day. */
export const indiceReplique = (taille: number, jour: number, id: string): number =>
  taille <= 0 ? -1 : Math.floor(hasard(`${jour}:replique:${id}`)() * taille);
