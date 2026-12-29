import { Image } from "expo-image";
import { useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { FormSheet } from "@/components/common/FormSheet";
import { Text } from "@/components/common/Text";
import { PATH_PICTURES } from "@/constants/pathAssets";
import type { PathTreeNode } from "@/db/exercises";
import { pathName } from "@/db/paths";
import { HOLD_FLOOR } from "@/db/progress";
import { localizedName } from "@/src/i18n/localized";
import type { AppLanguage } from "@/stores/settings";

import { Pips } from "./Pips";
import { pipsOf, RING } from "./pathGeometry";

type Props = {
  node: PathTreeNode | null;
  /** The name of the movement this one follows, for "Comes after X". */
  parentName: string | null;
  lightened: boolean;
  language: AppLanguage;
  onClose: () => void;
};

/** What is left to do on this movement. */
function standing(node: PathTreeNode, parentName: string | null, lightened: boolean, t: TFunction) {
  if (node.setAside) return t("pathTrees.aside_text");
  if (node.state === "acquired") return t("pathTrees.acquired_text");
  if (node.state === "ahead") return t("pathTrees.ahead_text", { name: parentName ?? "" });
  if (lightened) return t("pathTrees.lightened_text");
  return t("pathTrees.left", { count: node.required - node.metTarget });
}

/** The path the movement sits on: named when only one passes through it, else the shared trunk. */
function voieOf(node: PathTreeNode, language: AppLanguage, t: TFunction) {
  const only = node.summits.length === 1 ? node.summits[0] : undefined;
  if (!only) return t("pathTrees.trunk");
  return pathName(only.enName, language) ?? localizedName(only, language);
}

function SheetBody({
  node,
  parentName,
  lightened,
  language,
  onClose,
}: Omit<Props, "node"> & { node: PathTreeNode }) {
  const { t } = useTranslation();
  const router = useRouter();
  const picture = PATH_PICTURES[node.exercise.enName];
  const pips = pipsOf(node, lightened);
  const floor = HOLD_FLOOR[node.exercise.enName];
  const after =
    node.next.length > 0
      ? t("pathTrees.next", { names: node.next.map((n) => localizedName(n, language)).join(", ") })
      : t("pathTrees.summit");

  return (
    <YStack gap="3">
      <XStack gap="3">
        <Image
          source={node.state === "ahead" ? picture?.sketch : picture?.color}
          style={{
            width: 112,
            height: 112,
            borderRadius: 7,
            borderWidth: 2,
            borderColor: RING[node.state],
          }}
          contentFit="cover"
          accessible={false}
        />
        <YStack flex={1} gap="1">
          <Text fontSize={12} fontWeight="700" color="textSecondary">
            {voieOf(node, language, t)}
          </Text>
          <Text fontSize={14} lineHeight="19px" color="text">
            {standing(node, parentName, lightened, t)}
          </Text>
          {floor !== undefined && node.state === "current" && !node.setAside ? (
            <Text fontSize={13} lineHeight="18px" color="textSecondary">
              {t("progression.hold_floor", { seconds: floor })}
            </Text>
          ) : null}
          {pips !== null ? (
            <YStack mt={4}>
              <Pips done={pips} size={14} gap={7} />
            </YStack>
          ) : null}
        </YStack>
      </XStack>
      <Text fontSize={14} color="textSecondary">
        {after}
      </Text>
      <AppButton
        onPress={() => {
          // Close first: a modal left open would sit above the next screen.
          onClose();
          router.push(`/exercises/${node.exercise.id}` as never);
        }}
        marginTop={8}
      >
        {t("pathTrees.open")}
      </AppButton>
    </YStack>
  );
}

/** What a tap on a movement opens: its path, what is left to do, what comes next, the way to its page. */
export function PathNodeSheet({ node, onClose, ...rest }: Props) {
  // The last node stays while the sheet slides away: the caller's null would empty it mid-animation.
  const [kept, setKept] = useState<{ node: PathTreeNode; parentName: string | null } | null>(null);
  if (node && (kept?.node !== node || kept.parentName !== rest.parentName)) {
    setKept({ node, parentName: rest.parentName });
  }
  const shown = node ? { node, parentName: rest.parentName } : kept;

  return (
    <FormSheet
      open={node !== null}
      title={shown ? localizedName(shown.node.exercise, rest.language) : ""}
      onClose={onClose}
    >
      {shown ? <SheetBody {...rest} {...shown} onClose={onClose} /> : null}
    </FormSheet>
  );
}
