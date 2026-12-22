/**
 * The policy half of automatic backups: when a snapshot is written unattended, and what happens
 * to the remembered folder when it cannot be.
 *
 * Every assertion here is about *state* — the mockStored preference, the tree actually written into —
 * rather than about a function having been called. The failure this guards against is not "the
 * backup did not run"; it is "the backup silently stopped running months ago and the row still
 * said it was on".
 */

jest.mock("expo-file-system", () => {
  class Directory {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    get exists() {
      return !(globalThis as { mockTreeGone?: boolean }).mockTreeGone;
    }
  }
  return { Directory };
});

/** A key/value store standing in for `user_preferences`, reachable from the tests below. */
const mockStored = new Map<string, string>();
const mockControl: { readThrows: Error | null } = { readThrows: null };

jest.mock("@/db/preferences", () => ({
  preferences: {
    getBackupFolderUri: async () => {
      await Promise.resolve();
      if (mockControl.readThrows) throw mockControl.readThrows;
      return mockStored.get("backupFolderUri") ?? null;
    },
    setBackupFolderUri: async (uri: string) => {
      await Promise.resolve();
      mockStored.set("backupFolderUri", uri);
    },
    clearBackupFolderUri: async () => {
      await Promise.resolve();
      mockStored.delete("backupFolderUri");
    },
    getLastAutoBackupDay: async () => {
      await Promise.resolve();
      return mockStored.get("lastAutoBackupDay") ?? null;
    },
    setLastAutoBackupDay: async (day: string) => {
      await Promise.resolve();
      mockStored.set("lastAutoBackupDay", day);
    },
    clearLastAutoBackupDay: async () => {
      await Promise.resolve();
      mockStored.delete("lastAutoBackupDay");
    },
  },
}));

const mockSavedInto: (string | undefined)[] = [];
const mockSavedNames: (string | undefined)[] = [];
const mockPicked: { next: string | null; saveThrows: Error | null } = {
  next: null,
  saveThrows: null,
};

jest.mock("@/src/backupFiles", () => ({
  pickBackupFolder: async () => {
    await Promise.resolve();
    // A bare `{ uri }` rather than the mocked `Directory`: the only thing `autoBackup` does with
    // a picked folder is read `.uri` and hand the object on, and a test that needed the class
    // back would be testing expo-file-system.
    return mockPicked.next === null ? null : { uri: mockPicked.next };
  },
  saveBackupToFolder: async (folder?: { uri: string }, name?: string) => {
    await Promise.resolve();
    if (mockPicked.saveThrows) throw mockPicked.saveThrows;
    mockSavedInto.push(folder?.uri);
    mockSavedNames.push(name);
    return true;
  },
  preRestoreFileStem: () => "bati-export-before-restore-v3-2026-09-19-091502",
}));

const mockReported: string[] = [];
jest.mock("@/src/reportError", () => ({
  reportError: (context: string) => mockReported.push(context),
}));

import { dayKey } from "@/db/dates";
import {
  backupBeforeMigrations,
  backupBeforeRestore,
  backupFolderLabel,
  backupIfStaleToday,
  disableAutoBackup,
  enableAutoBackup,
} from "@/src/autoBackup";

/** What a real Android folder picker hands back for `Documents/Bati` on internal storage. */
const TREE = "content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FBati";

beforeEach(() => {
  mockStored.clear();
  mockSavedInto.length = 0;
  mockSavedNames.length = 0;
  mockReported.length = 0;
  mockControl.readThrows = null;
  mockPicked.next = null;
  mockPicked.saveThrows = null;
  (globalThis as { mockTreeGone?: boolean }).mockTreeGone = false;
});

