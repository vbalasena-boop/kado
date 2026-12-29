import { z } from "zod";
import { merchantRoute } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const Body = z.object({
  action: z.unknown().optional(),
  id: z.unknown().optional(),
  name: z.unknown().optional(),
  price: z.unknown().optional(),
  description: z.unknown().optional(),
});

/**
 * Catalogue Click & collect du commerçant connecté.
 * action = 'create' { name, price, description? } (prix en euros, ex. "4,50")
 *        | 'toggle' { id }  (masque/affiche le produit)
 *        | 'remove_image' { id }
 *        | 'delete' { id }
 */
export const POST = merchantRoute({
  // Configuration catalogue C&C : réservée à un commerce actif AVEC le Click & Collect.
  requireActive: true,
  requireClickCollect: true,
  schema: Body,
  handler: async ({ body: rawBody, business }) => {
    const body = rawBody as {
      action?: string;
      id?: string;
      name?: string;
      price?: string | number;
      description?: string;
    };

    const db = getAdminClient();

    if (body.action === "create") {
      const name = String(body.name ?? "").trim().slice(0, 120);
      const price = Number(String(body.price ?? "").replace(",", "."));
      if (!name || !Number.isFinite(price) || price < 0 || price > 10000) {
        return Response.json({ error: "invalid_product" }, { status: 400 });
      }
      // limite raisonnable de taille de catalogue
      const { count } = await db
        .from("products")
        .select("*", { count: "exact", head: true })
        .eq("business_id", business.id);
      if ((count ?? 0) >= 100) {
        return Response.json({ error: "too_many_products" }, { status: 400 });
      }
      const description =
        String(body.description ?? "").trim().slice(0, 200) || null;
      const insert: Record<string, unknown> = {
        business_id: business.id,
        name,
        price_cents: Math.round(price * 100),
      };
      if (description) insert.description = description;
      const { error } = await db.from("products").insert(insert);
      if (error) {
        return Response.json(
          { error: "save_failed", detail: error.message },
          { status: 500 }
        );
      }
      return Response.json({ ok: true });
    }

    if (body.action === "toggle" && body.id) {
      const { data: p } = await db
        .from("products")
        .select("id, active")
        .eq("id", body.id)
        .eq("business_id", business.id)
        .maybeSingle();
      if (!p) return Response.json({ error: "not_found" }, { status: 404 });
      const { error } = await db
        .from("products")
        .update({ active: !p.active })
        .eq("id", p.id)
        .eq("business_id", business.id);
      if (error) throw error;
      return Response.json({ ok: true });
    }

    if (body.action === "soldout" && body.id) {
      // Rupture temporaire (0081). Tolérant : si la colonne n'existe pas encore,
      // on renvoie une erreur douce plutôt qu'un 500.
      const { data: p, error } = await db
        .from("products")
        .select("id, sold_out")
        .eq("id", body.id)
        .eq("business_id", business.id)
        .maybeSingle();
      if (error) {
        return Response.json({ error: "unavailable" }, { status: 400 });
      }
      if (!p) return Response.json({ error: "not_found" }, { status: 404 });
      const { error: upErr } = await db
        .from("products")
        .update({ sold_out: !(p as any).sold_out })
        .eq("id", (p as any).id)
        .eq("business_id", business.id);
      if (upErr) {
        return Response.json({ error: "unavailable" }, { status: 400 });
      }
      return Response.json({ ok: true });
    }

    if (body.action === "remove_image" && body.id) {
      const { error } = await db
        .from("products")
        .update({ image_url: null })
        .eq("id", body.id)
        .eq("business_id", business.id);
      if (error) throw error;
      return Response.json({ ok: true });
    }

    if (body.action === "delete" && body.id) {
      const { error } = await db
        .from("products")
        .delete()
        .eq("id", body.id)
        .eq("business_id", business.id);
      if (error) throw error;
      return Response.json({ ok: true });
    }

    return Response.json({ error: "invalid_action" }, { status: 400 });
  },
});
