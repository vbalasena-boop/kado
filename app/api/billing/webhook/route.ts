import { NextRequest } from "next/server";
import Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { getAdminClient } from "@/lib/supabase/admin";
import { sendEmail, emailLayout, getOwnerContact } from "@/lib/email";
import { reportError } from "@/lib/report";
import { isMissingColumnError } from "@/lib/db-errors";
import { reconcileRefundEvent } from "@/lib/refund-reconcile";
import { sendPushToBusiness } from "@/lib/push";
import {
  buildMerchantOrderEmail,
  buildCustomerOrderEmail,
  formatEuros,
} from "@/lib/orders";

/**
 * Ce paiement règle-t-il une facture d'ABONNEMENT ? Stripe a retiré
 * `charge.invoice` de ses versions récentes : on passe alors par le paiement de
 * facture lié au PaymentIntent. L'ancien champ reste lu pour les événements
 * émis dans une ancienne version.
 */
async function isSubscriptionCharge(stripe: Stripe, ch: Stripe.Charge): Promise<boolean> {
  let ref = (ch as Stripe.Charge & { invoice?: string | Stripe.Invoice | null }).invoice ?? null;
  if (!ref) {
    const pi = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id;
    if (!pi) return false;
    const { data } = await stripe.invoicePayments.list({
      payment: { type: "payment_intent", payment_intent: pi },
      limit: 1,
    });
    ref = (data[0]?.invoice as string | Stripe.Invoice | undefined) ?? null;
  }
  if (!ref) return false;
  const invoice = typeof ref === "string" ? await stripe.invoices.retrieve(ref) : ref;
  return !!(
    (invoice as Stripe.Invoice & { subscription?: unknown }).subscription ??
    invoice.parent?.subscription_details?.subscription
  );
}

/** Annulation conditionnelle : un versement effectué reste immuable. */
async function cancelSellerCommission(ch: Stripe.Charge, reason: string) {
  const customerId = typeof ch.customer === "string" ? ch.customer : ch.customer?.id;
  if (!customerId) return;
  const db = getAdminClient();
  const { data: business, error: businessError } = await db.from("businesses")
    .select("id, name").eq("stripe_customer_id", customerId).maybeSingle();
  if (businessError) throw businessError;
  if (!business) return;
  const { error } = await db.from("affiliate_commissions")
    .update({ status: "canceled" }).eq("business_id", business.id).eq("status", "due");
  if (error) throw error;
  // Lire après l'update protège aussi le cas où l'admin vient de payer.
  const { data: paid, error: paidError } = await db.from("affiliate_commissions")
    .select("affiliate_id, amount_cents").eq("business_id", business.id).eq("status", "paid");
  if (paidError) throw paidError;
  const adminEmail = (process.env.ADMIN_EMAILS || "").split(",")[0]?.trim();
  if (!adminEmail) return;
  for (const commission of paid ?? []) {
    const { data: seller, error: sellerError } = await db.from("affiliates")
      .select("name").eq("id", commission.affiliate_id).maybeSingle();
    if (sellerError) throw sellerError;
    const escape = (value: string) => value.replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
    await sendEmail({
      to: adminEmail,
      subject: "Commission vendeur à récupérer",
      html: emailLayout({
        preview: "Une commission déjà versée nécessite une reprise.",
        heading: "Commission à récupérer",
        emoji: "↩️",
        bodyHtml: `Vendeur : <b>${escape(seller?.name ?? commission.affiliate_id)}</b><br>Client : <b>${escape(business.name ?? business.id)}</b><br>Motif : ${reason}<br>Montant à récupérer : <b>${(commission.amount_cents / 100).toFixed(2)} €</b>.`,
      }),
    });
  }
}

