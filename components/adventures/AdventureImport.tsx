import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView } from "react-native";
import { XStack, YStack } from "tamagui";
import { monsterName } from "@/components/adventures/monsterName";
import { Fold } from "@/components/bosses/Fold";
import { AppButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { Chip } from "@/components/common/Chip";
import { Paragraph } from "@/components/common/Paragraph";
import { Text } from "@/components/common/Text";
import { useToast } from "@/components/common/Toast";
import { Download, Info } from "@/components/icons";
import { ImportArrives, ImportClashes } from "@/components/quests/ImportNotes";
import { getAdventureAsset, getBossAsset } from "@/constants/assetMap";
import { BOSS_LINE_MOMENTS, type HeroBossLines } from "@/db/bossVoice";
import type { Monster } from "@/db/heroAdventures";
import {
  type AdventureFile,
  AdventureFileError,
  type AdventurePreview,
  importAdventure,
  shownCover,
} from "@/src/adventureFile";
import { releaseIncomingFile } from "@/src/incomingFile";
import { reportError } from "@/src/reportError";
import type { AppLanguage } from "@/stores/settings";

/**
 * An adventure someone sent, shown before it is filed with the hero's own: its cover, its text,
 * its end, and for each step whether the quest is already on this phone, arrives with the
 * adventure, or is unknown to this version and left out. One button, no per-step choice: the hero
 * edits or retires it afterwards with the adventure editor. Rendered by `app/quest-import.tsx`.
 */
export function AdventureImport({
  file,
  preview,
  language,
}: {
  file: AdventureFile;
  preview: AdventurePreview;
  language: AppLanguage;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { showError, showSuccess } = useToast();
  const [asCopy, setAsCopy] = useState(false);
  const [busy, setBusy] = useState(false);
  // Read synchronously, unlike the state: a double tap imported twice.
  const working = useRef(false);

  const { adventure } = file;
  const { existing, running } = preview;
  // A run under way forces the copy, so the chips are not offered and the button says "add".
  const updating = existing !== null && !asCopy && !running;
  const cover = shownCover(adventure);
  const end = shownEnd(adventure.end, preview);

  // No try/finally: the React Compiler does not compile a function that has one.
  const onImport = async () => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    const done = await save(file, asCopy);
    working.current = false;
    setBusy(false);
    if ("error" in done) {
      showError(t(done.error));
      return;
    }
    releaseIncomingFile();
    showSuccess(t(done.updated ? "adventures.import_updated" : "adventures.import_done"));
    // Down to the gallery, then the adventure on it, whichever button or chat opened the file.
    router.dismissTo("/adventures" as never);
    router.push(`/adventures/${done.id}` as never);
  };

  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 24 }}
      >
        <Image
          source={getAdventureAsset(cover)}
          style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 12 }}
          contentFit="cover"
        />
        <YStack gap="2">
          <Text
            testID="adventure-import-title"
            fontFamily="heading"
            fontWeight="700"
            fontSize={22}
            color="text"
          >
            {adventure.title}
          </Text>
          {adventure.description ? (
            <Paragraph color="textSecondary" numberOfLines={6}>
              {adventure.description}
            </Paragraph>
          ) : null}
        </YStack>

        {existing ? (
          <Card gap="3" testID="adventure-import-existing">
            <XStack gap="2" items="center">
              {/* Neutral: meeting an adventure you already have is the normal case, not a warning. */}
              <Info size={18} color="textSecondary" />
              <Text flex={1} color="text" fontWeight="700">
                {t("adventures.import_existing", { title: existing.title })}
              </Text>
            </XStack>
            {running ? (
              <Text testID="adventure-import-running" color="textSecondary" fontSize={13}>
                {t("adventures.import_running")}
              </Text>
            ) : (
              <XStack gap="2" flexWrap="wrap">
                <Chip
                  testID="adventure-import-update"
                  label={t("adventures.import_choice_update")}
                  tone={asCopy ? "default" : "primary"}
                  onPress={() => setAsCopy(false)}
                />
                <Chip
                  testID="adventure-import-copy"
                  label={t("adventures.import_choice_copy")}
                  tone={asCopy ? "primary" : "default"}
                  onPress={() => setAsCopy(true)}
                />
              </XStack>
            )}
          </Card>
        ) : null}

        <ImportArrives arrives={preview.arrives} />
        <ImportClashes
          names={preview.arrives.clashes}
          gameNames={preview.arrives.gameNames}
          gameQuests={preview.arrives.gameQuests}
        />

        <YStack gap="2">
          <Text fontWeight="700" fontSize={14} color="textSecondary">
            {t("adventures.import_steps")}
          </Text>
          {preview.steps.map((step, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a file's steps have no id, and a quest can appear twice.
            <StepRow key={i} index={i} step={step} />
          ))}
        </YStack>

        <EndPreview preview={preview} end={end} language={language} />
      </ScrollView>

      <YStack px="4" pt="2" pb="3">
        <AppButton
          testID="adventure-import-confirm"
          disabled={busy}
          icon={
            <Download size={18} color={`${busy ? "textSecondary" : "white"}`} strokeWidth={2.5} />
          }
          onPress={() => {
            onImport().catch((error: unknown) => reportError("adventures.import", error));
          }}
        >
          {t(updating ? "adventures.import_confirm_update" : "adventures.import_confirm")}
        </AppButton>
      </YStack>
    </>
  );
}

