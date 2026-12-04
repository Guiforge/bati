import { actor } from "./actor";
import { ambiances } from "./ambiances";
import { art } from "./art";
import { building } from "./building";
import { decor } from "./decor";
import { dressing } from "./dressing";
import { effects } from "./effects";
import { families } from "./families";
import { groundPaint } from "./groundPaint";
import { hand } from "./hand";
import { layout } from "./layout";
import { legacyIds } from "./legacy-ids";
import { licences } from "./licences";
import { life } from "./life";
import { placements } from "./placements";
import { places } from "./places";
import { quality } from "./quality";
import { roads } from "./roads";
import { square } from "./square";
import { styles } from "./styles";
import { trade } from "./trade";
import { water } from "./water";

export const SCHEMAS = {
  actor,
  ambiances,
  art,
  building,
  decor,
  dressing,
  effects,
  families,
  "ground-paint": groundPaint,
  hand,
  layout,
  "legacy-ids": legacyIds,
  licences,
  life,
  placements,
  places,
  quality,
  roads,
  square,
  styles,
  trade,
  water,
} as const;
