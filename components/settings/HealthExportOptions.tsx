import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Text } from "@/components/common/Text";
import { Clock, Map as MapIcon } from "@/components/icons";
import { SettingRow } from "@/components/settings/SettingRow";
import type { HealthExportState } from "@/src/healthExport/sync";

type Props = {
  details: Extract<HealthExportState, { kind: "on" | "withdrawn" }>;
  busy: boolean;
  /** Android's answer to the last tap on the route option, said on this visit only. */
  routeRefused: boolean;
  onRoute(): void;
  onHistory(start: boolean): void;
};

/** What Health Connect holds and what it still waits for, in one line; null when both are 0. */
function statusLine(details: Props["details"], t: TFunction): string | null {
  const sent = details.sent > 0 ? t("healthExport.sent", { count: details.sent }) : null;
  const waiting =
    details.pending > 0 ? t("healthExport.pending", { count: details.pending }) : null;
  return sent && waiting ? t("healthExport.status", { sent, waiting }) : (sent ?? waiting);
}

/**
 * What sits under the Health Connect switch: while it is on, "with the GPS route" and the past
 * sessions (a row, or their progress and a way to stop); on or withdrawn, the counts: what Health
 * Connect holds, what waits, what it refused. Progress lives here and nowhere else in the app.
 */
export function HealthExportOptions({ details, busy, routeRefused, onRoute, onHistory }: Props) {
  const { t } = useTranslation();
  const { route, history } = details;
  const status = statusLine(details, t);
  return (
    <>
      {/* Only while the switch reads on: withdrawn, it reads off and offers nothing under it. */}
      {details.kind === "on" ? (
        <>
          <SettingRow
            testID="health-export-route"
            icon={<MapIcon size={22} color="text" />}
            label={t("healthExport.route")}
            value={route ? t("common.on") : t("common.off")}
            checked={route}
            disabled={busy}
            onPress={onRoute}
          />
          <Text fontSize="3" color="textSecondary" px="3">
            {routeRefused && !route
              ? t("healthExport.route_refused")
              : t("healthExport.route_explain")}
          </Text>

          {history.running ? (
            // The row it replaces, at its height: a run never makes the screen longer.
            <SettingRow
              testID="health-export-history-stop"
              icon={<Clock size={22} color="text" />}
              label={t("healthExport.history_progress", {
                done: history.done,
                total: history.total,
              })}
              value={t("healthExport.history_stop")}
              onPress={() => onHistory(false)}
            />
          ) : history.left > 0 ? (
            <SettingRow
              testID="health-export-history"
              icon={<Clock size={22} color="text" />}
              label={t("healthExport.history_row")}
              disabled={busy}
              onPress={() => onHistory(true)}
            />
          ) : null}
        </>
      ) : null}

      {/* While a run is on, its batch in flight would read as waiting: the progress says it. */}
      {status && !history.running ? (
        <Text testID="health-export-pending" fontSize="3" color="textSecondary" px="3">
          {status}
        </Text>
      ) : null}
      {details.failed > 0 ? (
        <Text testID="health-export-failed" fontSize="3" color="textSecondary" px="3">
          {t("healthExport.failed", { count: details.failed })}
        </Text>
      ) : null}
    </>
  );
}
