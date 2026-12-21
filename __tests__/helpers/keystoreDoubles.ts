/**
 * Doubles for `expo-secure-store` and `@/db/preferences`, over Maps the suite owns.
 *
 * Pure factories, no state: a suite that calls `jest.resetModules()` re-runs its `jest.mock`
 * factories, and Maps held here would be new and empty. Every argument is an accessor, because the
 * factory can run (through a static import of the code under test) before the suite's `const` is
 * initialised. The `jest.mock(...)` calls stay in the suite: hoisting is per file.
 */
type GuardOptions = { requireAuthentication?: boolean };

export function preferencesOver(prefs: () => Map<string, string>) {
  return {
    getPreference: (key: string) => Promise.resolve(prefs().get(key) ?? null),
    setPreference: (key: string, value: string) =>
      Promise.resolve().then(() => {
        prefs().set(key, value);
      }),
    deletePreference: (key: string) =>
      Promise.resolve().then(() => {
        prefs().delete(key);
      }),
  };
}

/** The knobs are optional: without them it is a plain Map keystore with no biometrics. */
export function secureStoreOver(
  secure: () => Map<string, string>,
  knobs: {
    /** The options each item was written with: a guarded item reads back only when asked for as guarded. */
    options?: () => Map<string, GuardOptions>;
    rejectSet?: () => string | null;
    biometrics?: () => boolean;
  } = {},
) {
  return {
    getItemAsync: (key: string, options?: GuardOptions) =>
      Promise.resolve(
        knobs.options?.().get(key)?.requireAuthentication && !options?.requireAuthentication
          ? null
          : (secure().get(key) ?? null),
      ),
    setItemAsync: (key: string, value: string, options?: GuardOptions) =>
      Promise.resolve().then(() => {
        if (key === knobs.rejectSet?.()) throw new Error("prompt cancelled");
        secure().set(key, value);
        if (options) knobs.options?.().set(key, options);
        else knobs.options?.().delete(key);
      }),
    deleteItemAsync: (key: string) =>
      Promise.resolve().then(() => {
        secure().delete(key);
        knobs.options?.().delete(key);
      }),
    canUseBiometricAuthentication: () => knobs.biometrics?.() ?? false,
  };
}
