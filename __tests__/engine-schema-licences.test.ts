/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateContent } from "@/tools/engine/validate";

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content", name), "utf8"));
const errorsOf = (name: string) => validateContent("licences", fixture(name));

describe("licences.json schema", () => {
  test("a well-formed licences file has no error", () => {
    const valid = fixture("licences.json") as { providers: Record<string, unknown> };
    expect(Object.keys(valid.providers).sort()).toEqual(["bfl", "openai"]);
    expect(errorsOf("licences.json")).toEqual([]);
  });

  test("no provider is reported at providers", () => {
    expect(errorsOf("licences.empty-providers.json")).toEqual([
      expect.objectContaining({ path: "licences.providers" }),
    ]);
  });

  test("an empty match is reported at its key", () => {
    expect(errorsOf("licences.empty-match.json")).toEqual([
      expect.objectContaining({ path: "licences.providers.bfl.match", found: '""' }),
    ]);
  });

  test("a licence other than CC BY-SA 4.0 is reported at its key", () => {
    expect(errorsOf("licences.wrong-licence.json")).toEqual([
      expect.objectContaining({ path: "licences.providers.bfl.licence", found: '"MIT"' }),
    ]);
  });

  test("a provider id that is not lower-case is reported at providers", () => {
    expect(errorsOf("licences.bad-id.json")).toEqual([
      expect.objectContaining({ path: expect.stringContaining("licences.providers") }),
    ]);
  });

  test("an unknown top-level key is reported at the file", () => {
    expect(errorsOf("licences.unknown-key.json")).toEqual([
      expect.objectContaining({
        path: "licences",
        found: JSON.stringify(fixture("licences.unknown-key.json")),
      }),
    ]);
  });
});
