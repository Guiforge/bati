/** What `encodePhoto` hands to the database, when Android re-encodes an Ultra HDR photo. */
const mockSave = jest.fn();
jest.mock("@/db/client", () => ({ db: {}, schema: {}, transactionOrFallback: jest.fn() }));
jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: () => ({
      resize: () => ({
        renderAsync: () => Promise.resolve({ saveAsync: () => Promise.resolve(mockSave()) }),
      }),
    }),
  },
}));

import { hasExif } from "@/db/sessionPhotos";
import { fromBase64 } from "@/src/base64";
import { encodePhoto } from "@/src/exercisePhoto";

const text = (value: string) => Array.from(value, (c) => c.charCodeAt(0));
const segment = (marker: number, body: number[]) => [
  0xff,
  marker,
  (body.length + 2) >> 8,
  (body.length + 2) & 0xff,
  ...body,
];

const EXIF = segment(0xe1, text("Exif\0\0stub"));
const XMP = segment(0xe1, text("http://ns.adobe.com/xap/1.0/\0hdrgm"));
const MPF = segment(0xe2, text("MPF\0index"));
const PROFILE = segment(0xe2, text("ICC_PROFILE\0\x01\x01p3"));
const JFIF = segment(0xe0, text("JFIF\0"));
const TABLES = segment(0xdb, [1, 2, 3]);
// An escaped 0xff (ff 00) in the scan: it must not read as a marker.
const SCAN = [...segment(0xda, [1]), 9, 0xff, 0x00, 8, 0xff, 0xd9];

async function encoded(jpeg: number[]): Promise<number[]> {
  mockSave.mockReturnValue({ base64: Buffer.from(jpeg).toString("base64") });
  const uri = await encodePhoto("file:///photo.jpg");
  expect(uri.startsWith("data:image/jpeg;base64,")).toBe(true);
  return Array.from(fromBase64(uri.slice("data:image/jpeg;base64,".length)));
}

test("an Ultra HDR photo comes out as one plain JPEG that keeps its colour profile", async () => {
  const hdrLayer = [0xff, 0xd8, ...EXIF, ...SCAN];
  const out = await encoded([
    ...[0xff, 0xd8, ...EXIF, ...JFIF, ...XMP, ...MPF, ...PROFILE, ...TABLES, ...SCAN],
    ...hdrLayer,
  ]);

  expect(hasExif(Uint8Array.from(out))).toBe(false);
  expect(out).toEqual([0xff, 0xd8, ...JFIF, ...PROFILE, ...TABLES, ...SCAN]);
});

test("an ordinary photo comes out byte for byte", async () => {
  const plain = [0xff, 0xd8, ...JFIF, ...PROFILE, ...TABLES, ...SCAN];
  expect(await encoded(plain)).toEqual(plain);
});

test("a file cut short is left as it is, for the EXIF check to judge", async () => {
  const cut = [0xff, 0xd8, ...EXIF, 0xff, 0xdb, 0x40];
  expect(await encoded(cut)).toEqual(cut);
});
