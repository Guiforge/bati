import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { Text } from "@/components/common/Text";
import { Check } from "@/components/icons";
import { type ArtSource, getBossAsset, getBossKey } from "@/constants/assetMap";
import type { Adventure } from "@/db";
import { formatDurationEstimate } from "@/db/estimate";
import type { Goal, GoalStep } from "@/db/goals";
import { formatTarget, perSideLabel } from "@/db/targets";
import type { AppLanguage } from "@/stores/settings";

/** `said`: behind the hero by their own word, not by the journal. Filled, never ticked. */
type DotState = "done" | "said" | "now" | "ahead";

const DOT_FILL = {
  done: "transparent",
  said: "textSecondary",
  now: "primary",
  ahead: "transparent",
} as const;

function Dot({ state }: { state: DotState }) {
  return (
    <YStack
      width={26}
      height={26}
      rounded="10"
      items="center"
      justify="center"
      borderWidth={2}
      borderColor={state === "now" ? "primary" : "textSecondary"}
      bg={DOT_FILL[state]}
    >
      {state === "done" ? <Check size={14} color="text" /> : null}
    </YStack>
  );
}

function Row({
  label,
  detail,
  state,
  onPress,
}: {
  label: string;
  detail?: string | null;
  state: DotState;
  /** Given while the hero says where they start: the row is then a choice. */
  onPress?: () => void;
}) {
  return (
    <XStack
      testID="goal-step"
      minH={56}
      px="4"
      py="2"
      gap="3"
      items="center"
      bg={state === "now" ? "background" : "transparent"}
      opacity={onPress ? "press:0.7" : undefined}
      accessible
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={[label, detail].filter(Boolean).join(", ")}
      accessibilityState={{ selected: state === "now", checked: state === "done" }}
      onPress={onPress}
    >
      <Dot state={state} />
      <YStack flex={1}>
        <Text fontFamily="heading" fontWeight="700" fontSize={18} color="text">
          {label}
        </Text>
        {detail ? (
          <Text fontSize={13} color="textSecondary">
            {detail}
          </Text>
        ) : null}
      </YStack>
    </XStack>
  );
}

/** The boss who bars the road between two milestones: dark until beaten. Opens its programme. */
function Gate({
  adventure: a,
  beaten,
  onPress,
}: {
  adventure: Adventure;
  beaten: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const key = getBossKey(a.bossImagePath);
  if (a.kind !== "boss" || !a.bossImagePath || !key) return null;
  const art: ArtSource = getBossAsset(a.bossImagePath, 0, beaten ? "defeated" : undefined);
  return (
    <YStack
      testID="goal-gate"
      height={128}
      bg="background"
      accessibilityRole="button"
      accessibilityLabel={t("adventures.boss_at_end")}
      onPress={onPress}
    >
      <Image
        source={art}
        style={{ width: "100%", height: "100%", opacity: beaten ? 1 : 0.4 }}
        contentFit="cover"
        contentPosition={GATE_FACE[key] ?? { left: "50%", top: "10%" }}
        accessible={false}
      />
    </YStack>
  );
}

/** Where the face is on a painting cut to a band; the Marquis hangs head down until he falls. */
const GATE_FACE: Partial<Record<string, { left: `${number}%`; top: `${number}%` }>> = {
  wind_wraith: { left: "50%", top: "8%" },
  upside_marquis: { left: "50%", top: "44%" },
};

const stateOf = (step: GoalStep, index: number, current: number): DotState => {
  if (step.reached) return "done";
  if (index === current) return "now";
  return index < current ? "said" : "ahead";
};

/**
 * The milestones of a goal, the one to work lit, a boss after the last one of each programme. While
 * `onPick` is given the rows are answers to "tap what you can already do".
 */
export function GoalPath({
  goal,
  adventures,
  beaten,
  language,
  onPick,
  onOpen,
}: {
  goal: Goal;
  adventures: readonly Adventure[];
  /** Programmes finished at least once. */
  beaten: ReadonlySet<number>;
  language: AppLanguage;
  onPick?: (known: number) => void;
  onOpen: (adventure: Adventure) => void;
}) {
  const { t } = useTranslation();
  return (
    <YStack rounded="4" overflow="hidden" bg="surface" py="2">
      {onPick ? (
        <Row label={t("adventures.goal_beginner")} state="ahead" onPress={() => onPick(0)} />
      ) : null}
      {goal.steps.map((step, i) => {
        const state = onPick && !step.reached ? "ahead" : stateOf(step, i, goal.current);
        const next = goal.steps[i + 1];
        const gate =
          next?.programme === step.programme
            ? undefined
            : adventures.find((a) => a.enTitle === step.programme);
        const say = (seconds: number) =>
          perSideLabel(
            // "1 min", not "1:00": a goal, not a stopwatch.
            step.type === "time" && seconds === 60
              ? formatDurationEstimate(seconds, language)
              : formatTarget({ type: step.type, value: seconds }, language),
            step.perSide === true,
            language,
          );
        return (
          <YStack key={`${step.movement}-${step.value}`}>
            <Row
              label={`${t(`adventures.goal_step_${step.label}`)}, ${say(step.value)}`}
              detail={
                state === "now" && step.best !== null
                  ? t("adventures.goal_record", {
                      value: say(step.best),
                    })
                  : null
              }
              state={state}
              onPress={onPick ? () => onPick(i + 1) : undefined}
            />
            {gate ? (
              <Gate adventure={gate} beaten={beaten.has(gate.id)} onPress={() => onOpen(gate)} />
            ) : null}
          </YStack>
        );
      })}
    </YStack>
  );
}
