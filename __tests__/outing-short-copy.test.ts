jest.mock("../db/client", () => ({ db: {}, schema: {}, transactionOrFallback: jest.fn() }));

import { OUTING_COUNTS_AFTER_SECONDS } from "../db/completed";
import de from "../locales/de.json";
import en from "../locales/en.json";
import es from "../locales/es.json";
import fr from "../locales/fr.json";
import ru from "../locales/ru.json";
import zh from "../locales/zh.json";

// An outing under two minutes is kept on the hero's word, but it only counts as a session for the
// flame and the oath from ten credited minutes (`countsAsSession`). The question must say so.
describe("the question about a very short outing", () => {
  const minutes = String(OUTING_COUNTS_AFTER_SECONDS / 60);

  test.each([
    ["de", de],
    ["en", en],
    ["es", es],
    ["fr", fr],
    ["ru", ru],
    ["zh", zh],
  ])("%s names the ten minutes a session takes", (_lang, locale) => {
    expect(locale.session.summary_too_short_body_outing).toContain(minutes);
  });
});