describe("backupBeforeMigrations", () => {
  test("writes nothing when the hero never chose a folder", async () => {
    await backupBeforeMigrations();

    // `toEqual` reads [undefined] as [], so the count is asserted on its own.
    expect(mockSavedInto).toHaveLength(0);
    expect(mockReported).toEqual([]);
  });

  test("writes into the remembered tree, not a freshly picked one", async () => {
    mockStored.set("backupFolderUri", TREE);
    // The picker would hand back somewhere else entirely. Unattended means it is never opened.
    mockPicked.next = "content://elsewhere";

    await backupBeforeMigrations();

    expect(mockSavedInto).toEqual([TREE]);
  });

  test("a failed write keeps a folder that is still there, and the daily run retries it", async () => {
    mockStored.set("backupFolderUri", TREE);
    mockPicked.saveThrows = new Error("Failed to create file");

    await backupBeforeMigrations();

    expect(mockStored.get("backupFolderUri")).toBe(TREE);
    expect(mockReported).toContain("backup.auto");

    mockPicked.saveThrows = null;
    await backupIfStaleToday();
    expect(mockSavedInto).toEqual([TREE]);
  });

  test("a folder that cannot be reached any more is forgotten, so Settings stops claiming it is on", async () => {
    mockStored.set("backupFolderUri", TREE);
    mockPicked.saveThrows = new Error("permission denied");
    (globalThis as { mockTreeGone?: boolean }).mockTreeGone = true;

    await backupBeforeMigrations();

    expect(mockStored.has("backupFolderUri")).toBe(false);
    expect(mockReported).toContain("backup.auto");
  });

  test("a failed write is never the reason the app does not start", async () => {
    mockStored.set("backupFolderUri", TREE);
    mockPicked.saveThrows = new Error("no space left on device");

    await expect(backupBeforeMigrations()).resolves.toBeUndefined();
  });

  test("recognises the missing table through Drizzle's wrapper, not just the top-level message", async () => {
    // Drizzle wraps the driver error: the outer message repeats the SQL and "no such table" sits
    // on `cause`. Reading only the top level would report a fresh install's first launch as a
    // failure, every time — the same bug `db/backup.ts` already fixed once for validation.
    mockControl.readThrows = Object.assign(
      new Error('Failed query: select "value" from "user_preferences" where "key" = ?'),
      { cause: new Error("no such table: user_preferences") },
    );

    await backupBeforeMigrations();

    expect(mockReported).toEqual([]);
  });

  test("a database too old to have a preferences table is not a failure to report", async () => {
    // This runs *before* the migration that creates the table. On a fresh install the read
    // throws, and there is no folder to write to either — reporting it would be noise on every
    // first launch, which is how a real failure gets ignored later.
    mockControl.readThrows = new Error("no such table: user_preferences");

    await backupBeforeMigrations();

    expect(mockSavedInto).toEqual([]);
    expect(mockReported).toEqual([]);
  });

  test("a read that fails for any other reason is reported, and still starts the app", async () => {
    mockControl.readThrows = new Error("database disk image is malformed");

    await expect(backupBeforeMigrations()).resolves.toBeUndefined();
    expect(mockReported).toContain("backup.auto.read");
  });
});

describe("backupBeforeRestore", () => {
  test("writes nothing when the hero never chose a folder, and lets the restore go ahead", async () => {
    await backupBeforeRestore();

    expect(mockSavedInto).toEqual([]);
  });

  test("copies the database about to be replaced into the remembered tree, under its own name", async () => {
    mockStored.set("backupFolderUri", TREE);

    await backupBeforeRestore();

    expect(mockSavedInto).toEqual([TREE]);
    // Not the daily name: a second restore the same day would overwrite the first one's copy of
    // the hero's own data with the backup the first one installed.
    expect(mockSavedNames).toEqual(["bati-export-before-restore-v3-2026-09-19-091502"]);
  });

  test("a failed copy throws, so the caller can refuse the restore, and keeps the folder", async () => {
    mockStored.set("backupFolderUri", TREE);
    mockPicked.saveThrows = new Error("no space left on device");

    await expect(backupBeforeRestore()).rejects.toThrow("no space left on device");
    // The hero is watching and gets told; the folder is still there, so it is kept.
    expect(mockStored.get("backupFolderUri")).toBe(TREE);
  });

  test("a folder that cannot be reached any more (its permission did not travel to a new phone) is forgotten and the restore goes ahead", async () => {
    mockStored.set("backupFolderUri", TREE);
    mockPicked.saveThrows = new Error("permission denied");
    (globalThis as { mockTreeGone?: boolean }).mockTreeGone = true;

    await expect(backupBeforeRestore()).resolves.toBeUndefined();

    expect(mockStored.has("backupFolderUri")).toBe(false);
    expect(mockReported).toEqual(["backup.beforeRestore.staleFolder"]);
  });
});

