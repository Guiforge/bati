import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useWindowDimensions, View, type ViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { YStack } from "tamagui";
import { Deck } from "@/components/chronicle/Deck";
import { monthPanelOf, panelsOf } from "@/components/chronicle/panels";
import { Turner } from "@/components/chronicle/Turner";
import {
  type VillagePicture,
  VillagePictures,
  type VillageShot,
} from "@/components/chronicle/VillagePictures";
import { YearPanel } from "@/components/chronicle/YearPanel";
import { AppButton } from "@/components/common/AppButton";
import { Skeleton } from "@/components/common/Skeleton";
import { useToast } from "@/components/common/Toast";
import { Share2 } from "@/components/icons";
import { NMuted, NPage, NText } from "@/components/journal/nocturne";
import { ChronicleCard } from "@/components/share/ChronicleCard";
import { MAX_CARD, sendCard } from "@/components/share/sendCard";
import { type Chronicle, chronicleWindow, getChronicle, monthToOpen } from "@/db/chronicle";
import { reportError } from "@/src/reportError";

/**
 * Four states apart, so none can speak for another: a read that failed must never read as a year
 * with nothing in it, and a closed month must never read as either.
 */
type Loaded =
  | { status: "loading" }
  | { status: "closed" }
  | { status: "failed" }
  | { status: "ready"; year: number; chronicle: Chronicle | null };

/** A panel's shape, and what the header, the button and the turner leave it on a small phone. */
const PANEL_RATIO = 392 / 338;
const PANEL_MIN = 330;
const AROUND_PANEL = 58 + 6 + 56 + 8 + 8 + 48;

/**
 * The year's chronicle, one panel at a time, each a picture to send, down to the final one that
 * holds the whole year. Opened from the Journal in December and January only (`chronicleToOpen`);
 * read on the phone from the journal, and sent as the panel on screen.
 *
 * With `?span=month`, the month just finished in a single panel, for its first days (`monthToOpen`).
 */
export default function ChronicleScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width - 22, MAX_CARD);
  const { span } = useLocalSearchParams<{ span?: string }>();
  const month = span === "month";
  const closed = month ? "chronicle.month.closed" : "chronicle.closed";
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  useEffect(() => {
    const read = async (): Promise<Loaded> => {
      const now = new Date();
      const window = month ? await monthToOpen(now) : chronicleWindow(now);
      if (!window) return { status: "closed" };
      return { status: "ready", year: window.year, chronicle: await getChronicle(window) };
    };
    read()
      .then(setLoaded)
      .catch((error: unknown) => {
        reportError("chronicle.load", error);
        setLoaded({ status: "failed" });
      });
  }, [month]);

  if (loaded.status !== "ready" || !loaded.chronicle) {
    return (
      <NPage title={t("chronicle.title")} testID="chronicle-screen">
        {loaded.status === "loading" ? (
          <YStack items="center" mt={11}>
            <Skeleton height={cardWidth} width={cardWidth} bg="surface2" />
          </YStack>
        ) : loaded.status === "ready" ? (
          <NMuted testID="chronicle-empty" mt={11}>
            {t("chronicle.empty", { year: loaded.year })}
          </NMuted>
        ) : (
          <NMuted testID={`chronicle-${loaded.status}`} mt={11}>
            {t(loaded.status === "closed" ? closed : "common.error")}
          </NMuted>
        )}
      </NPage>
    );
  }

  return <Pictures chronicle={loaded.chronicle} month={month} />;
}

/** The panels, and the one on screen to send. */
function Pictures({ chronicle, month }: { chronicle: Chronicle; month: boolean }) {
  const { t } = useTranslation();
  const { showError } = useToast();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cardWidth = Math.min(width - 22, MAX_CARD);
  const [busy, setBusy] = useState(false);
  const [{ index, forward }, setTurn] = useState({ index: 0, forward: true });
  const turn = (to: number) => setTurn((was) => ({ index: to, forward: to > was.index }));
  const [painted, setPainted] = useState<number | null>(null);
  const holding = busy || painted !== index;
  // The village at the close of the year, then at its start (`VillagePictures`).
  const [village, setVillage] = useState<readonly VillagePicture[]>([]);
  // Read synchronously, as on the share screen: two taps in one frame must not send two pictures.
  const working = useRef(false);
  const card = useRef<ViewInstance>(null);

  // Promise chain, no `try ... finally`: the React Compiler cannot lower one.
  const send = async () => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    await sendCard(card).catch((error: unknown) => {
      reportError("chronicle.image", error);
      showError(t("share.failed"));
    });
    working.current = false;
    setBusy(false);
  };

  const panels = month ? [monthPanelOf(chronicle)] : panelsOf(chronicle);
  const kind = panels[index] ?? "final";
  const last = panels.length - 1;
  // The year's final picture always shows the village; a month draws it only to tell it.
  const shots: VillageShot[] =
    month && kind !== "village" ? [] : [{ at: chronicle.to, tier: chronicle.villageTier }];
  if (panels.includes("village") && chronicle.startTier !== chronicle.villageTier) {
    shots.push({ at: new Date(chronicle.since.getTime() - 1), tier: chronicle.startTier });
  }
  const panelHeight = Math.max(
    PANEL_MIN,
    Math.min(cardWidth * PANEL_RATIO, height - insets.top - insets.bottom - AROUND_PANEL),
  );
  const onPainted = () => setPainted(index);

  return (
    <NPage
      title={t("chronicle.title")}
      testID="chronicle-screen"
      right={
        index < last ? (
          <YStack
            testID="chronicle-last"
            onPress={() => turn(last)}
            minH={48}
            my={-6}
            px={6}
            justify="center"
            opacity="press:0.7"
            accessibilityRole="button"
          >
            <NText fontSize={14} color="primaryText">
              {t("chronicle.panels.last")}
            </NText>
          </YStack>
        ) : null
      }
    >
      <VillagePictures
        shots={shots}
        waits={panels.length > 1 && panels[0] !== "village"}
        onPicture={(i, picture) =>
          setVillage((all) => shots.map((_, k) => (k === i ? picture : all[k])))
        }
      />
      <YStack items="center" gap={8} mt={6}>
        {/* Above the card, which runs past a small phone's fold with a square painting on top:
            the one thing this screen is for stays on screen. */}
        <YStack width={cardWidth}>
          <AppButton
            testID="chronicle-send"
            disabled={holding}
            height={56}
            icon={
              <Share2 size={20} color={`${holding ? "textSecondary" : "text"}`} strokeWidth={2.5} />
            }
            onPress={() => {
              send().catch((error: unknown) => reportError("chronicle.image", error));
            }}
          >
            {t("share.send_image")}
          </AppButton>
        </YStack>
        <Deck
          index={index}
          count={panels.length}
          forward={forward}
          width={cardWidth}
          locked={busy}
          onTurn={turn}
        >
          {/* `collapsable={false}`: a flattened view has no native node for the capture to find. */}
          <View ref={card} collapsable={false}>
            {kind === "final" ? (
              <ChronicleCard
                chronicle={chronicle}
                width={cardWidth}
                village={village[0]}
                onPainted={onPainted}
              />
            ) : (
              <YearPanel
                key={kind}
                kind={kind}
                chronicle={chronicle}
                month={month}
                width={cardWidth}
                height={panelHeight}
                village={village}
                onPainted={onPainted}
              />
            )}
          </View>
        </Deck>
        {last > 0 ? (
          <YStack width={cardWidth}>
            <Turner index={index} count={panels.length} onTurn={turn} />
          </YStack>
        ) : null}
      </YStack>
    </NPage>
  );
}
