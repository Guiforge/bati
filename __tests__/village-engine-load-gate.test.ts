import { loadGate } from "@/components/village/engine/dev/loads";

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("loadGate seal(skip)", () => {
  test("a skipped (off-view) host no longer blocks settled; the others still do", async () => {
    const gate = loadGate();
    let done = false;
    gate.settled
      .then(() => {
        done = true;
      })
      .catch(() => undefined);
    gate.report.register("near/body");
    gate.report.register("far/body");
    gate.seal((key) => key.startsWith("far/"));
    await flush();
    expect(done).toBe(false);
    gate.report.settle("far/body");
    await flush();
    expect(done).toBe(false);
    gate.report.settle("near/body");
    await flush();
    expect(done).toBe(true);
  });

  test("without skip every host gates, as the atelier bridge needs", async () => {
    const gate = loadGate();
    let done = false;
    gate.settled
      .then(() => {
        done = true;
      })
      .catch(() => undefined);
    gate.report.register("far/body");
    gate.seal();
    await flush();
    expect(done).toBe(false);
  });
});
