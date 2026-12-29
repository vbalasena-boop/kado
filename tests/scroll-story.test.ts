import { describe, expect, it } from "vitest";
import { STEP_STARTS, activeStep, printedLength, wheelAngle } from "@/lib/scroll-story";

const ENDS = [260, 480, 680, 890];

describe("ticket de l'accueil", () => {
  it("passe par les quatre étapes dans l'ordre", () => {
    expect([0, 0.21, 0.22, 0.5, 0.74, 1].map(activeStep)).toEqual([0, 0, 1, 2, 3, 3]);
  });

  it("imprime sans jamais reculer, du QR au ticket entier", () => {
    expect(printedLength(0, 0, ENDS)).toBe(0);
    expect(printedLength(0, 1, ENDS)).toBe(260);
    let previous = 0;
    for (let p = 0; p <= 1.0001; p += 0.01) {
      const length = printedLength(p, 1, ENDS);
      expect(length).toBeGreaterThanOrEqual(previous);
      previous = length;
    }
    expect(printedLength(1, 1, ENDS)).toBeCloseTo(890);
  });

  it("arrête la roue sur le secteur gagnant avant l'annonce du cadeau", () => {
    expect(wheelAngle(0)).not.toBe(0);
    expect(wheelAngle(STEP_STARTS[2]) % 360).toBe(0);
    expect(wheelAngle(1) % 360).toBe(0);
  });
});
