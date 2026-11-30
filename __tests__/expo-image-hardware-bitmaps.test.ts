import * as fs from "node:fs";
import * as path from "node:path";

// scripts/expo-image-hardware-bitmaps.mjs runs at postinstall and adds a `hardwareBitmaps` prop
// to expo-image's Android view. If it stops applying, the map goes back to software bitmaps and
// 400 ms frames on the Fairphone (perf/M9-20261129) with every check still green, so the
// installed files are read here.

const DIR = path.resolve(
  __dirname,
  "..",
  "node_modules/expo-image/android/src/main/java/expo/modules/image",
);
const read = (name: string) => fs.readFileSync(path.join(DIR, name), "utf8");

describe("expo-image hardware bitmaps (postinstall)", () => {
  test("the view's Glide options follow the prop", () => {
    const wrapper = read("ExpoImageViewWrapper.kt");
    expect(wrapper).toContain("internal var hardwareBitmaps: Boolean = false");
    const options = wrapper.slice(wrapper.indexOf("private fun createPropOptions"));
    expect(options.slice(0, options.indexOf("\n  }\n"))).toContain(
      ".set(Downsampler.ALLOW_HARDWARE_CONFIG, hardwareBitmaps)",
    );
  });

  test("the module declares the prop, off unless true", () => {
    expect(read("ExpoImageModule.kt")).toContain('Prop("hardwareBitmaps")');
    expect(read("ExpoImageModule.kt")).toContain("view.hardwareBitmaps = on == true");
  });

  test("the view skips a hardware bitmap on a software canvas, before super.draw", () => {
    const view = read("ExpoImageView.kt");
    const guard =
      "if (!canvas.isHardwareAccelerated && (drawable as? BitmapDrawable)?.bitmap?.config == android.graphics.Bitmap.Config.HARDWARE) return";
    expect(view).toContain(guard);
    expect(view.indexOf(guard)).toBeLessThan(view.indexOf("super.draw(canvas)"));
  });

  test("the script runs at postinstall", () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, "..", "package.json"), "utf8"));
    expect(pkg.scripts.postinstall).toContain("scripts/expo-image-hardware-bitmaps.mjs");
  });

  test("only the map sets it: no other file passes hardwareBitmaps", () => {
    const hits = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) return hits(p);
        return /\.tsx?$/.test(e.name) && fs.readFileSync(p, "utf8").includes("hardwareBitmaps")
          ? [path.relative(path.resolve(__dirname, ".."), p)]
          : [];
      });
    expect([
      ...hits(path.resolve(__dirname, "..", "components")),
      ...hits(path.resolve(__dirname, "..", "app")),
    ]).toEqual(["components/village/engine/kinds/MapImage.tsx"]);
  });
});
