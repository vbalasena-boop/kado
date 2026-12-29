type PageResult = { data: unknown; error: unknown };

const PAGE = 1000;

/**
 * Lit TOUTES les lignes d'un SELECT, page par page.
 *
 * L'API Supabase plafonne chaque réponse à 1 000 lignes sans le signaler : une
 * liste lue d'un seul appel serait tronquée en silence. `build` doit poser un
 * tri stable (ex. `.order("id")`) puis `.range(from, to)`.
 *
 * Une erreur de lecture est levée : mieux vaut ne rien envoyer que d'agir sur
 * une liste vide ou incomplète.
 */
export async function fetchAllRows<T>(
  build: (from: number, to: number) => PromiseLike<PageResult>
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw error;
    const page = (data as T[] | null) ?? [];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}