describe("backupIfStaleToday", () => {
  test("writes nothing when the hero never chose a folder", async () => {
    await backupIfStaleToday();

    expect(mockSavedInto).toEqual([]);
    expect(mockReported).toEqual([]);
  });

  test("writes once, then not again the same day", async () => {
    mockStored.set("backupFolderUri", TREE);

    await backupIfStaleToday();
    await backupIfStaleToday();
    await backupIfStaleToday();

    // Several launches in a day are one snapshot, not several: the file is named by the day and
    // would only overwrite itself, at a whole database's worth of I/O each time.
    expect(mockSavedInto).toEqual([TREE]);
  });

  test("writes again once the day has turned over", async () => {
    mockStored.set("backupFolderUri", TREE);
    mockStored.set("lastAutoBackupDay", "1999-12-31");

    await backupIfStaleToday();

    expect(mockSavedInto).toEqual([TREE]);
  });

  test("a failed write keeps the folder, and is retried by the next launch", async () => {
    // Unlike the pre-migration write, this one is a spare copy of history the device still
    // holds. A card pulled out for the evening must not cost the hero their folder — and the day
    // must not be stamped, or the retry would wait until tomorrow.
    mockStored.set("backupFolderUri", TREE);
    mockPicked.saveThrows = new Error("card removed");

    await expect(backupIfStaleToday()).resolves.toBeUndefined();

    expect(mockStored.get("backupFolderUri")).toBe(TREE);
    expect(mockStored.has("lastAutoBackupDay")).toBe(false);
    expect(mockReported).toContain("backup.auto.daily");

    mockPicked.saveThrows = null;
    await backupIfStaleToday();
    expect(mockSavedInto).toEqual([TREE]);
  });
});

describe("enableAutoBackup", () => {
  test("writes a first snapshot before it remembers anything", async () => {
    mockPicked.next = TREE;

    await expect(enableAutoBackup()).resolves.toBe("Documents/Bati");

    expect(mockSavedInto).toEqual([TREE]);
    expect(mockStored.get("backupFolderUri")).toBe(TREE);
  });

  test("stamps today, because the snapshot it just wrote is a backup", async () => {
    // Settings reads "last backup" and the protect card reads whether one exists: until the next
    // launch's daily run, a folder holding a fresh copy must not read as never backed up.
    mockPicked.next = TREE;

    await enableAutoBackup();

    expect(mockStored.get("lastAutoBackupDay")).toBe(dayKey(new Date()));
  });

  test("a folder whose first write fails is never remembered", async () => {
    // The whole point of writing immediately: "on" must not mean "on, probably, you will find
    // out at the next update" — and the next update is when finding out is too late.
    mockPicked.next = TREE;
    mockPicked.saveThrows = new Error("permission denied");

    await expect(enableAutoBackup()).rejects.toThrow("permission denied");

    expect(mockStored.has("backupFolderUri")).toBe(false);
  });

  test("backing out of the picker leaves the feature exactly as it was", async () => {
    mockPicked.next = null;

    await expect(enableAutoBackup()).resolves.toBeNull();

    expect(mockSavedInto).toEqual([]);
    expect(mockStored.has("backupFolderUri")).toBe(false);
  });
});

describe("disableAutoBackup", () => {
  test("forgets the folder", async () => {
    mockStored.set("backupFolderUri", TREE);

    await disableAutoBackup();

    expect(mockStored.has("backupFolderUri")).toBe(false);
  });

  test("forgets the last backup day too, so Settings never says 3 days ago beside Off", async () => {
    mockStored.set("backupFolderUri", TREE);
    mockStored.set("lastAutoBackupDay", "2026-01-01");

    await disableAutoBackup();

    expect(mockStored.has("lastAutoBackupDay")).toBe(false);
  });
});

describe("backupFolderLabel", () => {
  test("names the folder the way the hero's file manager does", () => {
    expect(backupFolderLabel(TREE)).toBe("Documents/Bati");
  });

  /** The shape the device actually returns: expo-file-system normalises a directory URI to end
   * in a slash, so the raw label read "Download/Test/" in Settings. */
  test("drops the trailing slash expo-file-system puts on a directory URI", () => {
    expect(
      backupFolderLabel(
        "content://com.android.externalstorage.documents/tree/primary%3ADownload%2FTest/",
      ),
    ).toBe("Download/Test");
  });

  test("falls back to the volume when the whole storage root was picked", () => {
    expect(
      backupFolderLabel("content://com.android.externalstorage.documents/tree/primary%3A"),
    ).toBe("primary");
  });

  test("names an SD card by its volume id rather than showing a provider authority", () => {
    expect(
      backupFolderLabel("content://com.android.externalstorage.documents/tree/1A2B-3C4D%3ABati"),
    ).toBe("Bati");
  });

  test("a URI it cannot decode is reported, not thrown", () => {
    expect(backupFolderLabel("content://x/tree/%E0%A4%A")).toBe("//x/tree/%E0%A4%A");
    expect(mockReported).toContain("backup.folderLabel");
  });
});