/** Retrouve l'établissement lié à une facture (via metadata ou customer). */
async function resolveBusinessId(
  stripe: Stripe,
  invoice: Stripe.Invoice
): Promise<string | null> {
  const subId = (invoice as any).subscription as string | null;
  if (subId) {
    try {
      const sub = await stripe.subscriptions.retrieve(subId);
      if (sub.metadata?.business_id) return sub.metadata.business_id;
    } catch {
      /* ignore */
    }
  }
  const customerId =
    typeof invoice.customer === "string"
      ? invoice.customer
      : invoice.customer?.id;
  if (customerId) {
    const { data } = await getAdminClient()
      .from("businesses")
      .select("id")
      .eq("stripe_customer_id", customerId)
      .maybeSingle();
    return data?.id ?? null;
  }
  return null;
}

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Applique l'état d'un abonnement Stripe à l'établissement correspondant. */
async function applySubscription(sub: Stripe.Subscription) {
  const db = getAdminClient();
  const businessId = sub.metadata?.business_id;
  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer.id;

  const active = sub.status === "active" || sub.status === "trialing";
  // `current_period_end` est au niveau de l'abonnement dans les anciennes
  // versions d'API Stripe, et au niveau des items depuis Basil (stripe v22+).
  // On lit les deux emplacements pour rester robuste quelle que soit la version,
  // sinon `subscription_ends_at` est silencieusement écrit à `null`.
  const rawPeriodEnd =
    (sub as any).current_period_end ??
    (sub as any).items?.data?.[0]?.current_period_end ??
    null;
  const endsAt = rawPeriodEnd
    ? new Date(rawPeriodEnd * 1000).toISOString()
    : null;

  const prices: Record<string, string | undefined> = {
    essentiel: process.env.STRIPE_PRICE_ESSENTIEL,
    roue: process.env.STRIPE_PRICE_ROUE,
    fidelite: process.env.STRIPE_PRICE_FIDELITE,
    complet: process.env.STRIPE_PRICE_COMPLET,
    comptoir: process.env.STRIPE_PRICE_COMPTOIR,
  };
  const pricePlan = Object.entries(prices).find(([, price]) =>
    price && sub.items?.data?.some((item) => item.price?.id === price)
  )?.[0];
  const plan = pricePlan ?? sub.metadata?.plan;
  // Abonnement terminé pour de bon : on détache son identifiant, sinon l'espace
  // de facturation croit l'abonnement en cours et ne propose plus de se réabonner.
  const ended = sub.status === "canceled" || sub.status === "incomplete_expired";
  const patch: Record<string, unknown> = {
    stripe_subscription_id: ended ? null : sub.id,
    subscription_status: active ? "active" : "suspended",
    status: active ? "active" : "suspended",
    subscription_ends_at: endsAt,
  };
  if (plan && ["essentiel", "roue", "fidelite", "complet", "comptoir"].includes(plan)) {
    patch.plan = plan;
  }
  // Abonnement résilié : l'option Campagnes (article payant) disparaît avec
  // lui — on la coupe aussi en base pour éviter un accès gratuit après
  // un futur réabonnement.
  if (sub.status === "canceled") {
    patch.campaigns_addon = false;
  }

  let query = db.from("businesses").update(patch);
  // La fin d'un ANCIEN abonnement ne doit pas couper le nouveau.
  if (ended) query = query.eq("stripe_subscription_id", sub.id);
  const { data: updatedBusiness, error: updateError } = businessId
    ? await query.eq("id", businessId).select("id").maybeSingle()
    : await query
        .eq("stripe_customer_id", customerId)
        .select("id")
        .maybeSingle();
  if (updateError) throw updateError;
  // Déjà traité (événement rejoué) ou abonnement remplacé : rien à faire.
  if (!updatedBusiness && ended) return;
  if (!updatedBusiness) throw new Error("Stripe subscription business was not found");

  // Idem pour l'option « Suivi au comptoir » — écriture séparée et tolérante
  // (la colonne order_tracking peut ne pas exister si 0039 n'est pas passée).
  if (sub.status === "canceled") {
    try {
      const q2 = db.from("businesses").update({ order_tracking: false });
      const { error } = businessId
        ? await q2.eq("id", businessId)
        : await q2.eq("stripe_customer_id", customerId);
      if (error && !isMissingColumnError(error)) throw error;
    } catch (e) {
      if (!isMissingColumnError(e)) throw e;
      /* colonne absente sur une ancienne base : ignorée */
    }
  }
}

type PaidOrder = {
  code: string;
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  note: string | null;
  pickup_at: string | null;
  items: any;
  total_cents: number;
};

