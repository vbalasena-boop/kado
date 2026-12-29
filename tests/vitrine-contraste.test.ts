import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

/** Dernière valeur déclarée d'un jeton dans une règle `.vitrine { … }`. */
function token(name: string) {
  const blocks = [...css.matchAll(/^\.vitrine \{([^}]*)\}/gm)].map((m) => m[1]).join("\n");
  const values = [...blocks.matchAll(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, "g"))];
  return values[values.length - 1][1];
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("contraste de la vitrine (WCAG AA)", () => {
  it.each([
    ["--ink", "--paper"],
    ["--ink-soft", "--paper"],
    ["--ink-soft", "--paper-light"],
    ["--pepper-text", "--paper"],
    ["--pepper-text", "--paper-light"],
    ["--plum", "--sun"],
  ])("%s sur %s ≥ 4,5:1", (text, ground) => {
    expect(contrast(token(text), token(ground))).toBeGreaterThanOrEqual(4.5);
  });
});
