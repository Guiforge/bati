import { at0 } from "../tools/engine/at0";

describe("at0", () => {
  it("reads a typed array or a list in range", () => {
    expect(at0(Uint8Array.of(7, 9), 1)).toBe(9);
    expect(at0([3, 4], 0)).toBe(3);
  });

  it("reads a table by number or by name", () => {
    expect(at0({ 2: 5 }, 2)).toBe(5);
    expect(at0({ stone: 8 }, "stone")).toBe(8);
  });

  it("reads 0 past the end and for a missing key", () => {
    expect(at0(Uint8Array.of(7), 4)).toBe(0);
    expect(at0({ stone: 8 }, "wood")).toBe(0);
  });
});
