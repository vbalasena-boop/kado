import { cache } from "react";
import { cookies } from "next/headers";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { createSSRClient } from "@/lib/supabase/ssr";
import { getAdminClient } from "@/lib/supabase/admin";

// Mémoïsation par requête. `cache` n'existe que dans le runtime React/Next ;
// hors de ce contexte (tests unitaires en environnement node), on retombe sur
// l'identité — même comportement, simplement sans déduplication.
const perRequest: <T extends (...args: never[]) => unknown>(fn: T) => T =
  typeof cache === "function" ? (cache as never) : (fn) => fn;

// Cookie mémorisant l'établissement actif (multi-établissements).
export const ACTIVE_BIZ_COOKIE = "kado-biz";

export type Business = {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  status: string;
  subscription_status: string;
  subscription_ends_at: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  owner_user_id: string | null;
  plan: string;
};

export type Plan = "essentiel" | "roue" | "fidelite" | "complet" | "comptoir";

export function hasModule(
  b: { plan: string; subscription_status: string },
  module: "roue" | "fidelite"
): boolean {
  // Le plan « comptoir » (bipeur digital seul) ne donne accès à aucun jeu.
  if (b.plan === "comptoir") return false;
  if (b.subscription_status === "trial") return true;
  if (b.plan === "complet" || b.plan === "essentiel") return true;
  return b.plan === module;
}

/**
 * Le commerce a-t-il l'option « Suivi au comptoir » (bipeur digital) ?
 * Incluse dans le plan « comptoir », ouverte pendant l'essai. Pour les autres
 * plans, elle s'active en option (drapeau businesses.order_tracking).
 */
export function hasComptoir(b: {
  plan: string;
  subscription_status: string;
  order_tracking?: boolean | null;
}): boolean {
  // Inclus dans les formules « Comptoir » et « Complet » (tout Kado), et
  // pendant l'essai. Sinon, activable en option (drapeau order_tracking).
  if (b.plan === "comptoir" || b.plan === "complet") return true;
  if (b.subscription_status === "trial") return true;
  return !!b.order_tracking;
}

/**
 * Le commerce a-t-il le Click & Collect (menu + commandes) ?
 * Miroir EXACT de la règle d'affichage du menu « Commandes » (dashboard/layout) :
 * inclus pendant l'essai et dans les formules « Comptoir »/« Complet », sinon
 * activable en option (drapeau businesses.click_collect) — SAUF « Essentiel »,
 * qui ne le comprend jamais hors essai (CGV), même si le drapeau est resté à
 * `true`. `click_collect` peut être absent (colonne récente) : traité comme `false`.
 */
export function hasClickCollect(b: {
  plan: string;
  subscription_status: string;
  click_collect?: boolean | null;
}): boolean {
  if (b.subscription_status === "trial") return true;
  if (b.plan === "comptoir" || b.plan === "complet") return true;
  if (b.plan === "essentiel") return false;
  return !!b.click_collect;
}

/**
 * L'établissement a-t-il accès (page de jeu + espace) ?
 * Refusé si suspendu manuellement, ou si l'abonnement est expiré.
 */
export function hasAccess(b: {
  status: string;
  subscription_ends_at: string | null;
}): boolean {
  if (b.status === "suspended") return false;
  if (b.subscription_ends_at && new Date(b.subscription_ends_at).getTime() < Date.now())
    return false;
  return true;
}

/**
 * La base ou l'authentification ne répond pas. À distinguer ABSOLUMENT de
 * « aucun établissement » : confondre les deux montrait l'écran de création de
 * commerce à un client existant pendant une panne.
 */
export class ServiceUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("service_unavailable", { cause });
    this.name = "ServiceUnavailableError";
  }
}

const readSession = perRequest(async () => {
  const supa = await createSSRClient();
  const {
    data: { user },
    error,
  } = await supa.auth.getUser();
  // Seules les pannes réseau / 5xx comptent : une session absente ou expirée
  // reste un simple « non connecté ».
  return { user, outage: isAuthRetryableFetchError(error) ? error : null };
});

/**
 * Utilisateur connecté (ou null).
 * Mémoïsé par requête (`cache`) : layout + page + routes appellent tous la
 * résolution d'auth ; sans cela, `auth.getUser()` partait plusieurs fois par
 * rendu. Le cache est vidé entre chaque requête (pas de fuite inter-requêtes).
 */
export const getSessionUser = perRequest(async () => (await readSession()).user);

/**
 * L'établissement rattaché au commerçant connecté.
 * Renvoie { user, business } ; business est null si aucun n'est lié au compte.
 */
const BIZ_COLUMNS =
  "id, slug, name, logo_url, status, subscription_status, subscription_ends_at, stripe_customer_id, stripe_subscription_id, owner_user_id, plan";

/**
 * Tous les établissements rattachés au commerçant connecté (multi-établissements).
 * Triés par date de création (le plus ancien d'abord).
 * Lève `ServiceUnavailableError` si l'auth ou la base ne répond pas.
 */
export const getMyBusinesses = perRequest(async (): Promise<{
  user: Awaited<ReturnType<typeof getSessionUser>>;
  businesses: Business[];
}> => {
  const { user, outage } = await readSession();
  if (outage) throw new ServiceUnavailableError(outage);
  if (!user) return { user: null, businesses: [] };
  const admin = getAdminClient();
  const { data, error } = await admin
    .from("businesses")
    .select(BIZ_COLUMNS)
    .eq("owner_user_id", user.id)
    .order("created_at", { ascending: true });
  if (error) throw new ServiceUnavailableError(error);
  return { user, businesses: (data as Business[]) ?? [] };
});

/**
 * L'établissement ACTIF du commerçant connecté.
 * S'il en a plusieurs, celui mémorisé dans le cookie ; sinon le premier.
 * Rétro-compatible : avec un seul établissement, renvoie toujours celui-ci.
 */
export const getMyBusiness = perRequest(async (): Promise<{
  user: Awaited<ReturnType<typeof getSessionUser>>;
  business: Business | null;
}> => {
  const { user, businesses } = await getMyBusinesses();
  if (!user || businesses.length === 0) return { user, business: null };
  let active: Business | undefined;
  try {
    const activeId = (await cookies()).get(ACTIVE_BIZ_COOKIE)?.value;
    if (activeId) active = businesses.find((b) => b.id === activeId);
  } catch {
    /* hors contexte requête : on prend le premier */
  }
  return { user, business: active ?? businesses[0] };
});