/** Échoue le webhook quand une commande payée n'est pas enregistrée, pour que Stripe réessaie. */
async function markOrderPaid(
  db: ReturnType<typeof getAdminClient>,
  session: Stripe.Checkout.Session
): Promise<PaidOrder | null> {
  const code = session.metadata?.order_code;
  const businessId = session.metadata?.business_id;
  if (!code || !businessId) throw new Error("Paid order session missing metadata");

  const { data: updated, error } = await db
    .from("orders")
    .update({ status: "new", paid: true })
    .eq("business_id", businessId)
    .eq("code", code)
    .eq("status", "awaiting_payment")
    .select("code, customer_name, customer_phone, customer_email, note, pickup_at, items, total_cents")
    .maybeSingle();
  if (error) throw error;
  if (updated) return updated as PaidOrder;

  // Les événements Stripe sont livrés au moins une fois; un rejeu est normal.
  const { data: current, error: lookupError } = await db
    .from("orders")
    .select("id, paid")
    .eq("business_id", businessId)
    .eq("code", code)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (current?.paid) return null;
  throw new Error(`Paid Stripe order ${code} was not recorded`);
}

/** Annule seulement une commande qui attend encore son règlement. */
async function cancelPendingOrder(session: Stripe.Checkout.Session) {
  const code = session.metadata?.order_code;
  const businessId = session.metadata?.business_id;
  if (!code || !businessId) throw new Error("Expired order session missing metadata");
  const { error } = await getAdminClient()
    .from("orders")
    .update({ status: "cancelled" })
    .eq("business_id", businessId)
    .eq("code", code)
    .eq("status", "awaiting_payment");
  if (error) throw error;
}

