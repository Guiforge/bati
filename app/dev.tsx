import { and, eq, lt } from "drizzle-orm";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ScrollView as RNScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { Paragraph } from "@/components/common/Paragraph";
import { ScreenBackButton } from "@/components/common/ScreenBackButton";
import { Text } from "@/components/common/Text";
import { Crest, type CrestShape } from "@/components/village/Crest";
import { useAmbianceDev } from "@/components/village/engine/dev/forcedLight";
import {
  calculateUserLevelFromXp,
  db,
  getTotalXp,
  getXpForLevel,
  listAdventures,
  schema,
  startAdventureRun,
} from "@/db";
import { getOrCreateBossFight } from "@/db/bossFights";
import { clearSeededExpeditions, seedExpedition } from "@/db/devSeedExpedition";
import { clearSeededHistory, countSeededSessions, seedHistory } from "@/db/devSeedHistory";
import { preferences } from "@/db/preferences";
import { baseRankOf, claimBases, claimStage, getVillageBuildings } from "@/db/village";
import { buy, hasRight, refreshPurchases } from "@/src/plus";
import { FAKE_STATES, type FakeState, setFakeState } from "@/src/purchaseSource.fake";
import { useSettingsStore } from "@/stores/settings";
import { useUserStore } from "@/stores/user";

// Dev-only screen: no i18n, no polish. Reachable from Settings, and only under __DEV__.

const { completedQuest, adventureRunSteps, bossFights } = schema;

// Levels are derived from the XP sum of completed sessions, so faking a level means faking a
// session. This one row carries the marker so it can be removed again instead of piling up.
const DEV_XP_NOTE = "__dev_xp";

async function setDevLevel(level: number): Promise<void> {
  await db.delete(completedQuest).where(eq(completedQuest.notes, DEV_XP_NOTE));
  const realXp = await getTotalXp();
  // Two thirds into the level, not on its first XP: a hero at 0 / 2,000 photographs as an empty
  // bar on Home and Victory, which is what the store screenshots are taken from.
  const base = getXpForLevel(level);
  const targetXp = base + Math.round(((getXpForLevel(level + 1) - base) * 2) / 3);
  // Real sessions can already put the hero above the target: XP is only ever added, never
  // deducted, so going down means deleting real history — not this screen's job.
  if (targetXp > realXp) {
    await db.insert(completedQuest).values({
      xpEarned: targetXp - realXp,
      durationSeconds: 0,
      notes: DEV_XP_NOTE,
    });
  }
}

// Forces the Village tab's light (iso map, flag on): the emulator's clock cannot be set.
function LightBoard() {
  const force = useAmbianceDev((s) => s.force);
  const set = useAmbianceDev((s) => s.set);
  return (
    <Card p="4" gap="3">
      <Text fontSize="4" fontWeight="700" color="text">
        Village light · {force ?? "auto"}
      </Text>
      <XStack gap="3">
        <AppButton
          testID="dev-light-auto"
          fullWidth={false}
          variant="outline"
          onPress={() => set(undefined)}
        >
          Auto
        </AppButton>
        <AppButton
          testID="dev-light-jour"
          fullWidth={false}
          variant="outline"
          onPress={() => set("jour")}
        >
          Day
        </AppButton>
        <AppButton testID="dev-light-nuit" fullWidth={false} onPress={() => set("nuit")}>
          Night
        </AppButton>
      </XStack>
    </Card>
  );
}

/** The pretend store: picking a state puts Bati+ on sale here, until "Real" or a restart. */
function StoreBoard() {
  const [fake, setFake] = useState<FakeState | null>(null);
  const [line, setLine] = useState("");
  const say = async (done = "") =>
    setLine(`${done} creation: ${(await hasRight("creation")) ? "yes" : "no"}`);
  const pick = async (next: FakeState | null) => {
    setFakeState(next);
    setFake(next);
    await refreshPurchases();
    await say();
  };
  const purchase = () =>
    buy("bati_plus").then(
      (owned) => say(owned ? "bought." : "not owned."),
      (error: unknown) => say(`${error}.`),
    );
  return (
    <Card p="4" gap="3">
      <Text fontSize="4" fontWeight="700" color="text">
        Bati+ store · {fake ?? "real"}
      </Text>
      <Text testID="dev-store-line" fontSize="2" color="textSecondary">
        {line}
      </Text>
      <XStack gap="3" flexWrap="wrap">
        {[null, ...FAKE_STATES].map((s) => (
          <AppButton
            key={s ?? "real"}
            testID={`dev-store-${s ?? "real"}`}
            fullWidth={false}
            variant={s === fake ? "primary" : "outline"}
            onPress={() => pick(s)}
          >
            {s ?? "real"}
          </AppButton>
        ))}
        <AppButton testID="dev-store-buy" fullWidth={false} onPress={purchase}>
          Buy
        </AppButton>
      </XStack>
    </Card>
  );
}