/**
 * How the adventure ends. The boss is the surprise of someone else's adventure: the page says one
 * waits and opens on the decision (what arrives, what is already here). Its name, its picture and
 * what it will say are one tap away, for the hero who would rather look before filing a stranger's
 * pictures. A boss this version lacks arrives as a route.
 */
function EndPreview({
  preview,
  end,
  language,
}: {
  preview: AdventurePreview;
  end: AdventureFile["adventure"]["end"];
  language: AppLanguage;
}) {
  const { t } = useTranslation();
  return (
    <YStack gap="2">
      <Text testID="adventure-import-end" color="textSecondary" fontSize={14}>
        {preview.monster ? t("packs.adventure_boss") : t("adventures.editor_end_route")}
      </Text>
      {preview.monster ? (
        <Fold testID="adventure-import-boss-toggle" size={14} title={t("packs.see_boss")}>
          <Text testID="adventure-import-boss-name" color="text" fontWeight="600">
            {bossLabel(end, monsterName(preview.monster, language))}
          </Text>
          <BossPortrait monster={preview.monster} end={end} />
          <BossLines end={end} known />
        </Fold>
      ) : null}
      {preview.monsterUnknown ? (
        <Text testID="adventure-import-boss-unknown" color="textSecondary" fontSize={13}>
          {t("adventures.import_boss_unknown")}
        </Text>
      ) : null}
    </YStack>
  );
}

function StepRow({ index, step }: { index: number; step: AdventurePreview["steps"][number] }) {
  const { t } = useTranslation();
  return (
    <XStack
      testID={`adventure-import-step-${index}`}
      gap="3"
      items="center"
      p="2"
      opacity={step.status === "missing" ? 0.5 : 1}
    >
      <Text color="textSecondary" fontWeight="700" width={20}>
        {index + 1}
      </Text>
      <YStack flex={1}>
        <Text color="text" fontWeight="600" numberOfLines={2}>
          {step.title}
        </Text>
        <Text fontSize={13} color="textSecondary">
          {t(`adventures.import_step_${step.status}`)}
        </Text>
      </YStack>
    </XStack>
  );
}

function BossLines({ end, known }: { end: AdventureFile["adventure"]["end"]; known: boolean }) {
  const { t } = useTranslation();
  const lines: HeroBossLines | undefined = known && end.kind === "boss" ? end.lines : undefined;
  const spoken = BOSS_LINE_MOMENTS.filter((m) => (lines?.[m].length ?? 0) > 0);
  if (spoken.length === 0) return null;
  const count = spoken.reduce((n, m) => n + (lines?.[m].length ?? 0), 0);
  return (
    <Fold
      testID="adventure-import-boss-lines-toggle"
      size={14}
      title={t("adventures.import_boss_lines", { count })}
    >
      <YStack testID="adventure-import-boss-lines" gap="2">
        {spoken.map((m) => (
          <YStack key={m} gap={2}>
            <Text fontSize={13} fontWeight="700" color="textSecondary">
              {t(`adventures.editor_boss_lines_${m}`)}
            </Text>
            {lines?.[m].map((line) => (
              <Text key={line} color="text" fontStyle="italic">
                {line}
              </Text>
            ))}
          </YStack>
        ))}
      </YStack>
    </Fold>
  );
}

/** A boss already here is kept as it is by the import: show that one, not the file's words and pictures. */
function shownEnd(
  end: AdventureFile["adventure"]["end"],
  { boss, monster }: AdventurePreview,
): AdventureFile["adventure"]["end"] {
  if (!boss) return end;
  return {
    kind: "boss",
    monster: monster?.key ?? "",
    name: boss.name,
    lines: boss.lines,
    art: boss.art,
  };
}

/** The name the file's sender gave their boss, else the painted one's. */
function bossLabel(end: AdventureFile["adventure"]["end"], painted: string): string {
  return (end.kind === "boss" && end.name) || painted;
}

/** The import, or the sentence that says why it failed. Never rejects. */
async function save(
  file: AdventureFile,
  asCopy: boolean,
): Promise<{ id: number; updated: boolean } | { error: string }> {
  try {
    return await importAdventure(file, { asCopy });
  } catch (error) {
    if (error instanceof AdventureFileError) return { error: `adventures.import_${error.reason}` };
    reportError("adventures.import", error);
    return { error: "adventures.import_failed" };
  }
}

/** The boss as it will look: the sender's picture when the file has one, else the painting. */
function BossPortrait({
  monster,
  end,
}: {
  monster: Monster | null;
  end: AdventureFile["adventure"]["end"];
}) {
  if (!monster) return null;
  return (
    <Image
      testID="adventure-import-boss-art"
      source={getBossAsset(
        monster.bossImagePath,
        0,
        undefined,
        end.kind === "boss" ? end.art : undefined,
      )}
      style={{ width: 96, height: 96, borderRadius: 12 }}
      contentFit="cover"
      accessible={false}
    />
  );
}
