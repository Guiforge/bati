/** The paintings and the two pictures of each movement (colour once reached, sketch ahead). One module because Metro needs every `require` written out. */
export const PATH_BACKDROPS = {
  push: require("@/assets/images/paths/push.webp"),
  pull: require("@/assets/images/paths/pull.webp"),
  legs: require("@/assets/images/paths/legs.webp"),
  hips: require("@/assets/images/paths/hips.webp"),
  core: require("@/assets/images/paths/core.webp"),
  abs: require("@/assets/images/paths/abs.webp"),
} as const;

export const PATH_PICTURES: Record<string, { color: number; sketch: number }> = {
  "Wall Push-Up": {
    color: require("@/assets/images/paths/nodes/wall_pushup.webp"),
    sketch: require("@/assets/images/paths/sketches/wall_pushup.webp"),
  },
  "Knee Push-Up": {
    color: require("@/assets/images/paths/nodes/knee_pushup.webp"),
    sketch: require("@/assets/images/paths/sketches/knee_pushup.webp"),
  },
  "Push-ups": {
    color: require("@/assets/images/paths/nodes/pushups.webp"),
    sketch: require("@/assets/images/paths/sketches/pushups.webp"),
  },
  Dip: {
    color: require("@/assets/images/paths/nodes/dip.webp"),
    sketch: require("@/assets/images/paths/sketches/dip.webp"),
  },
  "Diamond Push-Up": {
    color: require("@/assets/images/paths/nodes/diamond_pushup.webp"),
    sketch: require("@/assets/images/paths/sketches/diamond_pushup.webp"),
  },
  "Archer Push-Up": {
    color: require("@/assets/images/paths/nodes/archer_pushup.webp"),
    sketch: require("@/assets/images/paths/sketches/archer_pushup.webp"),
  },
  "Pike Push-Up": {
    color: require("@/assets/images/paths/nodes/pike_pushup.webp"),
    sketch: require("@/assets/images/paths/sketches/pike_pushup.webp"),
  },
  "Wall Handstand": {
    color: require("@/assets/images/paths/nodes/wall_handstand.webp"),
    sketch: require("@/assets/images/paths/sketches/wall_handstand.webp"),
  },
  "Handstand Push-Up": {
    color: require("@/assets/images/paths/nodes/handstand_pushup.webp"),
    sketch: require("@/assets/images/paths/sketches/handstand_pushup.webp"),
  },
  "Table Row": {
    color: require("@/assets/images/paths/nodes/table_row.webp"),
    sketch: require("@/assets/images/paths/sketches/table_row.webp"),
  },
  "Inverted Row": {
    color: require("@/assets/images/paths/nodes/inverted_row.webp"),
    sketch: require("@/assets/images/paths/sketches/inverted_row.webp"),
  },
  "Dead Hang": {
    color: require("@/assets/images/paths/nodes/dead_hang.webp"),
    sketch: require("@/assets/images/paths/sketches/dead_hang.webp"),
  },
  "Scapular Pull-Up": {
    color: require("@/assets/images/paths/nodes/scapular_pullup.webp"),
    sketch: require("@/assets/images/paths/sketches/scapular_pullup.webp"),
  },
  "Negative Pull-Up": {
    color: require("@/assets/images/paths/nodes/negative_pullup.webp"),
    sketch: require("@/assets/images/paths/sketches/negative_pullup.webp"),
  },
  "Chin-Up": {
    color: require("@/assets/images/paths/nodes/chin_up.webp"),
    sketch: require("@/assets/images/paths/sketches/chin_up.webp"),
  },
  "Pull-ups": {
    color: require("@/assets/images/paths/nodes/pullups.webp"),
    sketch: require("@/assets/images/paths/sketches/pullups.webp"),
  },
  "Muscle-Up": {
    color: require("@/assets/images/paths/nodes/muscle_up.webp"),
    sketch: require("@/assets/images/paths/sketches/muscle_up.webp"),
  },
  "Wall Sit": {
    color: require("@/assets/images/paths/nodes/wall_sit.webp"),
    sketch: require("@/assets/images/paths/sketches/wall_sit.webp"),
  },
  Squat: {
    color: require("@/assets/images/paths/nodes/squat.webp"),
    sketch: require("@/assets/images/paths/sketches/squat.webp"),
  },
  "Jump Squat": {
    color: require("@/assets/images/paths/nodes/jump_squat.webp"),
    sketch: require("@/assets/images/paths/sketches/jump_squat.webp"),
  },
  Lunge: {
    color: require("@/assets/images/paths/nodes/lunge.webp"),
    sketch: require("@/assets/images/paths/sketches/lunge.webp"),
  },
  "Bulgarian Split Squat": {
    color: require("@/assets/images/paths/nodes/bulgarian_split_squat.webp"),
    sketch: require("@/assets/images/paths/sketches/bulgarian_split_squat.webp"),
  },
  "Curtsy Squat": {
    color: require("@/assets/images/paths/nodes/curtsy_squat.webp"),
    sketch: require("@/assets/images/paths/sketches/curtsy_squat.webp"),
  },
  "Pistol Squat": {
    color: require("@/assets/images/paths/nodes/pistol_squat.webp"),
    sketch: require("@/assets/images/paths/sketches/pistol_squat.webp"),
  },
  "Glute Bridge": {
    color: require("@/assets/images/paths/nodes/glute_bridge.webp"),
    sketch: require("@/assets/images/paths/sketches/glute_bridge.webp"),
  },
  "Single-Leg Glute Bridge": {
    color: require("@/assets/images/paths/nodes/single_leg_glute_bridge.webp"),
    sketch: require("@/assets/images/paths/sketches/single_leg_glute_bridge.webp"),
  },
  "Single-Leg Deadlift": {
    color: require("@/assets/images/paths/nodes/single_leg_deadlift.webp"),
    sketch: require("@/assets/images/paths/sketches/single_leg_deadlift.webp"),
  },
  "Dead Bug": {
    color: require("@/assets/images/paths/nodes/dead_bug.webp"),
    sketch: require("@/assets/images/paths/sketches/dead_bug.webp"),
  },
  "Flutter Kicks": {
    color: require("@/assets/images/paths/nodes/flutter_kicks.webp"),
    sketch: require("@/assets/images/paths/sketches/flutter_kicks.webp"),
  },
  Plank: {
    color: require("@/assets/images/paths/nodes/plank.webp"),
    sketch: require("@/assets/images/paths/sketches/plank.webp"),
  },
  "Side Plank": {
    color: require("@/assets/images/paths/nodes/side_plank.webp"),
    sketch: require("@/assets/images/paths/sketches/side_plank.webp"),
  },
  "Hollow Body Hold": {
    color: require("@/assets/images/paths/nodes/hollow_body_hold.webp"),
    sketch: require("@/assets/images/paths/sketches/hollow_body_hold.webp"),
  },
  "Dragon Flag": {
    color: require("@/assets/images/paths/nodes/dragon_flag.webp"),
    sketch: require("@/assets/images/paths/sketches/dragon_flag.webp"),
  },
  "Tuck L-Sit": {
    color: require("@/assets/images/paths/nodes/tuck_l_sit.webp"),
    sketch: require("@/assets/images/paths/sketches/tuck_l_sit.webp"),
  },
  "L-Sit": {
    color: require("@/assets/images/paths/nodes/l_sit.webp"),
    sketch: require("@/assets/images/paths/sketches/l_sit.webp"),
  },
  "Frog Stand": {
    color: require("@/assets/images/paths/nodes/frog_stand.webp"),
    sketch: require("@/assets/images/paths/sketches/frog_stand.webp"),
  },
  "Planche Lean": {
    color: require("@/assets/images/paths/nodes/planche_lean.webp"),
    sketch: require("@/assets/images/paths/sketches/planche_lean.webp"),
  },
  "Free Handstand": {
    color: require("@/assets/images/paths/nodes/free_handstand.webp"),
    sketch: require("@/assets/images/paths/sketches/free_handstand.webp"),
  },
  "Weight-Shift Handstand": {
    color: require("@/assets/images/paths/nodes/shifted_handstand.webp"),
    sketch: require("@/assets/images/paths/sketches/shifted_handstand.webp"),
  },
  "Fingertip Handstand": {
    color: require("@/assets/images/paths/nodes/fingertip_handstand.webp"),
    sketch: require("@/assets/images/paths/sketches/fingertip_handstand.webp"),
  },
  "One-Arm Handstand": {
    color: require("@/assets/images/paths/nodes/one_arm_handstand.webp"),
    sketch: require("@/assets/images/paths/sketches/one_arm_handstand.webp"),
  },
  "Elevated Pike Push-Up": {
    color: require("@/assets/images/paths/nodes/elevated_pike_pushup.webp"),
    sketch: require("@/assets/images/paths/sketches/elevated_pike_pushup.webp"),
  },
  "Negative Handstand Push-Up": {
    color: require("@/assets/images/paths/nodes/handstand_negative.webp"),
    sketch: require("@/assets/images/paths/sketches/handstand_negative.webp"),
  },
  "Heels-Down L-Sit": {
    color: require("@/assets/images/paths/nodes/heels_l_sit.webp"),
    sketch: require("@/assets/images/paths/sketches/heels_l_sit.webp"),
  },
  "Tuck Planche": {
    color: require("@/assets/images/paths/nodes/tuck_planche.webp"),
    sketch: require("@/assets/images/paths/sketches/tuck_planche.webp"),
  },
  Crunch: {
    color: require("@/assets/images/paths/nodes/crunch.webp"),
    sketch: require("@/assets/images/paths/sketches/crunch.webp"),
  },
  "Russian Twist": {
    color: require("@/assets/images/paths/nodes/russian_twist.webp"),
    sketch: require("@/assets/images/paths/sketches/russian_twist.webp"),
  },
  "Windshield Wipers": {
    color: require("@/assets/images/paths/nodes/windshield_wipers.webp"),
    sketch: require("@/assets/images/paths/sketches/windshield_wipers.webp"),
  },
  "Reverse Crunch": {
    color: require("@/assets/images/paths/nodes/reverse_crunch.webp"),
    sketch: require("@/assets/images/paths/sketches/reverse_crunch.webp"),
  },
  "Hanging Leg Raise": {
    color: require("@/assets/images/paths/nodes/hanging_leg_raise.webp"),
    sketch: require("@/assets/images/paths/sketches/hanging_leg_raise.webp"),
  },
  "Toes to Bar": {
    color: require("@/assets/images/paths/nodes/toes_to_bar.webp"),
    sketch: require("@/assets/images/paths/sketches/toes_to_bar.webp"),
  },
};