const crestOf = (c: Partial<CrestShape> & Pick<CrestShape, "animal">): CrestShape => ({
  manual: false,
  second: null,
  quarters: null,
  longestFlame: 3,
  rings: 3,
  ...c,
});
const second = (animal: "bear" | "stag" | "horse" | "ermine") => ({
  animal,
  stage: "young" as const,
});

/** Hard-coded crests for the screenshots of the village header: no database. */
const CREST_ROWS: [string, CrestShape][] = [
  ...(["bear", "stag", "horse", "salmon", "ermine"] as const).map((a): [string, CrestShape] => [
    a,
    crestOf({ animal: a }),
  ]),
  ["boar", crestOf({ animal: "boar", quarters: ["strength", "run"] })],
  ["bear + stag", crestOf({ animal: "bear", second: second("stag") })],
  ["stag + horse", crestOf({ animal: "stag", second: second("horse") })],
  ["salmon + ermine", crestOf({ animal: "salmon", second: second("ermine") })],
  ["chosen", crestOf({ animal: "stag", manual: true })],
  ["flame 1 / 0 rings", crestOf({ animal: "bear", longestFlame: 1, rings: 0 })],
  ["flame 3 / 1 ring", crestOf({ animal: "bear", longestFlame: 3, rings: 1 })],
  ["flame 5 / 3 rings", crestOf({ animal: "bear", longestFlame: 5, rings: 3 })],
  [
    "worst: bear + stag, 9 rings, chosen",
    crestOf({ animal: "bear", second: second("stag"), longestFlame: 5, rings: 9, manual: true }),
  ],
  [
    "worst: boar chosen, flame 5, 9 rings",
    crestOf({
      animal: "boar",
      quarters: ["strength", "run"],
      longestFlame: 5,
      rings: 9,
      manual: true,
    }),
  ],
  ["bear + stag, 5 rings", crestOf({ animal: "bear", second: second("stag"), rings: 5 })],
  ["bear + stag, 6 rings", crestOf({ animal: "bear", second: second("stag"), rings: 6 })],
  ["bear + stag, 10 rings", crestOf({ animal: "bear", second: second("stag"), rings: 10 })],
  ["bear + stag, 12 rings", crestOf({ animal: "bear", second: second("stag"), rings: 12 })],
  ["bear + stag, 14 rings", crestOf({ animal: "bear", second: second("stag"), rings: 14 })],
];
const CREST_SIZES = [24, 48, 56, 96] as const;
const CREST_GROUNDS = [
  ["bgDark", "bgDark", false],
  ["surface2", "surface2", false],
  ["painting", "surface", true],
] as const;

function CrestBoard() {
  return (
    <Card p="4" gap="3">
      <Text fontSize="4" fontWeight="700" color="text">
        Crests
      </Text>
      {CREST_ROWS.map(([name, crest]) => (
        <YStack key={name} gap="2">
          <Text fontSize="2" color="textSecondary">
            {name}
          </Text>
          {CREST_GROUNDS.map(([ground, bg, onPainting]) => (
            <XStack key={ground} bg={bg} p="2" gap="3" items="center">
              {CREST_SIZES.map((size) => (
                <Crest key={size} crest={crest} size={size} onPainting={onPainting} />
              ))}
            </XStack>
          ))}
        </YStack>
      ))}
    </Card>
  );
}

