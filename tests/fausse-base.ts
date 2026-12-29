/** Petite base en mémoire imitant supabase-js : une erreur est RENVOYÉE, jamais levée. */
type Row = Record<string, any>;
type Op = "select" | "insert" | "update" | "delete" | "upsert";

export function fausseBase(tables: Record<string, Row[]>) {
  const pannes = new Set<string>(); // "table:op"
  const ecritures: { table: string; op: Op; valeurs: any }[] = [];
  const from = (table: string) => {
    let op: Op = "select";
    let valeurs: any = null;
    let plage: [number, number] = [0, 999]; // plafond réel de l'API
    const filtres: ((r: Row) => boolean)[] = [];
    const executer = () => {
      if (pannes.has(`${table}:${op}`)) {
        return { data: null, count: null, error: { code: "57014", message: "panne simulée" } };
      }
      const lignes = (tables[table] ??= []);
      if (op !== "select") ecritures.push({ table, op, valeurs });
      if (op === "insert" || op === "upsert") {
        lignes.push(...[valeurs].flat());
        return { data: [valeurs].flat(), count: null, error: null };
      }
      const cibles = lignes.filter((r) => filtres.every((f) => f(r)));
      if (op === "update") cibles.forEach((r) => Object.assign(r, valeurs));
      if (op === "delete") tables[table] = lignes.filter((r) => !cibles.includes(r));
      return { data: cibles.slice(plage[0], plage[1] + 1), count: cibles.length, error: null };
    };
    const filtre = (f: (r: Row) => boolean) => (filtres.push(f), q);
    const ecrire = (o: Op) => (v: any) => ((op = o), (valeurs = v), q);
    const un = async () => {
      const r = executer();
      return { ...r, data: r.data?.[0] ?? null };
    };
    const q: any = {
      select: () => q,
      insert: ecrire("insert"),
      update: ecrire("update"),
      upsert: ecrire("upsert"),
      delete: () => ((op = "delete"), q),
      eq: (c: string, v: any) => filtre((r) => r[c] === v),
      is: (c: string, v: any) => filtre((r) => (r[c] ?? null) === v),
      in: (c: string, v: any[]) => filtre((r) => v.includes(r[c])),
      not: (c: string) => filtre((r) => (r[c] ?? null) !== null),
      gt: (c: string, v: any) => filtre((r) => r[c] > v),
      gte: (c: string, v: any) => filtre((r) => r[c] >= v),
      lt: (c: string, v: any) => filtre((r) => r[c] < v),
      lte: (c: string, v: any) => filtre((r) => r[c] <= v),
      neq: (c: string, v: any) => filtre((r) => r[c] !== v),
      // Conditions simples : « a.is.null,b.neq.valeur »
      or: (expr: string) => {
        const conds = expr.split(",").map((c) => c.split("."));
        return filtre((r) =>
          conds.some(([c, o, v]) => (o === "is" ? (r[c] ?? null) === null : r[c] !== v))
        );
      },
      order: () => q,
      limit: (n: number) => ((plage = [0, n - 1]), q),
      range: (a: number, b: number) => ((plage = [a, Math.min(b, a + 999)]), q),
      maybeSingle: un,
      single: un,
      then: (ok: any, ko: any) => Promise.resolve(executer()).then(ok, ko),
    };
    return q;
  };
  return {
    tables,
    ecritures,
    panne: (table: string, op: Op) => void pannes.add(`${table}:${op}`),
    client: { from, rpc: async () => ({ data: null, error: null }) } as any,
  };
}
