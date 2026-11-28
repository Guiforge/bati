// The element images (teasers, gag beats) and the windmill's sail sheets, moved out of the retired
// per-building peints files.
// shortcut: the generated indexes carry no elements or sails yet (docs/architecture/engine/questions/G3-22.md),
// read them from content/village/generated/index.dev.ts once the generator emits them, and delete this table.
// The sail sheets' anchors (their hubs) are the one value here no content file holds: masks.json gets `sails`
// at the next integrate.py run of the windmill; until then iso-elements-contenu checks keys and sizes, never them.
import type { Ambiance, SpriteIso } from "@/components/village/iso/isoSpec";
import type { VisualStage } from "@/constants/buildingStages";
import type { BuildingCode } from "@/db/schema";

export const ELEMENTS_PEINTS: Record<
  BuildingCode,
  {
    elements: Record<string, { jour: number; nuit: number; size: readonly [number, number] }>;
    ailes?: Partial<Record<VisualStage, Record<Ambiance, SpriteIso>>>;
  }
> = {
  archery_range: {
    elements: {
      "elements/teaser_r2_second_target": {
        jour: require("@/content/village/buildings/archery_range/elements/teaser_r2_second_target.jour.webp"),
        nuit: require("@/content/village/buildings/archery_range/elements/teaser_r2_second_target.nuit.webp"),
        size: [170, 169],
      },
      "elements/teaser_r4_roof_and_fence": {
        jour: require("@/content/village/buildings/archery_range/elements/teaser_r4_roof_and_fence.jour.webp"),
        nuit: require("@/content/village/buildings/archery_range/elements/teaser_r4_roof_and_fence.nuit.webp"),
        size: [170, 115],
      },
      "elements/teaser_r6_gallery_corner": {
        jour: require("@/content/village/buildings/archery_range/elements/teaser_r6_gallery_corner.jour.webp"),
        nuit: require("@/content/village/buildings/archery_range/elements/teaser_r6_gallery_corner.nuit.webp"),
        size: [84, 170],
      },
      "elements/teaser_r8_giant_ring": {
        jour: require("@/content/village/buildings/archery_range/elements/teaser_r8_giant_ring.jour.webp"),
        nuit: require("@/content/village/buildings/archery_range/elements/teaser_r8_giant_ring.nuit.webp"),
        size: [170, 103],
      },
      "elements/teaser_r9_great_frame": {
        jour: require("@/content/village/buildings/archery_range/elements/teaser_r9_great_frame.jour.webp"),
        nuit: require("@/content/village/buildings/archery_range/elements/teaser_r9_great_frame.nuit.webp"),
        size: [170, 162],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/archery_range/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/archery_range/elements/gag_2.nuit.webp"),
        size: [150, 116],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/archery_range/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/archery_range/elements/gag_4.nuit.webp"),
        size: [150, 145],
      },
      "elements/gag_6": {
        jour: require("@/content/village/buildings/archery_range/elements/gag_6.jour.webp"),
        nuit: require("@/content/village/buildings/archery_range/elements/gag_6.nuit.webp"),
        size: [148, 150],
      },
      "elements/gag_8": {
        jour: require("@/content/village/buildings/archery_range/elements/gag_8.jour.webp"),
        nuit: require("@/content/village/buildings/archery_range/elements/gag_8.nuit.webp"),
        size: [150, 144],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/archery_range/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/archery_range/elements/gag_10.nuit.webp"),
        size: [150, 112],
      },
    },
  },
  armory: {
    elements: {
      "elements/gag_1": {
        jour: require("@/content/village/buildings/armory/elements/gag_1.jour.webp"),
        nuit: require("@/content/village/buildings/armory/elements/gag_1.nuit.webp"),
        size: [81, 150],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/armory/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/armory/elements/gag_2.nuit.webp"),
        size: [150, 98],
      },
      "elements/gag_3": {
        jour: require("@/content/village/buildings/armory/elements/gag_3.jour.webp"),
        nuit: require("@/content/village/buildings/armory/elements/gag_3.nuit.webp"),
        size: [150, 95],
      },
      "elements/gag_7": {
        jour: require("@/content/village/buildings/armory/elements/gag_7.jour.webp"),
        nuit: require("@/content/village/buildings/armory/elements/gag_7.nuit.webp"),
        size: [109, 150],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/armory/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/armory/elements/gag_10.nuit.webp"),
        size: [131, 150],
      },
    },
  },
  barn: {
    elements: {
      "elements/gag_1": {
        jour: require("@/content/village/buildings/barn/elements/gag_1.jour.webp"),
        nuit: require("@/content/village/buildings/barn/elements/gag_1.nuit.webp"),
        size: [150, 115],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/barn/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/barn/elements/gag_2.nuit.webp"),
        size: [143, 150],
      },
      "elements/gag_3": {
        jour: require("@/content/village/buildings/barn/elements/gag_3.jour.webp"),
        nuit: require("@/content/village/buildings/barn/elements/gag_3.nuit.webp"),
        size: [150, 115],
      },
      "elements/gag_7": {
        jour: require("@/content/village/buildings/barn/elements/gag_7.jour.webp"),
        nuit: require("@/content/village/buildings/barn/elements/gag_7.nuit.webp"),
        size: [150, 138],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/barn/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/barn/elements/gag_10.nuit.webp"),
        size: [108, 150],
      },
    },
  },
  campfire: {
    elements: {
      "elements/teaser_r2": {
        jour: require("@/content/village/buildings/campfire/elements/teaser_r2.jour.webp"),
        nuit: require("@/content/village/buildings/campfire/elements/teaser_r2.nuit.webp"),
        size: [170, 129],
      },
      "elements/teaser_r4": {
        jour: require("@/content/village/buildings/campfire/elements/teaser_r4.jour.webp"),
        nuit: require("@/content/village/buildings/campfire/elements/teaser_r4.nuit.webp"),
        size: [170, 152],
      },
      "elements/teaser_r6": {
        jour: require("@/content/village/buildings/campfire/elements/teaser_r6.jour.webp"),
        nuit: require("@/content/village/buildings/campfire/elements/teaser_r6.nuit.webp"),
        size: [170, 112],
      },
      "elements/teaser_r8": {
        jour: require("@/content/village/buildings/campfire/elements/teaser_r8.jour.webp"),
        nuit: require("@/content/village/buildings/campfire/elements/teaser_r8.nuit.webp"),
        size: [96, 170],
      },
      "elements/teaser_r9": {
        jour: require("@/content/village/buildings/campfire/elements/teaser_r9.jour.webp"),
        nuit: require("@/content/village/buildings/campfire/elements/teaser_r9.nuit.webp"),
        size: [170, 163],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/campfire/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/campfire/elements/gag_2.nuit.webp"),
        size: [44, 150],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/campfire/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/campfire/elements/gag_4.nuit.webp"),
        size: [107, 150],
      },
      "elements/gag_6": {
        jour: require("@/content/village/buildings/campfire/elements/gag_6.jour.webp"),
        nuit: require("@/content/village/buildings/campfire/elements/gag_6.nuit.webp"),
        size: [150, 69],
      },
      "elements/gag_8": {
        jour: require("@/content/village/buildings/campfire/elements/gag_8.jour.webp"),
        nuit: require("@/content/village/buildings/campfire/elements/gag_8.nuit.webp"),
        size: [150, 80],
      },
      "elements/gag_9": {
        jour: require("@/content/village/buildings/campfire/elements/gag_9.jour.webp"),
        nuit: require("@/content/village/buildings/campfire/elements/gag_9.nuit.webp"),
        size: [150, 88],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/campfire/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/campfire/elements/gag_10.nuit.webp"),
        size: [150, 81],
      },
    },
  },
  castle_wall: {
    elements: {
      "elements/gag_1": {
        jour: require("@/content/village/buildings/castle_wall/elements/gag_1.jour.webp"),
        nuit: require("@/content/village/buildings/castle_wall/elements/gag_1.nuit.webp"),
        size: [76, 150],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/castle_wall/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/castle_wall/elements/gag_2.nuit.webp"),
        size: [117, 150],
      },
      "elements/gag_3": {
        jour: require("@/content/village/buildings/castle_wall/elements/gag_3.jour.webp"),
        nuit: require("@/content/village/buildings/castle_wall/elements/gag_3.nuit.webp"),
        size: [150, 118],
      },
      "elements/gag_7": {
        jour: require("@/content/village/buildings/castle_wall/elements/gag_7.jour.webp"),
        nuit: require("@/content/village/buildings/castle_wall/elements/gag_7.nuit.webp"),
        size: [110, 150],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/castle_wall/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/castle_wall/elements/gag_10.nuit.webp"),
        size: [103, 150],
      },
    },
  },
  champion_arena: {
    elements: {
      "elements/teaser_r2_post_stack": {
        jour: require("@/content/village/buildings/champion_arena/elements/teaser_r2_post_stack.jour.webp"),
        nuit: require("@/content/village/buildings/champion_arena/elements/teaser_r2_post_stack.nuit.webp"),
        size: [170, 130],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/champion_arena/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/champion_arena/elements/gag_2.nuit.webp"),
        size: [150, 141],
      },
      "elements/gag_3": {
        jour: require("@/content/village/buildings/champion_arena/elements/gag_3.jour.webp"),
        nuit: require("@/content/village/buildings/champion_arena/elements/gag_3.nuit.webp"),
        size: [150, 150],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/champion_arena/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/champion_arena/elements/gag_4.nuit.webp"),
        size: [150, 114],
      },
      "elements/gag_5": {
        jour: require("@/content/village/buildings/champion_arena/elements/gag_5.jour.webp"),
        nuit: require("@/content/village/buildings/champion_arena/elements/gag_5.nuit.webp"),
        size: [123, 150],
      },
    },
  },
  dragon_lair: {
    elements: {
      "elements/teaser_r2_stone_frame": {
        jour: require("@/content/village/buildings/dragon_lair/elements/teaser_r2_stone_frame.jour.webp"),
        nuit: require("@/content/village/buildings/dragon_lair/elements/teaser_r2_stone_frame.nuit.webp"),
        size: [170, 112],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/dragon_lair/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/dragon_lair/elements/gag_2.nuit.webp"),
        size: [150, 135],
      },
      "elements/gag_3": {
        jour: require("@/content/village/buildings/dragon_lair/elements/gag_3.jour.webp"),
        nuit: require("@/content/village/buildings/dragon_lair/elements/gag_3.nuit.webp"),
        size: [119, 150],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/dragon_lair/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/dragon_lair/elements/gag_4.nuit.webp"),
        size: [150, 135],
      },
      "elements/gag_5": {
        jour: require("@/content/village/buildings/dragon_lair/elements/gag_5.jour.webp"),
        nuit: require("@/content/village/buildings/dragon_lair/elements/gag_5.nuit.webp"),
        size: [150, 107],
      },
    },
  },
  druid_grove: {
    elements: {
      "elements/teaser_r2": {
        jour: require("@/content/village/buildings/druid_grove/elements/teaser_r2.jour.webp"),
        nuit: require("@/content/village/buildings/druid_grove/elements/teaser_r2.nuit.webp"),
        size: [170, 129],
      },
      "elements/teaser_r4": {
        jour: require("@/content/village/buildings/druid_grove/elements/teaser_r4.jour.webp"),
        nuit: require("@/content/village/buildings/druid_grove/elements/teaser_r4.nuit.webp"),
        size: [170, 110],
      },
      "elements/teaser_r6": {
        jour: require("@/content/village/buildings/druid_grove/elements/teaser_r6.jour.webp"),
        nuit: require("@/content/village/buildings/druid_grove/elements/teaser_r6.nuit.webp"),
        size: [170, 122],
      },
      "elements/teaser_r8": {
        jour: require("@/content/village/buildings/druid_grove/elements/teaser_r8.jour.webp"),
        nuit: require("@/content/village/buildings/druid_grove/elements/teaser_r8.nuit.webp"),
        size: [150, 170],
      },
      "elements/teaser_r9": {
        jour: require("@/content/village/buildings/druid_grove/elements/teaser_r9.jour.webp"),
        nuit: require("@/content/village/buildings/druid_grove/elements/teaser_r9.nuit.webp"),
        size: [139, 170],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/druid_grove/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/druid_grove/elements/gag_2.nuit.webp"),
        size: [150, 96],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/druid_grove/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/druid_grove/elements/gag_4.nuit.webp"),
        size: [150, 131],
      },
      "elements/gag_6": {
        jour: require("@/content/village/buildings/druid_grove/elements/gag_6.jour.webp"),
        nuit: require("@/content/village/buildings/druid_grove/elements/gag_6.nuit.webp"),
        size: [150, 100],
      },
      "elements/gag_8": {
        jour: require("@/content/village/buildings/druid_grove/elements/gag_8.jour.webp"),
        nuit: require("@/content/village/buildings/druid_grove/elements/gag_8.nuit.webp"),
        size: [150, 74],
      },
      "elements/gag_9": {
        jour: require("@/content/village/buildings/druid_grove/elements/gag_9.jour.webp"),
        nuit: require("@/content/village/buildings/druid_grove/elements/gag_9.nuit.webp"),
        size: [150, 86],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/druid_grove/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/druid_grove/elements/gag_10.nuit.webp"),
        size: [121, 150],
      },
    },
  },
  farm: {
    elements: {
      "elements/teaser_r2_stake_and_posts": {
        jour: require("@/content/village/buildings/farm/elements/teaser_r2_stake_and_posts.jour.webp"),
        nuit: require("@/content/village/buildings/farm/elements/teaser_r2_stake_and_posts.nuit.webp"),
        size: [93, 170],
      },
      "elements/teaser_r4_frame_and_thatch": {
        jour: require("@/content/village/buildings/farm/elements/teaser_r4_frame_and_thatch.jour.webp"),
        nuit: require("@/content/village/buildings/farm/elements/teaser_r4_frame_and_thatch.nuit.webp"),
        size: [170, 135],
      },
      "elements/teaser_r6_collar_and_ladder": {
        jour: require("@/content/village/buildings/farm/elements/teaser_r6_collar_and_ladder.jour.webp"),
        nuit: require("@/content/village/buildings/farm/elements/teaser_r6_collar_and_ladder.nuit.webp"),
        size: [170, 127],
      },
      "elements/teaser_r8_giant_cob": {
        jour: require("@/content/village/buildings/farm/elements/teaser_r8_giant_cob.jour.webp"),
        nuit: require("@/content/village/buildings/farm/elements/teaser_r8_giant_cob.nuit.webp"),
        size: [170, 128],
      },
      "elements/teaser_r9_tall_ladders": {
        jour: require("@/content/village/buildings/farm/elements/teaser_r9_tall_ladders.jour.webp"),
        nuit: require("@/content/village/buildings/farm/elements/teaser_r9_tall_ladders.nuit.webp"),
        size: [94, 170],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/farm/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/farm/elements/gag_2.nuit.webp"),
        size: [150, 87],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/farm/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/farm/elements/gag_4.nuit.webp"),
        size: [150, 87],
      },
      "elements/gag_6": {
        jour: require("@/content/village/buildings/farm/elements/gag_6.jour.webp"),
        nuit: require("@/content/village/buildings/farm/elements/gag_6.nuit.webp"),
        size: [150, 89],
      },
      "elements/gag_8": {
        jour: require("@/content/village/buildings/farm/elements/gag_8.jour.webp"),
        nuit: require("@/content/village/buildings/farm/elements/gag_8.nuit.webp"),
        size: [150, 87],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/farm/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/farm/elements/gag_10.nuit.webp"),
        size: [150, 84],
      },
    },
  },
  forge: {
    elements: {
      "elements/teaser_r2_hearth_stones": {
        jour: require("@/content/village/buildings/forge/elements/teaser_r2_hearth_stones.jour.webp"),
        nuit: require("@/content/village/buildings/forge/elements/teaser_r2_hearth_stones.nuit.webp"),
        size: [170, 120],
      },
      "elements/teaser_r4_chimney_base": {
        jour: require("@/content/village/buildings/forge/elements/teaser_r4_chimney_base.jour.webp"),
        nuit: require("@/content/village/buildings/forge/elements/teaser_r4_chimney_base.nuit.webp"),
        size: [170, 126],
      },
      "elements/teaser_r6_iron_and_dark_stone": {
        jour: require("@/content/village/buildings/forge/elements/teaser_r6_iron_and_dark_stone.jour.webp"),
        nuit: require("@/content/village/buildings/forge/elements/teaser_r6_iron_and_dark_stone.nuit.webp"),
        size: [170, 120],
      },
      "elements/teaser_r8_crucible": {
        jour: require("@/content/village/buildings/forge/elements/teaser_r8_crucible.jour.webp"),
        nuit: require("@/content/village/buildings/forge/elements/teaser_r8_crucible.nuit.webp"),
        size: [170, 165],
      },
      "elements/teaser_r9_great_chimney": {
        jour: require("@/content/village/buildings/forge/elements/teaser_r9_great_chimney.jour.webp"),
        nuit: require("@/content/village/buildings/forge/elements/teaser_r9_great_chimney.nuit.webp"),
        size: [108, 170],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/forge/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/forge/elements/gag_2.nuit.webp"),
        size: [150, 115],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/forge/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/forge/elements/gag_4.nuit.webp"),
        size: [150, 96],
      },
      "elements/gag_6": {
        jour: require("@/content/village/buildings/forge/elements/gag_6.jour.webp"),
        nuit: require("@/content/village/buildings/forge/elements/gag_6.nuit.webp"),
        size: [150, 146],
      },
      "elements/gag_8": {
        jour: require("@/content/village/buildings/forge/elements/gag_8.jour.webp"),
        nuit: require("@/content/village/buildings/forge/elements/gag_8.nuit.webp"),
        size: [150, 115],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/forge/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/forge/elements/gag_10.nuit.webp"),
        size: [150, 116],
      },
    },
  },
  fountain: {
    elements: {
      "elements/teaser_b8_curved_former": {
        jour: require("@/content/village/buildings/fountain/elements/teaser_b8_curved_former.jour.webp"),
        nuit: require("@/content/village/buildings/fountain/elements/teaser_b8_curved_former.nuit.webp"),
        size: [142, 170],
      },
      "elements/teaser_b9_mythic_site": {
        jour: require("@/content/village/buildings/fountain/elements/teaser_b9_mythic_site.jour.webp"),
        nuit: require("@/content/village/buildings/fountain/elements/teaser_b9_mythic_site.nuit.webp"),
        size: [170, 142],
      },
      "elements/gag_1": {
        jour: require("@/content/village/buildings/fountain/elements/gag_1.jour.webp"),
        nuit: require("@/content/village/buildings/fountain/elements/gag_1.nuit.webp"),
        size: [150, 122],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/fountain/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/fountain/elements/gag_2.nuit.webp"),
        size: [150, 135],
      },
      "elements/gag_3": {
        jour: require("@/content/village/buildings/fountain/elements/gag_3.jour.webp"),
        nuit: require("@/content/village/buildings/fountain/elements/gag_3.nuit.webp"),
        size: [150, 109],
      },
      "elements/gag_7": {
        jour: require("@/content/village/buildings/fountain/elements/gag_7.jour.webp"),
        nuit: require("@/content/village/buildings/fountain/elements/gag_7.nuit.webp"),
        size: [131, 150],
      },
      "elements/gag_8": {
        jour: require("@/content/village/buildings/fountain/elements/gag_8.jour.webp"),
        nuit: require("@/content/village/buildings/fountain/elements/gag_8.nuit.webp"),
        size: [150, 98],
      },
      "elements/gag_9": {
        jour: require("@/content/village/buildings/fountain/elements/gag_9.jour.webp"),
        nuit: require("@/content/village/buildings/fountain/elements/gag_9.nuit.webp"),
        size: [150, 88],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/fountain/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/fountain/elements/gag_10.nuit.webp"),
        size: [150, 130],
      },
    },
  },
  heroes_hall: {
    elements: {
      "elements/teaser_r2_gable_frame": {
        jour: require("@/content/village/buildings/heroes_hall/elements/teaser_r2_gable_frame.jour.webp"),
        nuit: require("@/content/village/buildings/heroes_hall/elements/teaser_r2_gable_frame.nuit.webp"),
        size: [144, 170],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/heroes_hall/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/heroes_hall/elements/gag_2.nuit.webp"),
        size: [58, 150],
      },
      "elements/gag_3": {
        jour: require("@/content/village/buildings/heroes_hall/elements/gag_3.jour.webp"),
        nuit: require("@/content/village/buildings/heroes_hall/elements/gag_3.nuit.webp"),
        size: [150, 104],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/heroes_hall/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/heroes_hall/elements/gag_4.nuit.webp"),
        size: [150, 111],
      },
      "elements/gag_5": {
        jour: require("@/content/village/buildings/heroes_hall/elements/gag_5.jour.webp"),
        nuit: require("@/content/village/buildings/heroes_hall/elements/gag_5.nuit.webp"),
        size: [150, 103],
      },
    },
  },
  high_road: {
    elements: {
      "elements/teaser_r2": {
        jour: require("@/content/village/buildings/high_road/elements/teaser_r2.jour.webp"),
        nuit: require("@/content/village/buildings/high_road/elements/teaser_r2.nuit.webp"),
        size: [170, 136],
      },
      "elements/teaser_r4": {
        jour: require("@/content/village/buildings/high_road/elements/teaser_r4.jour.webp"),
        nuit: require("@/content/village/buildings/high_road/elements/teaser_r4.nuit.webp"),
        size: [170, 158],
      },
      "elements/teaser_r6": {
        jour: require("@/content/village/buildings/high_road/elements/teaser_r6.jour.webp"),
        nuit: require("@/content/village/buildings/high_road/elements/teaser_r6.nuit.webp"),
        size: [170, 121],
      },
      "elements/teaser_r8": {
        jour: require("@/content/village/buildings/high_road/elements/teaser_r8.jour.webp"),
        nuit: require("@/content/village/buildings/high_road/elements/teaser_r8.nuit.webp"),
        size: [153, 170],
      },
      "elements/teaser_r9": {
        jour: require("@/content/village/buildings/high_road/elements/teaser_r9.jour.webp"),
        nuit: require("@/content/village/buildings/high_road/elements/teaser_r9.nuit.webp"),
        size: [170, 166],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/high_road/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/high_road/elements/gag_2.nuit.webp"),
        size: [150, 118],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/high_road/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/high_road/elements/gag_4.nuit.webp"),
        size: [150, 101],
      },
      "elements/gag_6": {
        jour: require("@/content/village/buildings/high_road/elements/gag_6.jour.webp"),
        nuit: require("@/content/village/buildings/high_road/elements/gag_6.nuit.webp"),
        size: [150, 112],
      },
      "elements/gag_8": {
        jour: require("@/content/village/buildings/high_road/elements/gag_8.jour.webp"),
        nuit: require("@/content/village/buildings/high_road/elements/gag_8.nuit.webp"),
        size: [150, 97],
      },
      "elements/gag_9": {
        jour: require("@/content/village/buildings/high_road/elements/gag_9.jour.webp"),
        nuit: require("@/content/village/buildings/high_road/elements/gag_9.nuit.webp"),
        size: [150, 76],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/high_road/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/high_road/elements/gag_10.nuit.webp"),
        size: [138, 150],
      },
    },
  },
  observatory: {
    elements: {
      "elements/teaser_r8": {
        jour: require("@/content/village/buildings/observatory/elements/teaser_r8.jour.webp"),
        nuit: require("@/content/village/buildings/observatory/elements/teaser_r8.nuit.webp"),
        size: [170, 132],
      },
      "elements/teaser_r9": {
        jour: require("@/content/village/buildings/observatory/elements/teaser_r9.jour.webp"),
        nuit: require("@/content/village/buildings/observatory/elements/teaser_r9.nuit.webp"),
        size: [170, 167],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/observatory/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/observatory/elements/gag_2.nuit.webp"),
        size: [137, 150],
      },
      "elements/gag_3": {
        jour: require("@/content/village/buildings/observatory/elements/gag_3.jour.webp"),
        nuit: require("@/content/village/buildings/observatory/elements/gag_3.nuit.webp"),
        size: [126, 150],
      },
      "elements/gag_8": {
        jour: require("@/content/village/buildings/observatory/elements/gag_8.jour.webp"),
        nuit: require("@/content/village/buildings/observatory/elements/gag_8.nuit.webp"),
        size: [150, 131],
      },
      "elements/gag_9": {
        jour: require("@/content/village/buildings/observatory/elements/gag_9.jour.webp"),
        nuit: require("@/content/village/buildings/observatory/elements/gag_9.nuit.webp"),
        size: [130, 150],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/observatory/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/observatory/elements/gag_10.nuit.webp"),
        size: [94, 150],
      },
    },
  },
  quarry: {
    elements: {
      "elements/teaser_r2_hoist_legs": {
        jour: require("@/content/village/buildings/quarry/elements/teaser_r2_hoist_legs.jour.webp"),
        nuit: require("@/content/village/buildings/quarry/elements/teaser_r2_hoist_legs.nuit.webp"),
        size: [138, 170],
      },
      "elements/teaser_r4_stack_and_rollers": {
        jour: require("@/content/village/buildings/quarry/elements/teaser_r4_stack_and_rollers.jour.webp"),
        nuit: require("@/content/village/buildings/quarry/elements/teaser_r4_stack_and_rollers.nuit.webp"),
        size: [170, 151],
      },
      "elements/teaser_r6_wheel_rim": {
        jour: require("@/content/village/buildings/quarry/elements/teaser_r6_wheel_rim.jour.webp"),
        nuit: require("@/content/village/buildings/quarry/elements/teaser_r6_wheel_rim.nuit.webp"),
        size: [170, 162],
      },
      "elements/teaser_r8_chains": {
        jour: require("@/content/village/buildings/quarry/elements/teaser_r8_chains.jour.webp"),
        nuit: require("@/content/village/buildings/quarry/elements/teaser_r8_chains.nuit.webp"),
        size: [170, 111],
      },
      "elements/teaser_r9_stepped_scaffold": {
        jour: require("@/content/village/buildings/quarry/elements/teaser_r9_stepped_scaffold.jour.webp"),
        nuit: require("@/content/village/buildings/quarry/elements/teaser_r9_stepped_scaffold.nuit.webp"),
        size: [121, 170],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/quarry/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/quarry/elements/gag_2.nuit.webp"),
        size: [150, 106],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/quarry/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/quarry/elements/gag_4.nuit.webp"),
        size: [150, 96],
      },
      "elements/gag_6": {
        jour: require("@/content/village/buildings/quarry/elements/gag_6.jour.webp"),
        nuit: require("@/content/village/buildings/quarry/elements/gag_6.nuit.webp"),
        size: [150, 114],
      },
      "elements/gag_8": {
        jour: require("@/content/village/buildings/quarry/elements/gag_8.jour.webp"),
        nuit: require("@/content/village/buildings/quarry/elements/gag_8.nuit.webp"),
        size: [150, 128],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/quarry/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/quarry/elements/gag_10.nuit.webp"),
        size: [150, 108],
      },
    },
  },
  tent: {
    elements: {
      "elements/teaser_r2": {
        jour: require("@/content/village/buildings/tent/elements/teaser_r2.jour.webp"),
        nuit: require("@/content/village/buildings/tent/elements/teaser_r2.nuit.webp"),
        size: [170, 103],
      },
      "elements/teaser_r4": {
        jour: require("@/content/village/buildings/tent/elements/teaser_r4.jour.webp"),
        nuit: require("@/content/village/buildings/tent/elements/teaser_r4.nuit.webp"),
        size: [170, 147],
      },
      "elements/teaser_r6": {
        jour: require("@/content/village/buildings/tent/elements/teaser_r6.jour.webp"),
        nuit: require("@/content/village/buildings/tent/elements/teaser_r6.nuit.webp"),
        size: [170, 102],
      },
      "elements/teaser_r8": {
        jour: require("@/content/village/buildings/tent/elements/teaser_r8.jour.webp"),
        nuit: require("@/content/village/buildings/tent/elements/teaser_r8.nuit.webp"),
        size: [170, 121],
      },
      "elements/teaser_r9": {
        jour: require("@/content/village/buildings/tent/elements/teaser_r9.jour.webp"),
        nuit: require("@/content/village/buildings/tent/elements/teaser_r9.nuit.webp"),
        size: [163, 170],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/tent/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/tent/elements/gag_2.nuit.webp"),
        size: [150, 120],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/tent/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/tent/elements/gag_4.nuit.webp"),
        size: [150, 95],
      },
      "elements/gag_6": {
        jour: require("@/content/village/buildings/tent/elements/gag_6.jour.webp"),
        nuit: require("@/content/village/buildings/tent/elements/gag_6.nuit.webp"),
        size: [150, 116],
      },
      "elements/gag_8": {
        jour: require("@/content/village/buildings/tent/elements/gag_8.jour.webp"),
        nuit: require("@/content/village/buildings/tent/elements/gag_8.nuit.webp"),
        size: [150, 118],
      },
      "elements/gag_9": {
        jour: require("@/content/village/buildings/tent/elements/gag_9.jour.webp"),
        nuit: require("@/content/village/buildings/tent/elements/gag_9.nuit.webp"),
        size: [150, 122],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/tent/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/tent/elements/gag_10.nuit.webp"),
        size: [150, 128],
      },
    },
  },
  training_dummy: {
    elements: {
      "elements/teaser_r2": {
        jour: require("@/content/village/buildings/training_dummy/elements/teaser_r2.jour.webp"),
        nuit: require("@/content/village/buildings/training_dummy/elements/teaser_r2.nuit.webp"),
        size: [170, 124],
      },
      "elements/teaser_r4": {
        jour: require("@/content/village/buildings/training_dummy/elements/teaser_r4.jour.webp"),
        nuit: require("@/content/village/buildings/training_dummy/elements/teaser_r4.nuit.webp"),
        size: [80, 170],
      },
      "elements/teaser_r6": {
        jour: require("@/content/village/buildings/training_dummy/elements/teaser_r6.jour.webp"),
        nuit: require("@/content/village/buildings/training_dummy/elements/teaser_r6.nuit.webp"),
        size: [170, 117],
      },
      "elements/teaser_r8": {
        jour: require("@/content/village/buildings/training_dummy/elements/teaser_r8.jour.webp"),
        nuit: require("@/content/village/buildings/training_dummy/elements/teaser_r8.nuit.webp"),
        size: [170, 136],
      },
      "elements/teaser_r9": {
        jour: require("@/content/village/buildings/training_dummy/elements/teaser_r9.jour.webp"),
        nuit: require("@/content/village/buildings/training_dummy/elements/teaser_r9.nuit.webp"),
        size: [149, 170],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/training_dummy/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/training_dummy/elements/gag_2.nuit.webp"),
        size: [72, 150],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/training_dummy/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/training_dummy/elements/gag_4.nuit.webp"),
        size: [69, 150],
      },
      "elements/gag_6": {
        jour: require("@/content/village/buildings/training_dummy/elements/gag_6.jour.webp"),
        nuit: require("@/content/village/buildings/training_dummy/elements/gag_6.nuit.webp"),
        size: [123, 150],
      },
      "elements/gag_8": {
        jour: require("@/content/village/buildings/training_dummy/elements/gag_8.jour.webp"),
        nuit: require("@/content/village/buildings/training_dummy/elements/gag_8.nuit.webp"),
        size: [99, 150],
      },
      "elements/gag_9": {
        jour: require("@/content/village/buildings/training_dummy/elements/gag_9.jour.webp"),
        nuit: require("@/content/village/buildings/training_dummy/elements/gag_9.nuit.webp"),
        size: [126, 150],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/training_dummy/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/training_dummy/elements/gag_10.nuit.webp"),
        size: [150, 143],
      },
    },
  },
  watchtower: {
    elements: {
      "elements/gag_1": {
        jour: require("@/content/village/buildings/watchtower/elements/gag_1.jour.webp"),
        nuit: require("@/content/village/buildings/watchtower/elements/gag_1.nuit.webp"),
        size: [88, 150],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/watchtower/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/watchtower/elements/gag_2.nuit.webp"),
        size: [77, 150],
      },
      "elements/gag_3": {
        jour: require("@/content/village/buildings/watchtower/elements/gag_3.jour.webp"),
        nuit: require("@/content/village/buildings/watchtower/elements/gag_3.nuit.webp"),
        size: [80, 150],
      },
      "elements/gag_7": {
        jour: require("@/content/village/buildings/watchtower/elements/gag_7.jour.webp"),
        nuit: require("@/content/village/buildings/watchtower/elements/gag_7.nuit.webp"),
        size: [96, 150],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/watchtower/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/watchtower/elements/gag_10.nuit.webp"),
        size: [109, 150],
      },
    },
  },
  well: {
    elements: {
      "elements/teaser_r2": {
        jour: require("@/content/village/buildings/well/elements/teaser_r2.jour.webp"),
        nuit: require("@/content/village/buildings/well/elements/teaser_r2.nuit.webp"),
        size: [170, 123],
      },
      "elements/teaser_r4": {
        jour: require("@/content/village/buildings/well/elements/teaser_r4.jour.webp"),
        nuit: require("@/content/village/buildings/well/elements/teaser_r4.nuit.webp"),
        size: [170, 105],
      },
      "elements/teaser_r6": {
        jour: require("@/content/village/buildings/well/elements/teaser_r6.jour.webp"),
        nuit: require("@/content/village/buildings/well/elements/teaser_r6.nuit.webp"),
        size: [170, 112],
      },
      "elements/teaser_r8": {
        jour: require("@/content/village/buildings/well/elements/teaser_r8.jour.webp"),
        nuit: require("@/content/village/buildings/well/elements/teaser_r8.nuit.webp"),
        size: [170, 133],
      },
      "elements/gag_1": {
        jour: require("@/content/village/buildings/well/elements/gag_1.jour.webp"),
        nuit: require("@/content/village/buildings/well/elements/gag_1.nuit.webp"),
        size: [150, 88],
      },
      "elements/gag_6": {
        jour: require("@/content/village/buildings/well/elements/gag_6.jour.webp"),
        nuit: require("@/content/village/buildings/well/elements/gag_6.nuit.webp"),
        size: [150, 139],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/well/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/well/elements/gag_10.nuit.webp"),
        size: [150, 98],
      },
    },
  },
  windmill: {
    elements: {
      "elements/teaser_r2": {
        jour: require("@/content/village/buildings/windmill/elements/teaser_r2.jour.webp"),
        nuit: require("@/content/village/buildings/windmill/elements/teaser_r2.nuit.webp"),
        size: [170, 107],
      },
      "elements/teaser_r4": {
        jour: require("@/content/village/buildings/windmill/elements/teaser_r4.jour.webp"),
        nuit: require("@/content/village/buildings/windmill/elements/teaser_r4.nuit.webp"),
        size: [170, 111],
      },
      "elements/teaser_r6": {
        jour: require("@/content/village/buildings/windmill/elements/teaser_r6.jour.webp"),
        nuit: require("@/content/village/buildings/windmill/elements/teaser_r6.nuit.webp"),
        size: [170, 154],
      },
      "elements/teaser_r8": {
        jour: require("@/content/village/buildings/windmill/elements/teaser_r8.jour.webp"),
        nuit: require("@/content/village/buildings/windmill/elements/teaser_r8.nuit.webp"),
        size: [170, 139],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/windmill/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/windmill/elements/gag_2.nuit.webp"),
        size: [65, 150],
      },
      "elements/gag_6": {
        jour: require("@/content/village/buildings/windmill/elements/gag_6.jour.webp"),
        nuit: require("@/content/village/buildings/windmill/elements/gag_6.nuit.webp"),
        size: [150, 114],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/windmill/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/windmill/elements/gag_10.nuit.webp"),
        size: [122, 150],
      },
    },
    ailes: {
      rough: {
        jour: {
          image: require("@/content/village/buildings/windmill/elements/sails_rough.jour.webp"),
          anchor: [187, 190],
          size: [369, 379],
          ombre: [],
        },
        nuit: {
          image: require("@/content/village/buildings/windmill/elements/sails_rough.nuit.webp"),
          anchor: [187, 190],
          size: [369, 379],
          ombre: [],
        },
      },
      solid: {
        jour: {
          image: require("@/content/village/buildings/windmill/elements/sails_solid.jour.webp"),
          anchor: [252, 260],
          size: [504, 515],
          ombre: [],
        },
        nuit: {
          image: require("@/content/village/buildings/windmill/elements/sails_solid.nuit.webp"),
          anchor: [252, 260],
          size: [504, 515],
          ombre: [],
        },
      },
      grand: {
        jour: {
          image: require("@/content/village/buildings/windmill/elements/sails_grand.jour.webp"),
          anchor: [345, 355],
          size: [688, 705],
          ombre: [],
        },
        nuit: {
          image: require("@/content/village/buildings/windmill/elements/sails_grand.nuit.webp"),
          anchor: [345, 355],
          size: [688, 705],
          ombre: [],
        },
      },
      legendary: {
        jour: {
          image: require("@/content/village/buildings/windmill/elements/sails_legendary.jour.webp"),
          anchor: [439, 425],
          size: [885, 842],
          ombre: [],
        },
        nuit: {
          image: require("@/content/village/buildings/windmill/elements/sails_legendary.nuit.webp"),
          anchor: [439, 425],
          size: [885, 842],
          ombre: [],
        },
      },
      mythic: {
        jour: {
          image: require("@/content/village/buildings/windmill/elements/sails_mythic.jour.webp"),
          anchor: [568, 551],
          size: [1135, 1101],
          ombre: [],
        },
        nuit: {
          image: require("@/content/village/buildings/windmill/elements/sails_mythic.nuit.webp"),
          anchor: [568, 551],
          size: [1135, 1101],
          ombre: [],
        },
      },
    },
  },
  wizard_tower: {
    elements: {
      "elements/teaser_r2": {
        jour: require("@/content/village/buildings/wizard_tower/elements/teaser_r2.jour.webp"),
        nuit: require("@/content/village/buildings/wizard_tower/elements/teaser_r2.nuit.webp"),
        size: [170, 136],
      },
      "elements/teaser_r4": {
        jour: require("@/content/village/buildings/wizard_tower/elements/teaser_r4.jour.webp"),
        nuit: require("@/content/village/buildings/wizard_tower/elements/teaser_r4.nuit.webp"),
        size: [98, 170],
      },
      "elements/teaser_r6": {
        jour: require("@/content/village/buildings/wizard_tower/elements/teaser_r6.jour.webp"),
        nuit: require("@/content/village/buildings/wizard_tower/elements/teaser_r6.nuit.webp"),
        size: [83, 170],
      },
      "elements/teaser_r8": {
        jour: require("@/content/village/buildings/wizard_tower/elements/teaser_r8.jour.webp"),
        nuit: require("@/content/village/buildings/wizard_tower/elements/teaser_r8.nuit.webp"),
        size: [132, 170],
      },
      "elements/teaser_r9": {
        jour: require("@/content/village/buildings/wizard_tower/elements/teaser_r9.jour.webp"),
        nuit: require("@/content/village/buildings/wizard_tower/elements/teaser_r9.nuit.webp"),
        size: [135, 170],
      },
      "elements/gag_2": {
        jour: require("@/content/village/buildings/wizard_tower/elements/gag_2.jour.webp"),
        nuit: require("@/content/village/buildings/wizard_tower/elements/gag_2.nuit.webp"),
        size: [99, 150],
      },
      "elements/gag_4": {
        jour: require("@/content/village/buildings/wizard_tower/elements/gag_4.jour.webp"),
        nuit: require("@/content/village/buildings/wizard_tower/elements/gag_4.nuit.webp"),
        size: [150, 135],
      },
      "elements/gag_6": {
        jour: require("@/content/village/buildings/wizard_tower/elements/gag_6.jour.webp"),
        nuit: require("@/content/village/buildings/wizard_tower/elements/gag_6.nuit.webp"),
        size: [150, 135],
      },
      "elements/gag_8": {
        jour: require("@/content/village/buildings/wizard_tower/elements/gag_8.jour.webp"),
        nuit: require("@/content/village/buildings/wizard_tower/elements/gag_8.nuit.webp"),
        size: [146, 150],
      },
      "elements/gag_9": {
        jour: require("@/content/village/buildings/wizard_tower/elements/gag_9.jour.webp"),
        nuit: require("@/content/village/buildings/wizard_tower/elements/gag_9.nuit.webp"),
        size: [102, 150],
      },
      "elements/gag_10": {
        jour: require("@/content/village/buildings/wizard_tower/elements/gag_10.jour.webp"),
        nuit: require("@/content/village/buildings/wizard_tower/elements/gag_10.nuit.webp"),
        size: [111, 150],
      },
    },
  },
};
