import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { toDataUri } from "@/db/sessionPhotos";
import { fromBase64 } from "@/src/base64";

/** Wide enough to read as a session hero, small enough that fifty of them stay a couple of MB. */
export const MAX_PHOTO_WIDTH = 512;

const APP0 = 0xe0;
const APP2 = 0xe2;
const APP15 = 0xef;
const START_OF_SCAN = 0xda;

/** Structure and colour stay; every other APP segment is metadata (Exif, XMP, the HDR index). */
function isKept(jpeg: Uint8Array, at: number, marker: number): boolean {
  if (marker <= APP0 || marker > APP15) return true;
  if (marker !== APP2) return false;
  return String.fromCharCode(...Array.from(jpeg.subarray(at + 4, at + 15))) === "ICC_PROFILE";
}

/** Just past the end of the picture whose scan starts here: inside one, 0xff is always escaped. */
function endOfPicture(jpeg: Uint8Array, scan: number): number {
  for (let at = scan; at + 1 < jpeg.length; at++) {
    if (jpeg[at] === 0xff && jpeg[at + 1] === 0xd9) return at + 2;
  }
  return jpeg.length;
}

/**
 * The JPEG with its picture and colour profile, and nothing else.
 *
 * Android 15 and later re-encode an Ultra HDR photo as two JPEGs in one file, each with an Exif
 * segment: `addSessionPhoto` then refused the photo, and a shared quest dropped the picture. So
 * the metadata goes, and so does everything after the first picture, where the HDR layer sits. A
 * file that does not read as a JPEG comes back as it is, for `hasExif` to judge.
 */
function plainJpeg(jpeg: Uint8Array): Uint8Array {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return jpeg;
  const out = new Uint8Array(jpeg.length);
  let size = 0;
  const keep = (from: number, to: number) => {
    out.set(jpeg.subarray(from, to), size);
    size += to - from;
  };
  keep(0, 2);
  let at = 2;
  while (at + 4 <= jpeg.length && jpeg[at] === 0xff) {
    const marker = jpeg[at + 1] ?? 0;
    if (marker === START_OF_SCAN) {
      keep(at, endOfPicture(jpeg, at));
      return out.slice(0, size);
    }
    const next = at + 2 + (((jpeg[at + 2] ?? 0) << 8) | (jpeg[at + 3] ?? 0));
    if (isKept(jpeg, at, marker)) keep(at, next);
    at = next;
  }
  return jpeg;
}

/**
 * A hero's photo becomes part of the exercise row, not a file beside it.
 *
 * A backup is `VACUUM INTO` of the database alone (`db/backup.ts`), so a `file://` path would
 * survive on this phone and arrive broken on the next one — and `expo-image-picker`'s own URI
 * lives in a cache directory Android may clear underneath it. `getExerciseAsset` renders the
 * resulting data URI like any other source. The custom avatar goes through here too, at a
 * smaller width (`src/customAvatar.ts`), for the same reason.
 *
 * ponytail: the picture lives in the row so the backup carries it. Ceiling: row size — 512 px at
 * compress 0.6 is ~40 KB, so fifty of them is ~2 MB, and every automatic backup pays it. If
 * someone ever fills a catalogue this way, move the blobs to their own table and teach the
 * exporter about a second file.
 */
export async function encodePhoto(uri: string, width = MAX_PHOTO_WIDTH): Promise<string> {
  // Resize first, or a 4000 px photo bloats the database and every backup with it.
  const image = await ImageManipulator.manipulate(uri).resize({ width }).renderAsync();

  const saved = await image.saveAsync({ compress: 0.6, format: SaveFormat.JPEG, base64: true });

  if (!saved.base64) throw new Error("Image encoding returned no data");
  return toDataUri(plainJpeg(fromBase64(saved.base64)));
}
