// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import m0000 from "./0000_schema.sql";
import m0001 from "./0001_seed_exercises.sql";
import m0002 from "./0002_seed_quests.sql";
import m0003 from "./0003_seed_adventures.sql";
import m0004 from "./0004_seed_village.sql";
import m0005 from "./0005_village_resources.sql";
import m0006 from "./0006_content_expansion.sql";
import m0007 from "./0007_add_image_paths.sql";
import m0008 from "./0008_seed_images.sql";
import m0009 from "./0009_seed_missing_covers.sql";
import m0010 from "./0010_seed_bodyweight_exercises.sql";
import m0011 from "./0011_seed_bodyweight_exercise_images.sql";
import m0012 from "./0012_fix_exercise_muscles.sql";
import m0013 from "./0013_rebalance_quests.sql";
import m0014 from "./0014_seed_spec_quests.sql";
import m0015 from "./0015_seed_pull_exercises.sql";
import m0016 from "./0016_seed_new_quests.sql";
import m0017 from "./0017_seed_adventures.sql";
import m0018 from "./0018_delete_dumbbell_exercise.sql";
import m0019 from "./0019_seed_quest_archetype.sql";
import m0020 from "./0020_movement_patterns.sql";
import m0021 from "./0021_pattern_balance.sql";
import m0022 from "./0022_progression_ladder.sql";
import m0023 from "./0023_official_exercise_names.sql";
import m0024 from "./0024_mobility_branch.sql";
import m0025 from "./0025_boss_art.sql";
import m0026 from "./0026_boss_pacing.sql";
import m0027 from "./0027_iron_golem.sql";
import m0028 from "./0028_retroactive_final_blow.sql";
import m0029 from "./0029_fr_tutoiement.sql";
import m0030 from "./0030_fr_exercise_casing.sql";
import m0031 from "./0031_fr_exercise_names.sql";
import m0032 from "./0032_calisthenics_rungs.sql";
import m0033 from "./0033_calisthenics_summits.sql";
import m0034 from "./0034_quest_round_rest.sql";
import m0035 from "./0035_hero_exercises.sql";
import m0036 from "./0036_hero_names_are_theirs.sql";
import m0037 from "./0037_xp_measures_effort.sql";
import m0038 from "./0038_sessions_name_themselves.sql";
import m0039 from "./0039_exercise_measure.sql";
import m0040 from "./0040_the_plan_nobody_read.sql";
import m0041 from "./0041_the_three_ways_out.sql";
import m0042 from "./0042_three_doors_out.sql";
import m0043 from "./0043_the_ground_covered.sql";
import m0044 from "./0044_the_ground_that_counted.sql";
import m0045 from "./0045_the_story_and_the_instruction.sql";
import m0046 from "./0046_the_time_it_took.sql";
import m0047 from "./0047_the_catalogue_says_tu.sql";
import m0048 from "./0048_word_must_travel.sql";
import m0049 from "./0049_a_walk_is_not_a_workout.sql";
import m0050 from "./0050_thirty_minutes_is_a_walk.sql";
import m0051 from "./0051_which_record_it_broke.sql";
import m0052 from "./0052_the_height_it_climbed.sql";
import m0053 from "./0053_the_table_row_bends_its_knees.sql";
import m0054 from "./0054_a_pike_is_not_a_handstand.sql";
import m0055 from "./0055_a_step_is_not_a_stair.sql";
import m0056 from "./0056_a_gauntlet_is_not_a_glove.sql";
import m0057 from "./0057_the_translated_half.sql";
import m0058 from "./0058_german_and_spanish_columns.sql";
import m0059 from "./0059_the_seeded_content_in_german_and_spanish.sql";
import m0060 from "./0060_the_day_the_deeds_were_recut.sql";
import m0061 from "./0061_the_round_that_landed_it.sql";
import m0062 from "./0062_the_record_found_by_its_movement.sql";
import m0063 from "./0063_what_a_hero_with_nothing_can_use.sql";
import m0064 from "./0064_the_sessions_let_go.sql";
import m0065 from "./0065_the_height_the_air_measured.sql";
import m0066 from "./0066_the_quest_that_names_itself.sql";
import m0067 from "./0067_what_the_coach_read.sql";
import m0068 from "./0068_one_side_then_the_other.sql";
import m0069 from "./0069_both_sides_counted.sql";
import m0070 from "./0070_what_was_asked_and_what_jumps.sql";
import m0071 from "./0071_the_day_that_was_paid.sql";
import m0072 from "./0072_a_session_edited_after.sql";
import m0073 from "./0073_the_back_that_pulls_back.sql";
import m0074 from "./0074_the_content_let_go.sql";
import m0075 from "./0075_the_notebook.sql";
import m0076 from "./0076_the_hero_tells_a_tale.sql";
import m0077 from "./0077_the_boss_gets_a_name.sql";
import m0078 from "./0078_the_hand_written_entry.sql";
import m0079 from "./0079_the_boss_is_a_creation.sql";
import m0080 from "./0080_the_catalogue_in_russian.sql";
import m0081 from "./0081_the_catalogue_in_chinese.sql";
import m0082 from "./0082_companions.sql";
import m0083 from "./0083_stop_reason.sql";
import m0084 from "./0084_pair_invites.sql";
import m0085 from "./0085_duo_weeks.sql";
import m0086 from "./0086_the_towel_row_retires.sql";
import m0087 from "./0087_health_export.sql";
import m0088 from "./0088_health_export_route_failed.sql";
import m0089 from "./0089_outing_untraced_seconds.sql";
import m0090 from "./0090_iron_golem_ru_name.sql";
import m0091 from "./0091_the_price_of_five_movements.sql";
import m0092 from "./0092_the_highest_branch.sql";
import m0093 from "./0093_the_beeps_they_know.sql";
import m0094 from "./0094_the_last_nail_and_the_lanterns.sql";
import m0095 from "./0095_hands_on_a_wall.sql";
import m0096 from "./0096_the_last_word.sql";
import m0097 from "./0097_the_second_chapters.sql";
import m0098 from "./0098_where_a_creation_comes_from.sql";
import m0099 from "./0099_on_your_hands.sql";
import m0100 from "./0100_the_highest_branch_holds.sql";
import m0101 from "./0101_on_one_hand.sql";
import journal from "./meta/_journal.json";

