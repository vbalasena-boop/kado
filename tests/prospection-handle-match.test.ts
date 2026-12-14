import { describe, expect, it } from "vitest";
import { handleMatchesBusiness } from "@/lib/prospection/handle-match";
import { isJunkHandle } from "@/lib/prospection/enrich";
import { instagramHandleFromResults } from "@/lib/prospection/enrich-serper";

describe("handleMatchesBusiness", () => {
  it.each([
    ["Bonnie", "bonnieversailles", true],
    ["La Flottille", "laflottilleversailles", true],
    ["Boisvers", "vous.restaurant", false],
    ["Marché d'à Côté", "villeduchesnayrocquencourt", false],
    ["La Veranda", "trianonpalaceversailles", false],
    ["La Guinguette de Versailles", "rsrc.php", false],
    ["Le Café Bonnie", "mairie_bonnie", true],
    ["Le Café Bonnie", "mairie_officiel", false],
  ])("%s / %s -> %s", (name, handle, expected) => {
    expect(handleMatchesBusiness(name, handle)).toBe(expected);
  });

  it("rejette les chemins et fichiers Instagram", () => {
    expect(isJunkHandle("rsrc.php")).toBe(true);
    expect(isJunkHandle("popular")).toBe(true);
    expect(isJunkHandle("image.jpg")).toBe(true);
  });
});

describe("instagramHandleFromResults avec nom", () => {
  it("saute un compte sans rapport et prend le premier correspondant", () => {
    const results = [
      { link: "https://instagram.com/trianonpalaceversailles" },
      { link: "https://instagram.com/laveranda" },
    ];
    expect(instagramHandleFromResults(results, "La Veranda")).toBe("laveranda");
    expect(instagramHandleFromResults(results)).toBe("trianonpalaceversailles");
  });

  it("renvoie null sans correspondance", () => {
    expect(instagramHandleFromResults([{ link: "https://instagram.com/popular" },
      { link: "https://instagram.com/trianonpalaceversailles" }], "La Veranda")).toBeNull();
  });
});

import { handleMatchesBusiness as _m } from "@/lib/prospection/handle-match";
import { it as _it, expect as _expect } from "vitest";
_it("un nom de ville commun ne suffit pas", () => {
  _expect(_m("Versailles - Karaoké Au Duc de Bretagne", "bar_alto_versailles")).toBe(false);
});
