import { z } from "zod";
import { adminRoute } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const Body = z.object({
  enable: z.any().optional(),
});

/**
 * Active/désactive le module Click & collect pour un établissement.
 * Réservé à l'admin : le commerçant ne peut pas l'activer lui-même (bêta).
 */
export const POST = adminRoute({
  schema: Body,
  handler: async ({ body, params }) => {
    const db = getAdminClient();
    // « Essentiel » ne comprend jamais le click & collect. Désactiver reste permis.
    if (body.enable) {
      const { data, error: readError } = await db
        .from("businesses")
        .select("plan")
        .eq("id", params.id)
        .maybeSingle();
      if (readError || !data) {
        return Response.json(
          { error: "update_failed", detail: readError?.message ?? "Commerce introuvable." },
          { status: readError ? 500 : 404 }
        );
      }
      if (data.plan === "essentiel") {
        return Response.json(
          {
            error: "plan_excludes_click_collect",
            detail:
              "La formule Essentiel ne comprend pas le click & collect. Passez ce client en Complet.",
          },
          { status: 409 }
        );
      }
    }
    const { error } = await db
      .from("businesses")
      .update({ click_collect: !!body.enable })
      .eq("id", params.id);
    if (error) {
      return Response.json(
        { error: "update_failed", detail: error.message },
        { status: 500 }
      );
    }

    return Response.json({ ok: true, enabled: !!body.enable });
  },
});