export default {
  journal,
  migrations: {
    m0000,
    m0001,
    m0002,
    m0003,
    m0004,
    m0005,
    m0006,
    m0007,
    m0008,
    m0009,
    m0010,
    m0011,
    m0012,
    m0013,
    m0014,
    m0015,
    m0016,
    m0017,
    m0018,
    m0019,
    m0020,
    m0021,
    m0022,
    m0023,
    m0024,
    m0025,
    m0026,
    m0027,
    m0028,
    m0029,
    m0030,
    m0031,
    m0032,
    m0033,
    m0034,
    m0035,
    m0036,
    m0037,
    m0038,
    m0039,
    m0040,
    m0041,
    m0042,
    m0043,
    m0044,
    m0045,
    m0046,
    m0047,
    m0048,
    m0049,
    m0050,
    m0051,
    m0052,
    m0053,
    m0054,
    m0055,
    m0056,
    m0057,
    m0058,
    m0059,
    m0060,
    m0061,
    m0062,
    m0063,
    m0064,
    m0065,
    m0066,
    m0067,
    m0068,
    m0069,
    m0070,
    m0071,
    m0072,
    m0073,
    m0074,
    m0075,
    m0076,
    m0077,
    m0078,
    m0079,
    m0080,
    m0081,
    m0082,
    m0083,
    m0084,
    m0085,
    m0086,
    m0087,
    m0088,
    m0089,
    m0090,
    m0091,
    m0092,
    m0093,
    m0094,
    m0095,
    m0096,
    m0097,
    m0098,
    m0099,
    m0100,
    m0101,
  },
};
