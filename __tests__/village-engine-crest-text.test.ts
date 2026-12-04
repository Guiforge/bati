// The crest's words (src/village/crestText.ts). PRACTICE_KEY and CREST_ICON are typed complete.
import { sentence } from "@/src/village/crestText";

test("sentence capitalises the first letter only", () => {
  expect(sentence("ours brun")).toBe("Ours brun");
  expect(sentence("")).toBe("");
});