export default function DevScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Selector, not the whole store: this screen must not re-render on every settings write.
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);

  const [xp, setXp] = useState(0);
  const [seeded, setSeeded] = useState(0);
  const [status, setStatus] = useState("");
  const [feastsShown, setFeastsShown] = useState("…");

  const refresh = useCallback(() => {
    getTotalXp()
      .then(setXp)
      .catch(() => setStatus("XP read failed"));
    countSeededSessions()
      .then(setSeeded)
      .catch(() => setStatus("Seed count read failed"));
    preferences
      .getBigFeastsShown()
      .then((ids) => setFeastsShown(JSON.stringify(ids)))
      .catch(() => setStatus("Feasts read failed"));
  }, []);

  useEffect(refresh, [refresh]);

  const level = calculateUserLevelFromXp(xp);

  const jumpLevel = useCallback(
    (delta: number) => {
      setDevLevel(Math.max(1, level + delta))
        .then(() => {
          setStatus("");
          refresh();
        })
        .catch(() => setStatus("Level change failed"));
    },
    [level, refresh],
  );

  const clearDevXp = useCallback(() => {
    db.delete(completedQuest)
      .where(eq(completedQuest.notes, DEV_XP_NOTE))
      .then(() => {
        setStatus("");
        refresh();
      })
      .catch(() => setStatus("Reset failed"));
  }, [refresh]);

  const runSeed = useCallback(
    (years: number) => {
      setStatus(`Seeding ${years}y…`);
      seedHistory(years)
        .then(({ sessions, exercises }) => {
          setStatus(`Seeded ${sessions} sessions, ${exercises} exercise rows`);
          refresh();
        })
        .catch((e: unknown) => setStatus(e instanceof Error ? e.message : "Seed failed"));
    },
    [refresh],
  );

  // For the store shots: every building claimed at its present stage, so the map shows no pending upgrade.
  const claimVillage = useCallback(() => {
    getVillageBuildings()
      .then(async (buildings) => {
        await claimStage(buildings);
        await claimBases(
          buildings.map((b) => ({ code: b.code, base: baseRankOf(buildings, b.code) })),
        );
        setStatus("Village claimed");
      })
      .catch((e: unknown) => setStatus(e instanceof Error ? e.message : "Claim failed"));
  }, []);

  const clearSeed = useCallback(() => {
    clearSeededHistory()
      .then(() => {
        setStatus("");
        refresh();
      })
      .catch(() => setStatus("Clear failed"));
  }, [refresh]);

  const runExpedition = useCallback(() => {
    setStatus("Seeding an outing…");
    seedExpedition()
      .then((seeded) => {
        setStatus(`${seeded.leaguesM} m over ${seeded.points} points`);
        router.push(`/recap?session=${encodeURIComponent(seeded.uuid)}` as never);
      })
      .catch((e: unknown) => setStatus(e instanceof Error ? e.message : "Expedition seed failed"));
  }, [router]);

  const clearExpedition = useCallback(() => {
    clearSeededExpeditions()
      .then(() => setStatus("Seeded outings removed"))
      .catch(() => setStatus("Clear failed"));
  }, []);

  // Boss adventures are campaigns whose last step is the fight, so getting there normally means
  // playing every step before it. This completes them and drops straight into the final step.
  const startBossFight = useCallback(
    async (nearlyDead: boolean) => {
      const boss = (await listAdventures()).find((a) => a.kind === "boss");
      if (!boss) {
        setStatus("No boss adventure in the seed data");
        return;
      }

      const run = await startAdventureRun({ adventureId: boss.id });
      const last = run.steps[run.steps.length - 1];
      if (!last) {
        setStatus("Boss adventure has no steps");
        return;
      }

      const now = new Date();
      await db
        .update(adventureRunSteps)
        .set({ status: "completed", completedAt: now })
        .where(
          and(
            eq(adventureRunSteps.runId, run.run.id),
            lt(adventureRunSteps.stepIndex, last.stepIndex),
          ),
        );
      await db
        .update(adventureRunSteps)
        .set({ status: "active", startedAt: now, completedAt: null, completedSessionId: null })
        .where(eq(adventureRunSteps.id, last.id));

      // One session cannot normally take a boss from full HP to zero, so the victory screen is
      // otherwise a multi-session wait to look at.
      const fight = await getOrCreateBossFight(boss.id, "medium");
      if (fight) {
        await db
          .update(bossFights)
          .set({ currentHp: nearlyDead ? 1 : fight.totalHp, defeatedAt: null })
          .where(eq(bossFights.id, fight.id));
      }

      router.push(`/quests/${last.questId}?level=medium&runStepId=${last.id}` as never);
    },
    [router],
  );

  const runBossFight = useCallback(
    (nearlyDead: boolean) => {
      startBossFight(nearlyDead).catch((e: unknown) => {
        setStatus(e instanceof Error ? e.message : "Boss fight failed");
      });
    },
    [startBossFight],
  );

  if (!__DEV__) return null;

  return (
    <YStack flex={1} bg="background" pt={insets.top} pb={insets.bottom}>
      <XStack px="4" py="3" items="center" gap="3">
        <ScreenBackButton />
        <Text fontSize={20} fontWeight="700" color="text">
          Dev tools
        </Text>
      </XStack>

      <RNScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        {/* The local "already shown" key of the big feasts, for .maestro/big-feast-shown-once.yaml. */}
        <Text testID="dev-big-feasts-shown" fontSize="2" color="textSecondary">
          bigFeastsShown={feastsShown}
        </Text>

        <Card p="4" gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            Hero level {level} — {xp} XP
          </Text>
          <XStack gap="2">
            <AppButton fullWidth={false} variant="outline" onPress={() => jumpLevel(-1)}>
              -1
            </AppButton>
            <AppButton fullWidth={false} onPress={() => jumpLevel(1)}>
              +1
            </AppButton>
            <AppButton fullWidth={false} onPress={() => jumpLevel(5)}>
              +5
            </AppButton>
            <AppButton fullWidth={false} variant="outline" onPress={clearDevXp}>
              Clear fake XP
            </AppButton>
          </XStack>
          <Paragraph fontSize="2" color="textSecondary">
            Going down only removes fake XP: real sessions keep their levels.
          </Paragraph>
        </Card>

        <Card p="4" gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            Fake history — {seeded} sessions
          </Text>
          <XStack gap="2">
            <AppButton fullWidth={false} onPress={() => runSeed(1)}>
              1y
            </AppButton>
            <AppButton fullWidth={false} onPress={() => runSeed(3)}>
              3y
            </AppButton>
            <AppButton fullWidth={false} onPress={() => runSeed(5)}>
              5y
            </AppButton>
            <AppButton fullWidth={false} variant="outline" onPress={clearSeed}>
              Clear
            </AppButton>
          </XStack>
          <Paragraph fontSize="2" color="textSecondary">
            For profiling the real screens against a real row count. Sessions and exercises only,
            built from the quest catalogue. Seeding again replaces the batch; Clear removes it and
            leaves real history untouched. 5y is ~910 sessions and takes a moment.
          </Paragraph>
        </Card>

        <Card p="4" gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            Village
          </Text>
          <Paragraph fontSize="2" color="textSecondary">
            There is no "max out village" button any more: it wrote to village_buildings and
            village_stats, which nothing reads. Every level on that screen is derived from the
            session journal, so seeding history above is what actually grows the village.
          </Paragraph>
          <AppButton fullWidth={false} variant="outline" onPress={claimVillage}>
            Claim village
          </AppButton>
        </Card>

        <CrestBoard />

        <LightBoard />

        <StoreBoard />

        <Card p="4" gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            Boss fight
          </Text>
          <AppButton testID="dev-boss-fight" onPress={() => runBossFight(false)}>
            Jump to boss fight
          </AppButton>
          <AppButton variant="outline" onPress={() => runBossFight(true)}>
            Jump to boss fight (1 HP)
          </AppButton>
        </Card>

        <Card p="4" gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            Fake expedition
          </Text>
          <Paragraph fontSize="2" color="textSecondary">
            One finished outing with a synthetic trace, written through the real writers, then
            straight to its recap. The only way to see the map without going outside — and no
            evidence whatsoever that the service records a trace, which only a walk can say.
          </Paragraph>
          <AppButton
            testID="dev-pairing"
            variant="outline"
            onPress={() => router.push("/pairing" as never)}
          >
            Companions (multiplayer lot 0)
          </AppButton>
          <AppButton testID="dev-seed-expedition" onPress={runExpedition}>
            Seed an outing, open the recap
          </AppButton>
          <AppButton variant="outline" onPress={clearExpedition}>
            Clear seeded outings
          </AppButton>
        </Card>

        {/* The one preference with no Settings row, because Android owns it. Here because
            "reduced motion is respected" was on the roadmap for months as something nobody had
            ever observed, and every animation in this app is finite by design, so a screenshot
            taken a second late shows a still frame either way. A number you can read is the
            only instrument that works. Toggle "Remove animations" in Android's accessibility
            settings and come back: this flips without a relaunch, or the watch is broken. */}
        <Card p="4" gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            Reduced motion · {reducedMotion ? "on" : "off"}
          </Text>
          <Paragraph fontSize="2" color="textSecondary">
            Read from Android, never from a stored value. `adb shell settings put global
            transition_animation_scale 0` is the same switch.
          </Paragraph>
        </Card>

        <Card p="4" gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            Onboarding
          </Text>
          <AppButton
            variant="outline"
            onPress={() => {
              preferences
                .setHasFinishedOnboarding(false)
                .then(() => useUserStore.setState({ hasFinishedOnboarding: false }))
                .catch(() => setStatus("Reset failed"));
            }}
          >
            Replay onboarding
          </AppButton>
        </Card>

        {status ? (
          <Text fontSize="2" color="textSecondary">
            {status}
          </Text>
        ) : null}
      </RNScrollView>
    </YStack>
  );
}
