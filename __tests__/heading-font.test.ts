import * as fs from "node:fs";
import * as path from "node:path";
import config from "@/tamagui.config";

describe("the title font", () => {
  const heading = config.fonts.heading;

  it("is Alegreya, untracked", () => {
    expect(heading.family).toBe("Alegreya");
    for (const v of Object.values(heading.letterSpacing ?? {})) expect(v).toBe(0);
  });

  it("maps every weight it declares to a face the root layout loads", () => {
    const layout = fs.readFileSync(path.resolve(__dirname, "../app/_layout.tsx"), "utf8");
    for (const face of Object.values(heading.face ?? {})) {
      expect(layout).toContain((face as { normal: string }).normal);
    }
  });
});
