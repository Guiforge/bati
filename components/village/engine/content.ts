// The one door from components/village/engine/** to the generated content. tsc reads the app
// index (the safe default for a published build); Metro redirects this exact import to
// index.dev.ts for dev, `.perf` and atelier bundles (metro.config.js), and jest does the same
// through its moduleNameMapper. Keep the relative string: the mapper matches only it, so tests
// that import `@/content/village/generated/index.app` still reach the real app index.
export * from "../../../content/village/generated/index.app";
// Named on top of the star so a reader sees the image table and the lazy accessors arrive here.
export {
  /** @public */
  actorSheetsConfig,
  /** @public */
  actorsConfig,
  /** @public */
  animalSheetsConfig,
  art,
  /** @public */
  campConfig,
  /** @public */
  decorConfig,
  /** @public */
  earnedSlotsConfig,
  /** @public */
  effectSheetsConfig,
  /** @public */
  effectsConfig,
  /** @public */
  familiesConfig,
  fieldsAt,
  /** @public */
  fieldsConfig,
  /** @public */
  forestConfig,
  groundAt,
  groundRasterAt,
  /** @public */
  inhabitantsConfig,
  /** @public */
  lifeConfig,
  mapAt,
  maskOf,
  /** @public */
  rampartConfig,
  roadsAt,
  shadowsOf,
  staticOrder,
  /** @public */
  statueConfig,
  /** @public */
  stylesConfig,
  /** @public */
  tradeConfig,
  /** @public */
  vocationConfig,
  /** @public */
  waterConfig,
  /** @public */
  worldConfig,
} from "../../../content/village/generated/index.app";
