import i18next from "i18next";
import { bossGender } from "@/constants/bosses";
import es from "@/locales/es.json";
import fr from "@/locales/fr.json";

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

// "La Grande-Duchesse · VAINCU": every boss label was masculine, whoever the boss was.
const i18n = i18next.createInstance();
i18n.init({
  lng: "fr",
  resources: { fr: { translation: fr }, es: { translation: es } },
  interpolation: { escapeValue: false },
});

const duchess = "assets/images/bosses/high_duchess.webp";
const ram = "assets/images/bosses/steel_ram.webp";

describe("a boss's labels agree with its name", () => {
  test("the Grande-Duchesse is vaincue and enragée, the ram vaincu", () => {
    expect(i18n.t("boss.defeated", { context: bossGender(duchess) })).toBe("VAINCUE");
    expect(i18n.t("boss.enraged", { context: bossGender(duchess) })).toBe("ENRAGÉE");
    expect(i18n.t("journal.felled_on", { context: bossGender(duchess), date: "1" })).toBe(
      "Vaincue · 1",
    );
    expect(i18n.t("boss.defeated", { context: bossGender(ram) })).toBe("VAINCU");
    expect(i18n.t("boss.defeated", { lng: "es", context: bossGender(duchess) })).toBe("VENCIDA");
  });

  test("a boss the hero named, or an unpainted one, keeps the plain word", () => {
    expect(bossGender(duchess, "Bob")).toBeUndefined();
    expect(bossGender(null)).toBeUndefined();
  });
});
