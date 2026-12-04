// A CI runner is about 2 to 4 times slower than the workstation these timeouts were set on. Tests
// with an explicit timeout above the engine default multiply it by this; local runs keep the literal.
export const CI_TIMEOUT_FACTOR = process.env.CI ? 4 : 1;
