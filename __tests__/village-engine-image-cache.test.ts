import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Image } from "expo-image";
import * as SecureStore from "expo-secure-store";
import { imageFingerprint } from "@/components/village/engine/content";
import { viderCacheSiSpritesChanges } from "@/components/village/engine/runtime/imageCache";
import {
  generateDevIndex,
  imageFingerprint as hashImages,
  legacyImages,
} from "@/tools/engine/generate-app";

jest.mock("expo-secure-store", () => {
  const m = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => m.get(k) ?? null),
    setItemAsync: jest.fn((k: string, v: string) => {
      m.set(k, v);
      return Promise.resolve();
    }),
  };
});
jest.mock("expo-image", () => ({
  Image: { clearMemoryCache: jest.fn(async () => true), clearDiskCache: jest.fn(async () => true) },
}));

describe("village image cache", () => {
  test("the committed fingerprint matches the images on disk", () => {
    const m = /export const imageFingerprint = "([0-9a-f]{16})"/.exec(generateDevIndex());
    expect(imageFingerprint).toBe(m?.[1]);
    expect(legacyImages().length).toBeGreaterThan(0);
  });

  test("two contents give two fingerprints", () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "emp-"));
    const rel = path.relative(process.cwd(), path.join(d, "a.webp"));
    fs.writeFileSync(path.join(d, "a.webp"), "un");
    const avant = hashImages([rel]);
    fs.writeFileSync(path.join(d, "a.webp"), "deux");
    expect(hashImages([rel])).not.toBe(avant);
    fs.rmSync(d, { recursive: true, force: true });
  });

  test("a changed fingerprint empties the caches once, an unchanged one leaves them", async () => {
    expect(await viderCacheSiSpritesChanges("v1")).toBe(true);
    expect(await viderCacheSiSpritesChanges("v1")).toBe(false);
    expect(Image.clearDiskCache).toHaveBeenCalledTimes(1);
    expect(await viderCacheSiSpritesChanges("v2")).toBe(true);
    expect(Image.clearDiskCache).toHaveBeenCalledTimes(2);
    expect(await SecureStore.getItemAsync("village.empreinteSprites")).toBe("v2");
  });

  test("by default it compares against the generated index fingerprint", async () => {
    await viderCacheSiSpritesChanges("stale");
    expect(imageFingerprint).toMatch(/^[0-9a-f]{16}$/);
    expect(await viderCacheSiSpritesChanges()).toBe(true);
    expect(await SecureStore.getItemAsync("village.empreinteSprites")).toBe(imageFingerprint);
    expect(await viderCacheSiSpritesChanges()).toBe(false);
  });
});
