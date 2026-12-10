import { useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { AppText } from "@/components/common/AppText";
import { Chip } from "@/components/common/Chip";
import { FormSheet } from "@/components/common/FormSheet";
import { Input } from "@/components/common/Input";
import { DEFAULT_BAR_WEIGHT, type PlateUnit } from "@/src/plates";
import { calculateWarmupSets } from "@/src/warmupSets";

/**
 * The ramp before a working weight, asked during a rest.
 *
 * Calculator only, like the plate sheet beside it: Bati records reps and seconds, never a
 * load, so nothing here is saved, and the sheet writes no state anywhere but its own fields.
 * The numbers come from `calculateWarmupSets`, the sheet only types them in and reads them
 * out. The working weight defaults to the plate sheet's default, so a hero who just loaded
 * 100 kg reads the ramp for it without typing twice.
 */
export function WarmupCalculatorSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const [unit, setUnit] = useState<PlateUnit>("kg");
  const [workingText, setWorkingText] = useState("100");
  const [barText, setBarText] = useState(String(DEFAULT_BAR_WEIGHT.kg));

  const workingWeight = Number(workingText);
  const barWeight = Number(barText);
  const sets = calculateWarmupSets(workingWeight, barWeight, unit);
  // A load the bar alone already meets: the ramp would be three sets of the bar alone,
  // which says nothing the plate sheet does not already say better. A load that is not a
  // number at all shows nothing, it is still being typed. Unlike the plate sheet the sets
  // are not null here (`calculateWarmupSets` answers bar-only for a light load), so the
  // bar check is on the inputs, not on the result.
  const belowBar =
    Number.isFinite(workingWeight) &&
    Number.isFinite(barWeight) &&
    workingWeight > 0 &&
    workingWeight <= barWeight;

  const handleUnit = (next: PlateUnit) => {
    setUnit(next);
    // A bar in the new unit: 45 lb is not 20 kg, and keeping the old figure would ramp
    // under the wrong bar.
    setBarText(String(DEFAULT_BAR_WEIGHT[next]));
  };

  return (
    <FormSheet open={open} title={t("session.warmup_calculator")} onClose={onClose}>
      <YStack gap="3" testID="warmup-calculator-sheet">
        <XStack gap="2">
          <Chip
            testID="warmup-unit-kg"
            label="kg"
            selected={unit === "kg"}
            onPress={() => handleUnit("kg")}
          />
          <Chip
            testID="warmup-unit-lb"
            label="lb"
            selected={unit === "lb"}
            onPress={() => handleUnit("lb")}
          />
        </XStack>

        <YStack gap="1">
          <AppText color="textSecondary" fontSize={12} fontWeight="700">
            {t("session.warmup_working_label")}
          </AppText>
          <Input
            testID="warmup-working-input"
            value={workingText}
            onChangeText={setWorkingText}
            keyboardType="decimal-pad"
            accessibilityLabel={t("session.warmup_working_label")}
          />
        </YStack>

        <YStack gap="1">
          <AppText color="textSecondary" fontSize={12} fontWeight="700">
            {t("session.plate_bar_label")}
          </AppText>
          <Input
            testID="warmup-bar-input"
            value={barText}
            onChangeText={setBarText}
            keyboardType="decimal-pad"
            accessibilityLabel={t("session.plate_bar_label")}
          />
        </YStack>

        {sets && !belowBar ? (
          <YStack gap="3" testID="warmup-result">
            {sets.map((set) => (
              <YStack key={set.percent} gap="1" testID={`warmup-set-${set.percent}`}>
                <AppText fontWeight="700" color="text">
                  {`${set.percent}% · ${set.reps} ${t("journal.unit_reps")} · ${set.weight} ${unit}`}
                </AppText>
                {set.barOnly ? (
                  <AppText color="textSecondary">{t("session.warmup_bar_only")}</AppText>
                ) : (
                  set.plates.map((plate) => (
                    <AppText key={plate.weight} color="text">
                      {`${plate.count} × ${plate.weight} ${unit}`}
                    </AppText>
                  ))
                )}
              </YStack>
            ))}
          </YStack>
        ) : null}

        {belowBar ? (
          <AppText testID="warmup-below-bar" color="textSecondary">
            {t("session.plate_below_bar")}
          </AppText>
        ) : null}
      </YStack>
    </FormSheet>
  );
}