export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  // Le click & collect est encaissé en charge DIRECTE : ses événements
  // (`checkout.session.completed`…) proviennent du COMPTE CONNECTÉ et sont
  // signés par un endpoint Stripe de type « Connect », doté de son propre
  // secret. Les abonnements, eux, restent sur le compte plateforme. On accepte
  // donc les deux signatures — sinon, tous les paiements de commandes
  // resteraient bloqués en « en attente de paiement ».
  const connectSecret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
  if (!secret && !connectSecret) {
    return Response.json({ error: "no_webhook_secret" }, { status: 500 });
  }
  const sig = req.headers.get("stripe-signature");
  if (!sig) return Response.json({ error: "no_signature" }, { status: 400 });

  const stripe = getStripe();
  const raw = await req.text();
  let event: Stripe.Event | null = null;
  for (const candidate of [secret, connectSecret]) {
    if (!candidate) continue;
    try {
      event = stripe.webhooks.constructEvent(raw, sig, candidate);
      break;
    } catch {
      /* on essaie le secret suivant */
    }
  }
  if (!event) {
    return Response.json({ error: "bad_signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;

        // Paiement d'une COMMANDE (click & collect) — la commande passe de
        // « en attente de paiement » à « à préparer », marquée payée.
        if (session.metadata?.kind === "order") {
          const code = session.metadata.order_code;
          const bizId = session.metadata.business_id;
          if (code && bizId && session.payment_status === "paid") {
            // Une erreur d'écriture remonte au gestionnaire global (500) pour
            // que Stripe réessaie; les notifications restent idempotentes.
            try {
              const db = getAdminClient();
              const order = await markOrderPaid(db, session);
              // Alerte commerçant — UNIQUEMENT si la transition a bien eu lieu
              // (idempotent : un rejeu du webhook ne modifie plus de ligne, donc
              // n'envoie rien). Miroir du chemin « paiement sur place ».
              if (order) {
                try {
                  await sendPushToBusiness(db, bizId, {
                    title: `🛒 Nouvelle commande ${order.code} (payée en ligne)`,
                    body: `${order.customer_name} · ${formatEuros(
                      order.total_cents
                    )} € · retrait ${order.pickup_at || "dès que possible"}`,
                    url: "/dashboard/orders",
                  });
                } catch {
                  /* le push ne doit pas faire échouer le webhook */
                }
                // Un seul appel : sert l'alerte commerçant ET le nom du
                // commerce affiché dans le bon de commande du client.
                const contact = await getOwnerContact(db, bizId).catch(() => ({
                  email: null,
                  businessName: null,
                }));
                try {
                  const ownerEmail = contact.email;
                  if (ownerEmail) {
                    await sendEmail(
                      buildMerchantOrderEmail({
                        to: ownerEmail,
                        name: order.customer_name || "",
                        phone: order.customer_phone || "",
                        code: order.code,
                        pickup: order.pickup_at || "",
                        note: order.note || "",
                        lines: order.items,
                        total: order.total_cents,
                      })
                    );
                  }
                } catch {
                  /* l'e-mail ne doit pas faire échouer le webhook */
                }
                // Bon de commande au CLIENT. Le tunnel « paiement en ligne »
                // sort de /api/order AVANT l'envoi client : sans cet envoi ici,
                // un client qui a payé ne recevait aucun e-mail avec son code
                // de retrait (il n'avait que l'onglet de suivi, perdu s'il le
                // fermait). Variante `paid` : ne réclame aucun règlement.
                // Numéro lisible (0076) lu À PART : l'ajouter au select de la
                // transition ci-dessus ferait échouer TOUTE la mise à jour si
                // la colonne manque — la commande payée resterait bloquée en
                // « en attente de paiement ». Ici, au pire, l'e-mail n'affiche
                // pas le numéro.
                let paidOrderNo: number | null = null;
                try {
                  const { data: no } = await db
                    .from("orders")
                    .select("order_no")
                    .eq("business_id", bizId)
                    .eq("code", order.code)
                    .maybeSingle();
                  paidOrderNo =
                    (no as { order_no?: number | null } | null)?.order_no ?? null;
                } catch {
                  paidOrderNo = null;
                }
                try {
                  if (order.customer_email) {
                    await sendEmail(
                      buildCustomerOrderEmail({
                        to: order.customer_email,
                        name: order.customer_name || "",
                        code: order.code,
                        bizName: contact.businessName || "",
                        pickup: order.pickup_at || "",
                        lines: order.items,
                        total: order.total_cents,
                        orderNo: paidOrderNo,
                        paid: true,
                      })
                    );
                  }
                } catch {
                  /* l'e-mail ne doit pas faire échouer le webhook */
                }
              }
            } catch (e) {
              throw e;
            }
          }
          break;
        }

        if (session.subscription) {
          const sub = await stripe.subscriptions.retrieve(
            session.subscription as string
          );
          if (session.metadata?.business_id && !sub.metadata?.business_id) {
            sub.metadata = { business_id: session.metadata.business_id };
          }
          await applySubscription(sub);
        }

        // Parrainage commerçant : 1 mois offert au parrain quand le
        // filleul règle son premier abonnement (une seule fois).
        try {
          const refBizId = session.metadata?.business_id;
          if (refBizId && session.subscription) {
            const db = getAdminClient();
            const { data: refBiz } = await db
              .from("businesses")
              .select("id, name, referred_by, referral_rewarded_at")
              .eq("id", refBizId)
              .maybeSingle();
            if (refBiz?.referred_by && !refBiz.referral_rewarded_at) {
              const { data: sponsor } = await db
                .from("businesses")
                .select("id, name, stripe_subscription_id, subscription_ends_at")
                .eq("id", refBiz.referred_by)
                .maybeSingle();
              if (sponsor) {
                // marque la récompense AVANT de l'accorder (anti-doublon)
                const { error: markError } = await db
                  .from("businesses")
                  .update({ referral_rewarded_at: new Date().toISOString() })
                  .eq("id", refBiz.id);
                if (markError) throw markError;

                let granted = false;
                if (sponsor.stripe_subscription_id) {
                  // parrain abonné : 100 % de remise sur sa prochaine facture
                  try {
                    const coupon = await stripe.coupons.create({
                      percent_off: 100,
                      duration: "once",
                      name: "Parrainage Kado — 1 mois offert",
                    });
                    // `discounts` remplace la liste : on conserve les remises
                    // en cours (l'ancien paramètre `coupon` n'existe plus).
                    const current = await stripe.subscriptions.retrieve(
                      sponsor.stripe_subscription_id
                    );
                    const kept = (current.discounts ?? []).map((d) => ({
                      discount: typeof d === "string" ? d : d.id,
                    }));
                    await stripe.subscriptions.update(
                      sponsor.stripe_subscription_id,
                      { discounts: [...kept, { coupon: coupon.id }] }
                    );
                    granted = true;
                  } catch (e) {
                    reportError(e, { where: "billing.webhook.referral_coupon" });
                    /* repli ci-dessous */
                  }
                }
                if (!granted) {
                  // parrain en essai (ou échec Stripe) : +30 jours d'accès
                  const base = Math.max(
                    Date.now(),
                    sponsor.subscription_ends_at
                      ? new Date(sponsor.subscription_ends_at).getTime()
                      : 0
                  );
                  const { error: extendError } = await db
                    .from("businesses")
                    .update({
                      subscription_ends_at: new Date(
                        base + 30 * 864e5
                      ).toISOString(),
                      status: "active",
                    })
                    .eq("id", sponsor.id);
                  if (extendError) throw extendError;
                }

                const { email: spEmail } = await getOwnerContact(
                  db,
                  sponsor.id
                );
                if (spEmail) {
                  await sendEmail({
                    to: spEmail,
                    subject: "1 mois offert — merci pour le parrainage ! 🎉",
                    html: emailLayout({
                      preview: "Votre filleul vient de s'abonner à Kado.",
                      heading: "1 mois offert ! 🎉",
                      emoji: "🤝",
                      bodyHtml: `Bonne nouvelle : <b>${
                        refBiz.name ?? "votre filleul"
                      }</b> vient de s'abonner à Kado et de régler son premier paiement grâce à vous.<br><br>Pour vous remercier, <b>votre prochain mois est offert</b>${
                        sponsor.stripe_subscription_id
                          ? " (remise de 100 % appliquée automatiquement sur votre prochaine facture)"
                          : " (30 jours d'accès ajoutés à votre compte)"
                      }.<br><br>Continuez à partager votre lien de parrainage : chaque nouveau commerçant abonné et payant = un mois offert !`,
                    }),
                  });
                }
              }
            }
          }
        } catch {
          /* le parrainage ne doit jamais bloquer le webhook */
        }

        // Vendeur / apporteur d'affaires : commission fixe créée au premier
        // paiement réel du client (une seule fois — index unique en base).
        try {
          const commBizId = session.metadata?.business_id;
          if (commBizId && session.subscription) {
            const db = getAdminClient();
            const { data: cb } = await db
              .from("businesses")
              .select("id, name, plan, affiliate_id")
              .eq("id", commBizId)
              .maybeSingle();
            if (cb?.affiliate_id) {
              const { data: aff } = await db
                .from("affiliates")
                .select(
                  "id, name, email, active, commission_roue_cents, commission_fidelite_cents, commission_complet_cents"
                )
                .eq("id", cb.affiliate_id)
                .maybeSingle();
              if (aff?.active) {
                const plan = cb.plan || "roue";
                const amount =
                  plan === "complet"
                    ? aff.commission_complet_cents
                    : plan === "fidelite" || plan === "essentiel"
                      ? aff.commission_fidelite_cents
                      : aff.commission_roue_cents;
                // insert : échoue silencieusement si déjà créée (index unique)
                const { error: insErr } = await db
                  .from("affiliate_commissions")
                  .insert({
                    affiliate_id: aff.id,
                    business_id: cb.id,
                    amount_cents: amount,
                    plan,
                  });
                if (!insErr) {
                  const euros = (amount / 100).toFixed(0);
                  const adminEmail = (process.env.ADMIN_EMAILS || "")
                    .split(",")[0]
                    ?.trim();
                  if (adminEmail) {
                    await sendEmail({
                      to: adminEmail,
                      subject: `Commission vendeur due — ${aff.name} : ${euros} €`,
                      html: emailLayout({
                        preview: "Un client amené par un vendeur vient de payer.",
                        heading: "Commission à verser 💶",
                        emoji: "🤝",
                        bodyHtml: `Le client <b>${
                          cb.name ?? cb.id
                        }</b> (formule <b>${plan}</b>), amené par <b>${
                          aff.name
                        }</b>, vient de régler son premier abonnement.<br><br>Commission créée : <b>${euros}&nbsp;€</b> — à virer environ 30 jours après le <b>2ᵉ prélèvement</b> du client (annulée en cas de remboursement ou litige ; elle apparaîtra « à virer » dans l'admin à ce moment-là).<br><br>Récapitulatif dans <a href="https://kado-app.fr/admin/vendeurs">Admin → Vendeurs</a> — demandez sa facture au vendeur puis marquez la commission comme payée.`,
                      }),
                    });
                  }
                  if (aff.email) {
                    await sendEmail({
                      to: aff.email,
                      subject: `Bravo — commission de ${euros} € validée ! 🎉`,
                      html: emailLayout({
                        preview: "Un de vos clients vient de s'abonner à Kado.",
                        heading: "Commission validée ! 🎉",
                        emoji: "💶",
                        bodyHtml: `Bonne nouvelle : le commerce <b>${
                          cb.name ?? "que vous avez amené"
                        }</b> vient de régler son premier abonnement Kado.<br><br>Votre commission de <b>${euros}&nbsp;€</b> est créée. Elle est annulée en cas de remboursement ou litige. Elle vous sera versée environ 30 jours après le <b>2ᵉ prélèvement</b> de votre client — envoyez alors votre facture à Kado pour recevoir le virement.`,
                      }),
                    });
                  }
                }
              }
            }
          }
        } catch {
          /* l'affiliation ne doit jamais bloquer le webhook */
        }

        // Option « Installation clé en main » achetée avec l'abonnement
        const setup = session.metadata?.setup;
        const businessId = session.metadata?.business_id;
        if ((setup === "remote" || setup === "onsite") && businessId) {
          const db = getAdminClient();
          const { error: setupError } = await db
            .from("businesses")
            .update({
              setup_option: setup,
              setup_paid_at: new Date().toISOString(),
            })
            .eq("id", businessId);
          // Signalé sans bloquer : les e-mails ci-dessous préviennent l'équipe.
          if (setupError) reportError(setupError, { where: "billing.webhook.setup" });

          const label =
            setup === "onsite"
              ? "Installation sur place (129 €)"
              : "Installation à distance (79 €)";
          const { email, businessName } = await getOwnerContact(db, businessId);

          // Téléphone et adresse du commerçant (lecture tolérante)
          let phone: string | null = null;
          let address: string | null = null;
          try {
            const { data: p } = await db
              .from("businesses")
              .select("phone, address")
              .eq("id", businessId)
              .maybeSingle();
            phone = (p as any)?.phone ?? null;
            address = (p as any)?.address ?? null;
          } catch {
            /* ignore */
          }

          if (email) {
            await sendEmail({
              to: email,
              subject: "Votre installation clé en main est réservée",
              html: emailLayout({
                preview: "Nous configurons Kado pour vous.",
                heading: "Installation clé en main réservée !",
                emoji: "🛠️",
                bodyHtml: `Bonjour,<br><br>Merci pour votre confiance ! Votre option <b>${label}</b>${
                  businessName ? ` pour <b>${businessName}</b>` : ""
                } est bien enregistrée.<br><br>Nous vous contactons <b>sous 24&nbsp;h ouvrées</b> pour organiser la configuration complète de votre espace (roue, cadeaux, liens, affiche${
                  setup === "onsite" ? ", venue sur place et formation de l'équipe" : ""
                }). Vous n'avez rien à préparer.`,
                footnote: "Une question ? Répondez simplement à cet e-mail.",
              }),
            });
          }

          const adminEmail = (process.env.ADMIN_EMAILS || "")
            .split(",")[0]
            ?.trim();
          if (adminEmail) {
            await sendEmail({
              to: adminEmail,
              subject: `Nouvelle installation à réaliser — ${businessName ?? businessId}`,
              html: emailLayout({
                preview: "Un client a acheté l'installation clé en main.",
                heading: "Nouvelle installation vendue !",
                emoji: "🛠️",
                bodyHtml: `Client : <b>${businessName ?? businessId}</b><br>Option : <b>${label}</b><br>E-mail : <b>${
                  email ?? "introuvable"
                }</b><br>Téléphone : <b>${
                  phone ?? "non renseigné"
                }</b><br>Adresse : <b>${
                  address ?? "non renseignée"
                }</b><br><br>À contacter sous 24 h ouvrées.`,
              }),
            });
          }
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        await applySubscription(event.data.object as Stripe.Subscription);
        break;
      }
      case "account.updated": {
        // Compte Stripe Connect d'un commerçant : synchronise l'état
        // « paiements activés » (peut passer à true après l'onboarding).
        const account = event.data.object as Stripe.Account;
        const bizId = account.metadata?.business_id;
        const q = getAdminClient()
          .from("businesses")
          .update({ stripe_account_ready: !!account.charges_enabled });
        const { error } = bizId
          ? await q.eq("id", bizId)
          : await q.eq("stripe_account_id", account.id);
        // Échec réel → 500 : Stripe renverra l'événement.
        if (error && !isMissingColumnError(error)) throw error;
        break;
      }
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const businessId = await resolveBusinessId(stripe, invoice);
        if (businessId) {
          const db = getAdminClient();
          const { email, businessName } = await getOwnerContact(db, businessId);
          if (email) {
            const url =
              (invoice as any).hosted_invoice_url ||
              "https://kado-app.fr/dashboard/billing";
            await sendEmail({
              to: email,
              subject: "Paiement échoué — action requise",
              html: emailLayout({
                preview: "Votre dernier paiement Kado a échoué.",
                heading: "Votre paiement n'a pas abouti",
                emoji: "⚠️",
                bodyHtml: `Bonjour,<br><br>Le paiement de votre abonnement Kado${
                  businessName ? ` pour <b>${businessName}</b>` : ""
                } n'a pas pu être effectué. Pour éviter la coupure de votre jeu, merci de mettre à jour votre moyen de paiement.<br><br><a href="${url}" style="display:inline-block;background:linear-gradient(135deg,#ff6b4a,#ff4e87);color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px;">Régler mon abonnement</a>`,
                footnote:
                  "Stripe retentera automatiquement le paiement dans les prochains jours.",
              }),
            });
          }
        }
        break;
      }
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.metadata?.kind === "order") {
          const order = await markOrderPaid(getAdminClient(), session);
          const businessId = session.metadata?.business_id;
          if (order && businessId) {
            const db = getAdminClient();
            try {
              await sendPushToBusiness(db, businessId, {
                title: `🛒 Nouvelle commande ${order.code} (payée en ligne)`,
                body: `${order.customer_name} · ${formatEuros(order.total_cents)} € · retrait ${order.pickup_at || "dès que possible"}`,
                url: "/dashboard/orders",
              });
            } catch {
              /* le push ne doit pas faire échouer le webhook */
            }
            const contact = await getOwnerContact(db, businessId).catch(() => ({
              email: null,
              businessName: null,
            }));
            try {
              if (contact.email) {
                await sendEmail(buildMerchantOrderEmail({
                  to: contact.email,
                  name: order.customer_name || "",
                  phone: order.customer_phone || "",
                  code: order.code,
                  pickup: order.pickup_at || "",
                  note: order.note || "",
                  lines: order.items,
                  total: order.total_cents,
                }));
              }
              if (order.customer_email) {
                await sendEmail(buildCustomerOrderEmail({
                  to: order.customer_email,
                  name: order.customer_name || "",
                  code: order.code,
                  bizName: contact.businessName || "",
                  pickup: order.pickup_at || "",
                  lines: order.items,
                  total: order.total_cents,
                  paid: true,
                }));
              }
            } catch {
              /* les e-mails ne doivent pas faire échouer le webhook */
            }
          }
        }
        break;
      }
      case "checkout.session.async_payment_failed":
      case "checkout.session.expired": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.metadata?.kind === "order") await cancelPendingOrder(session);
        break;
      }
      case "charge.dispute.created": {
        const dispute = event.data.object as Stripe.Dispute;
        const charge = typeof dispute.charge === "string"
          ? await stripe.charges.retrieve(dispute.charge)
          : dispute.charge;
        if (charge) await cancelSellerCommission(charge, "litige");
        break;
      }
      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge;
        const subscriptionRefund =
          charge.amount > 0 &&
          charge.amount_refunded >= charge.amount &&
          (await isSubscriptionCharge(stripe, charge));
        if (subscriptionRefund) await cancelSellerCommission(charge, "remboursement total");
        // Reprise de parrainage — approche PRUDENTE : on ne mute pas Stripe
        // automatiquement (impossible de cibler de façon fiable le coupon du
        // bon filleul). On DÉTECTE le cas et on ALERTE l'admin pour qu'il
        // retire le mois offert à la main. On n'agit que sur un remboursement
        // TOTAL d'une facture d'ABONNEMENT, dans les 14 j suivant la récompense
        // (exclut les remboursements de commande / installation / partiels).
        try {
          const ch = event.data.object as Stripe.Charge;
          const customerId =
            typeof ch.customer === "string" ? ch.customer : ch.customer?.id ?? null;
          if (subscriptionRefund && customerId) {
            const db = getAdminClient();
            const { data: filleul } = await db
              .from("businesses")
              .select("id, name, referred_by, referral_rewarded_at")
              .eq("stripe_customer_id", customerId)
              .maybeSingle();
            const rewardedAt = filleul?.referral_rewarded_at
              ? new Date(filleul.referral_rewarded_at).getTime()
              : 0;
            const within14 = rewardedAt > 0 && Date.now() - rewardedAt < 14 * 864e5;
            if (filleul?.referred_by && within14) {
              // Journal (on NE remet PAS referral_rewarded_at à null : éviterait
              // un 2ᵉ versement si le filleul se réabonne plus tard).
              try {
                await db.from("referral_blocks").insert({
                  filleul_business_id: filleul.id,
                  parrain_slug: null,
                  reason: "reward_reversed_refund",
                });
              } catch {
                /* table absente : ignoré */
              }
              // Alerte admin pour retirer manuellement le mois offert du parrain.
              try {
                const { data: sponsor } = await db
                  .from("businesses")
                  .select("id, name")
                  .eq("id", filleul.referred_by)
                  .maybeSingle();
                const adminEmail = (process.env.ADMIN_EMAILS || "")
                  .split(",")[0]
                  ?.trim();
                if (adminEmail) {
                  await sendEmail({
                    to: adminEmail,
                    subject: "Parrainage à reprendre — filleul remboursé",
                    html: emailLayout({
                      preview: "Un filleul a été remboursé dans les 14 jours.",
                      heading: "Reprise de parrainage à effectuer",
                      emoji: "↩️",
                      bodyHtml: `Le filleul <b>${
                        filleul.name ?? filleul.id
                      }</b> a été intégralement remboursé de son abonnement dans les 14 jours suivant la récompense.<br><br>Merci de <b>retirer le mois offert</b> accordé au parrain <b>${
                        sponsor?.name ?? filleul.referred_by
                      }</b> : annulez la remise « Parrainage Kado » sur son abonnement Stripe si elle n'est pas encore consommée.`,
                    }),
                  });
                }
              } catch {
                /* l'alerte ne doit jamais bloquer le webhook */
              }
            }
          }
        } catch {
          /* la reprise ne doit jamais bloquer le webhook */
        }
        break;
      }
      case "refund.updated":
      case "refund.failed":
      case "charge.refund.updated": {
        // Réconciliation « chemin argent » (F2) : l'objet de l'événement EST un
        // Refund dans les deux cas. On confirme (`succeeded`) ou on annule
        // (`failed`/`canceled`) le drapeau optimiste `refunded` de la commande.
        // NE PAS confondre avec `charge.refunded` (l.442, clawback parrainage).
        // Helper tolérant (ne jette pas) → on renvoie toujours 200.
        await reconcileRefundEvent(
          getAdminClient(),
          event.data.object as Stripe.Refund
        );
        break;
      }
      default:
        break;
    }
  } catch (e) {
    reportError(e, { where: "billing/webhook" });
    return Response.json({ error: "handler_error" }, { status: 500 });
  }

  return Response.json({ received: true });
}
