import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// L'API Supabase refuse un DELETE sans WHERE, même dans une fonction SQL.
it("aucune fonction SQL en vigueur ne contient de DELETE sans WHERE", () => {
  const dir = join(process.cwd(), "supabase/migrations");
  const enVigueur = new Map<string, string>();
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    const sql = readFileSync(join(dir, f), "utf8");
    const re = /create or replace function\s+(?:public\.)?(\w+)[\s\S]*?\bas\s+(\$\w*\$)([\s\S]*?)\2/gi;
    for (const m of sql.matchAll(re)) enVigueur.set(m[1], m[3]);
  }
  expect(enVigueur.has("refresh_admin_stats")).toBe(true);
  const fautives = [...enVigueur].filter(([, corps]) => /delete\s+from\s+[\w.]+\s*;/i.test(corps));
  expect(fautives.map(([nom]) => nom)).toEqual([]);
});
