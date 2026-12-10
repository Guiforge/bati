import { useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { AppText } from "@/components/common/AppText";
import { Chip } from "@/components/common/Chip";
import { FormSheet } from "@/components/common/FormSheet";
import { Input } from "@/components/common/Input";
import { estimateOneRepMax } from "@/src/oneRepMax";
import { calculatePlates, DEFAULT_BAR_WEIGHT, type PlateUnit } from "@/src/plates";

/**
 * What goes on the bar for a target load, asked during a rest.
 *
 * Calculator only: Bati records reps and seconds, never a load, so nothing here is
 * saved, and the sheet writes no state anywhere but its own fields. The numbers come
 * from `calculatePlates`, the sheet only types them in and reads them out.
 */
export function PlateCalculatorSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const [unit, setUnit] = useState<PlateUnit>("kg");
  const [totalText, setTotalText] = useState("100");
  const [barText, setBarText] = useState(String(DEFAULT_BAR_WEIGHT.kg));
  const [repsText, setRepsText] = useState("");

  const total = Number(totalText);
  const barWeight = Number(barText);
  const result = calculatePlates(total, barWeight, unit);
  // The estimate, from the total load and the reps typed below: a rep count that is
  // empty, fractional or zero is still being typed, and shows nothing.
  const oneRepMax = estimateOneRepMax(total, Number(repsText));
  // The one null this sheet explains: a load the bar alone already meets. A load that
  // is not a number at all shows nothing, it is still being typed.
  const belowBar =
    result === null &&
    Number.isFinite(total) &&
    Number.isFinite(barWeight) &&
    total > 0 &&
    total <= barWeight;

  const handleUnit = (next: PlateUnit) => {
    setUnit(next);
    // A bar in the new unit: 45 lb is not 20 kg, and keeping the old figure would load
    // the wrong bar under the hero.
    setBarText(String(DEFAULT_BAR_WEIGHT[next]));
  };

  return (
    <FormSheet open={open} title={t("session.plate_calculator")} onClose={onClose}>
      <YStack gap="3" testID="plate-calculator-sheet">
        <XStack gap="2">
          <Chip
            testID="plate-unit-kg"
            label="kg"
            selected={unit === "kg"}
            onPress={() => handleUnit("kg")}
          />
          <Chip
            testID="plate-unit-lb"
            label="lb"
            selected={unit === "lb"}
            onPress={() => handleUnit("lb")}
          />
        </XStack>

        <YStack gap="1">
          <AppText color="textSecondary" fontSize={12} fontWeight="700">
            {t("session.plate_total_label")}
          </AppText>
          <Input
            testID="plate-total-input"
            value={totalText}
            onChangeText={setTotalText}
            keyboardType="decimal-pad"
            accessibilityLabel={t("session.plate_total_label")}
          />
        </YStack>

        <YStack gap="1">
          <AppText color="textSecondary" fontSize={12} fontWeight="700">
            {t("session.plate_bar_label")}
          </AppText>
          <Input
            testID="plate-bar-input"
            value={barText}
            onChangeText={setBarText}
            keyboardType="decimal-pad"
            accessibilityLabel={t("session.plate_bar_label")}
          />
        </YStack>

        <YStack gap="1">
          <AppText color="textSecondary" fontSize={12} fontWeight="700">
            {t("session.plate_reps_label")}
          </AppText>
          <Input
            testID="plate-reps-input"
            value={repsText}
            onChangeText={setRepsText}
            keyboardType="number-pad"
            accessibilityLabel={t("session.plate_reps_label")}
          />
        </YStack>

        {result ? (
          <YStack gap="1" testID="plate-result">
            <AppText fontWeight="700" color="text">
              {`${t("session.plate_per_side")}: ${result.perSide} ${unit}`}
            </AppText>
            {result.plates.length === 0 ? (
              <AppText color="textSecondary">{t("session.plate_none")}</AppText>
            ) : (
              result.plates.map((plate) => (
                <AppText key={plate.weight} testID={`plate-row-${plate.weight}`} color="text">
                  {`${plate.count} × ${plate.weight} ${unit}`}
                </AppText>
              ))
            )}
            <AppText color="textSecondary">
              {`${t("session.plate_achievable")}: ${result.achievableTotal} ${unit}`}
            </AppText>
            {result.remainder > 0 ? (
              <AppText color="textSecondary">
                {t("session.plate_remainder", { amount: result.remainder, unit })}
              </AppText>
            ) : null}
          </YStack>
        ) : null}

        {/* The estimate is one decimal, not a load the plates can make: the hero types
          it into the total above when they want the plates for it. */}
        {oneRepMax !== null ? (
          <AppText testID="plate-one-rep-max" fontWeight="700" color="text">
            {t("session.plate_one_rep_max", { weight: oneRepMax.toFixed(1), unit })}
          </AppText>
        ) : null}

        {belowBar ? (
          <AppText testID="plate-below-bar" color="textSecondary">
            {t("session.plate_below_bar")}
          </AppText>
        ) : null}
      </YStack>
    </FormSheet>
  );
}
