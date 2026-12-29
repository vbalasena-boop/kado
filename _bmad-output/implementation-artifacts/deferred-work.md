# Revue du 18 octobre 2026

Ce fichier est un instantané historique de constats de revue. Plusieurs éléments ci-dessous ont depuis été corrigés par leurs stories dédiées. La passe de clôture actuelle est documentée dans [`spec-deferred-backlog-remediation.md`](spec-deferred-backlog-remediation.md) : garde de réabonnement, migrations des actions et commandes, horodatage d'annulation, audit du remboursement, e-mail au client, protection contre les refunds partiels, GET sans écriture pour la désinscription et plafond excluant les anciens avis. La FAQ Google, le gating fidélité, la réconciliation webhook des refunds et la purge de rétention étaient déjà livrés.

Les éléments marqués « Ask-First » ou comme décision produit/RGPD restent des choix à valider séparément ; ils ne sont pas des défauts de code à corriger sans décision, notamment la collecte de métadonnées de consentement et la déduplication générique de tous les événements Stripe.

**Passe du 29 décembre 2026** : les erreurs Supabase encore ignorées sur la facturation, les envois automatiques, la prospection et la caisse sont traitées. Restent uniquement des choix de produit ou de conformité (métadonnées de consentement, accusé de réception de la bannière avis, déduplication générique des événements Stripe).

- source_spec: `_bmad-output/implementation-artifacts/spec-9-1-configurer-actions-declenchantes-non-avis.md`
  summary: Les blocs `update` « tolérants » de `app/api/dashboard/wheel/route.ts` (play_alerts, monthly_draw, draw, trigger_actions) avalent les erreurs Supabase renvoyées via `{ error }` (le client ne « throw » pas), donc le `try/catch` ne les capte pas — un échec réel (RLS, contrainte, connectivité) est silencieusement ignoré et la route renvoie quand même `{ ok: true }`.
  evidence: Pattern pré-existant (antérieur à la story 9.1, qui l'a seulement suivi pour trigger_actions). Réel : le client supabase-js résout la promesse avec `{ error }` au lieu de lever ; corriger en inspectant `error` et en n'ignorant que le code « colonne absente » (42703). À traiter globalement sur tous les blocs tolérants.

- source_spec: `_bmad-output/implementation-artifacts/spec-9-2-debloquer-les-tours-par-des-actions-non-avis.md`
  summary: Réconcilier l'éditeur commerçant (`app/dashboard/wheel/WheelEditor.tsx`) avec le modèle `trigger_actions` — le toggle legacy « Avis Google : un avis contre un tour » est désormais mensonger (l'avis ne débloque plus rien), le champ `instagram_url` peut devenir non éditable si le toggle legacy `instagram_enabled` est off alors qu'`instagram` est coché dans `trigger_actions`, et les avertissements « noChannel / 1 tour avis uniquement » ne reflètent plus le vrai nombre de tours.
  evidence: Constats revue 9.2 (Blind Hunter). Hors périmètre de 9.2 (Never : « ne pas toucher à l'éditeur 9.1 » ; présentation neutre de l'avis = story 9.3). À traiter en 9.3 (avis en CTA neutre) et/ou une story de nettoyage des toggles legacy.

- source_spec: `_bmad-output/implementation-artifacts/spec-9-2-debloquer-les-tours-par-des-actions-non-avis.md`
  summary: Le comptage du plafond quotidien (`daily_prize_limit`) dans `app/api/play/route.ts` compte encore les tours GAGNANTS historiques de type `review` du jour ; aucun nettoyage des lignes `plays` de type `review` orphelines n'est prévu.
  evidence: Constat revue 9.2 (Blind Hunter #15). Pré-existant et sans impact futur (plus aucun tour `review` n'est créé), mais à confirmer/traiter éventuellement lors de la migration des configs existantes (story 9.4).

- source_spec: `_bmad-output/implementation-artifacts/spec-9-3-avis-google-cta-neutre.md`
  summary: Le garde de sauvegarde `noChannel` de l'éditeur (`app/dashboard/wheel/WheelEditor.tsx`, ~l.336 + bouton Enregistrer l.1109) compte encore `review_enabled` comme un « canal à tour » et ignore `trigger_actions` : un commerçant n'activant que l'avis peut enregistrer alors que les joueurs n'ont aucun tour, et un commerçant n'utilisant que loyalty/optin (via trigger_actions) est bloqué à l'enregistrement ; l'avertissement « activez au moins un canal, sinon aucun tour » est devenu faux.
  evidence: Constats revue 9.3 (les 3 relecteurs). Réel, mais marqué **Ask-First / hors périmètre** dans le spec 9.3 (ne pas toucher au garde `noChannel`). À traiter dans une story dédiée de réconciliation de l'éditeur : baser « au moins un tour » sur `trigger_actions` et non sur `instagram_enabled`/`review_enabled`.

- source_spec: `_bmad-output/implementation-artifacts/spec-9-3-avis-google-cta-neutre.md`
  summary: Deux sources de vérité pour Instagram non synchronisées — le toggle legacy `instagram_enabled` (éditeur) vs `"instagram" ∈ trigger_actions` (modèle de jeu 9.2) : désactiver le toggle ne retire pas `instagram` de `trigger_actions`, donc le jeu peut encore proposer le tour Instagram.
  evidence: Constat revue 9.3 (Blind Hunter). Pré-existant au découpage 9.1/9.2. À unifier lors de la réconciliation de l'éditeur (mêmes travaux que le point noChannel ci-dessus).

- source_spec: `_bmad-output/implementation-artifacts/spec-9-3-avis-google-cta-neutre.md`
  summary: La FAQ d'aide commerçant (`app/dashboard/aide/page.tsx`, ~l.88) est obsolète : « Est-ce légal d'offrir un cadeau contre un avis ? » — sous le modèle option A, le cadeau n'est plus lié à l'avis (CTA neutre non récompensé). Reformuler pour ne plus suggérer un cadeau conditionné à un avis.
  evidence: Constat revue 9.3 (Blind Hunter). Hors Code Map de 9.3 (fichier d'aide non touché). Mise à jour documentaire à planifier.

- source_spec: `_bmad-output/implementation-artifacts/spec-9-4-banniere-migration-avis.md`
  summary: La fermeture de la bannière de migration avis n'est persistée que côté navigateur (`localStorage`, par établissement). Pour une communication de conformité, il n'y a ni accusé de réception côté serveur ni mesure de portée (le bandeau réapparaît sur un nouvel appareil/navigateur).
  evidence: Constat revue 9.4 (Blind Hunter / Edge Case). Choix assumé (spec 9.4 = dismiss localStorage, pas d'email/serveur). Enhancement possible si l'on veut prouver que les commerçants ont été informés : flag serveur `avis_notice_ack` + éventuelle analytics.

- source_spec: `_bmad-output/implementation-artifacts/spec-editor-reconcile-trigger-actions.md`
  summary: L'action déclenchante « Fidélité » est sélectionnable dès que le MODULE est dans la formule (`showFidelite`), sans vérifier que la carte de fidélité est réellement activée (`loyalty_enabled`). Un commerçant avec le module mais la carte désactivée peut offrir un tour « fidélité » renvoyant vers une carte non active.
  evidence: Constat revue (Blind Hunter). Raffinement UX : gater aussi sur `loyalty_enabled`, ou prompter l'activation de la carte. Hors périmètre immédiat (le point demandé était le gating par formule).

- source_spec: `_bmad-output/implementation-artifacts/spec-editor-reconcile-trigger-actions.md`
  summary: `app/api/dashboard/wheel/route.ts` (l.76-80) force encore `instagram_enabled/review_enabled` à true si les deux sont faux (« au moins un canal ») — remnant serveur du garde retiré de l'UI. Inerte aujourd'hui (l'UI n'envoie plus `instagram_enabled` → défaut true), mais incohérent avec le nettoyage.
  evidence: Constat revue (Blind Hunter). Nettoyage serveur à faire (hors Code Map de cette story).

- source_spec: `_bmad-output/implementation-artifacts/spec-editor-reconcile-trigger-actions.md`
  summary: Aucun backfill ne dérive `trigger_actions` des anciens `instagram_enabled=false` : un commerçant qui avait désactivé Instagram (ancien modèle) mais garde `trigger_actions=["instagram"]` (défaut 0045) débloque désormais des tours Instagram. Pré-existant à cette story (issu du découpage 9.1/9.2/9.4).
  evidence: Constat revue (Blind Hunter). Migration data éventuelle, ou informer via la bannière 9.4.

- source_spec: `_bmad-output/implementation-artifacts/spec-optin-email-collect.md`
  summary: L'action « Fidélité » (loyalty) n'ouvre plus la page carte `/{slug}/fidelite` au clic (elle montre l'étape e-mail à la place, conforme au spec gelé). La carte reste accessible via le lien persistant « 🎟️ Ma carte de fidélité » — mais celui-ci est gaté sur `config.loyalty_enabled`, indépendant du fait que `loyalty` soit une action déclenchante. Si loyalty est un déclencheur mais `loyalty_enabled` faux, la carte est inatteignable.
  evidence: Constat revue (Blind Hunter). Décision produit à confirmer : après collecte e-mail, faut-il aussi ouvrir/rendre visible la carte pour l'action Fidélité ? À traiter avec le point déjà reporté sur le gating `loyalty_enabled`.

- source_spec: `_bmad-output/implementation-artifacts/spec-optin-email-collect.md`
  summary: L'étape « collect » poste l'e-mail à `/api/lead` SANS case de consentement explicite (choix utilisateur : consentement facultatif), alors que le formulaire post-victoire l'exige. Une mention de consentement IMPLICITE a été ajoutée à l'écran, mais la table `leads` reçoit désormais des opt-ins avec et sans consentement explicitement horodaté.
  evidence: Constat revue (Blind Hunter) — considération RGPD/traçabilité. Choix produit assumé (fluidité). À revoir si besoin de preuve de consentement : enregistrer un flag consent côté `/api/lead`.

- source_spec: `_bmad-output/implementation-artifacts/spec-10-1-demander-confirmation-reabonnement.md`
  summary: Pas de journal d'audit du consentement (RGPD Art. 7(1) « démontrer » le consentement) : la confirmation ne fait que basculer `unsubscribed_at`/`marketing_ok`, sans enregistrer un événement horodaté (source, IP/UA, `resubscribed_at`). Idem, un jeton reste valide 48 h et n'est pas à usage unique (rejeu possible dans la fenêtre si le client se re-désinscrit).
  evidence: Constats revue (Blind/Edge). Nécessite une colonne/table d'événements de consentement + éventuel nonce à usage unique (lié à l'`unsubscribed_at` courant). Migration → hors périmètre de cette story.

- source_spec: `_bmad-output/implementation-artifacts/spec-10-1-demander-confirmation-reabonnement.md`
  summary: Le secret de signature des jetons repose sur `PLAYER_COOKIE_SECRET` (repli `SUPABASE_SERVICE_ROLE_KEY`, comme lib/unsub.ts) : couple la signature du consentement à la clé DB la plus privilégiée ; une rotation invaliderait tous les liens en cours. La confirmation ne re-vérifie pas le statut « active » du commerce. Timing d'énumération résiduel côté demande (travail conditionnel).
  evidence: Constats revue. Améliorations possibles : secret dédié `RESUB_SECRET` rotable indépendamment ; re-check statut business à la confirmation ; normaliser le timing. Non bloquant.

- source_spec: `_bmad-output/implementation-artifacts/spec-10-1-demander-confirmation-reabonnement.md`
  summary: `app/api/loyalty/extra` peut encore mettre `marketing_ok=true` côté serveur alors que `unsubscribed_at` est renseigné (l'UI masque la case, mais la garde est cliente). État incohérent possible ; en pratique les crons respectent `unsubscribed_at`, donc le désinscrit reste protégé.
  evidence: Constat revue (Blind). Pré-existant. À durcir : refuser `marketing_ok=true` côté `extra` tant que `unsubscribed_at` non nul (forcer le passage par le double opt-in).

- source_spec: `_bmad-output/implementation-artifacts/spec-11-1-rembourser-commande-payee.md`
  summary: Pas de réconciliation du statut réel du refund Stripe. `stripe.refunds.create` peut revenir `pending` puis basculer `failed`/`canceled` (ex. solde négatif du compte connecté empêchant le `reverse_transfer`) ; la commande est marquée `refunded=true` dès la création, sans handler webhook `charge.refund.updated`/`refund.updated` pour corriger l'état. Idem, aucun `refunded_by` (acteur) ni motif n'est enregistré (traçabilité financière).
  evidence: Constats revue (Blind/Edge). L'AC de 11.1 exige « un refund est créé » (création, pas règlement) → conforme, mais une réconciliation via webhook + une colonne `refunded_by`/`reason` durciraient le chemin argent. Migration + webhook → hors périmètre de la story.

- source_spec: `_bmad-output/implementation-artifacts/spec-11-1-rembourser-commande-payee.md`
  summary: Aucune notification au client lors d'un remboursement (e-mail/reçu). Stripe peut envoyer un reçu selon la configuration du compte, mais l'app n'informe pas explicitement le client remboursé.
  evidence: Constat revue (Blind). Hors AC de 11.1 (la notif client est requise par 11.2 à l'annulation). À considérer comme amélioration UX, éventuellement mutualisée avec la notif d'annulation de 11.2.

- source_spec: `_bmad-output/implementation-artifacts/spec-11-2-annuler-une-commande.md`
  summary: Le remboursement déclenché à l'annulation (comme le refund manuel 11.1) n'est pas réconcilié : statut commande + drapeau `refunded` écrits séparément, sans handler webhook `charge.refund.updated` pour rattraper un refund `pending→failed`. Pas non plus d'horodatage `notified_cancelled_at` de la notif d'annulation (le `ready` a `notified_ready_at`).
  evidence: Constats revue (Blind/Edge/Verif) sur 11.2. Mutualiser avec le defer réconciliation/audit de 11.1 : un webhook de réconciliation + une colonne `notified_cancelled_at` (migration) couvriraient les deux. Non bloquant.

- source_spec: `_bmad-output/implementation-artifacts/spec-f2-reconciliation-webhook-refunds.md`
  summary: La réconciliation webhook (F2) marque `refunded=true` sur un booléen sans vérifier que le refund couvre le TOTAL de la commande : un remboursement PARTIEL (émis manuellement depuis le dashboard Stripe, ou un futur flux partiel) marquerait la commande « entièrement remboursée ». Notre flux n'émet que des refunds totaux, donc inerte aujourd'hui.
  evidence: Constats revue F2 (Blind/Edge). À traiter si un flux de remboursement partiel est introduit : comparer `refund.amount` au total commande, ou ajouter une colonne `refunded_amount_cents`. Ask-First (hors périmètre F2).

- source_spec: `_bmad-output/implementation-artifacts/spec-f2-reconciliation-webhook-refunds.md`
  summary: Pas de déduplication d'événements au niveau Stripe event.id (pas de table `processed_events`). L'idempotence repose sur les filtres par chemin (`refunded=false` en confirmation, `stripe_refund_id`+`refunded=true` en révocation) — suffisant pour ces events, mais une infra de dédup générale bénéficierait à tous les handlers du webhook. Également : sur un `succeeded` à 0 ligne on ne distingue pas « déjà réconcilié » de « commande introuvable » (nécessiterait une lecture préalable) pour une alerte plus fine.
  evidence: Constats revue F2 (les 3 relecteurs). Améliorations d'observabilité/robustesse non bloquantes ; l'idempotence par filtres couvre le risque argent immédiat.

- source_spec: `_bmad-output/implementation-artifacts/spec-tolerant-supabase-errors-wheel.md`
  summary: "Story 2 du durcissement « erreurs Supabase avalées » : appliquer le helper `isMissingColumnError` aux ~16 autres sites recensés (audit) qui gobent encore `{ error }`. Par risque décroissant : `app/api/onboarding/route.ts` (order_tracking + insert referral_blocks + updates non vérifiés phone/referred_by/affiliate_id), `app/api/dashboard/orders/route.ts` (notified_ready_at), `app/api/billing/connect/route.ts` (clear stripe acct), `app/api/order/route.ts` (stripe_session_id + status cancelled), `app/api/dashboard/push/route.ts` (delete), `app/api/unsubscribe/route.ts` (2 sites, RGPD), `app/api/cron/daily/route.ts`, `app/api/billing/webhook/route.ts` (4 sites). Convertir aussi les replis message-regex `/decor_emojis/` (wheel upsert principal) et `admin/business/[id]/theme` vers le code."
  evidence: Audit exhaustif (Story 1). Pour webhook/cron : le fix est `reportError` SANS 500 (ils doivent rester 200/continuer by-design), contrairement aux routes dashboard où un 500 clair est correct. Le helper `lib/db-errors.ts` est déjà en place et testé.

- source_spec: `_bmad-output/implementation-artifacts/spec-rgpd-consent-audit-nonce.md`
  summary: "Durcissements RGPD reportés (revue) : (1) `consent_events.business_id` en `on delete cascade` → supprimer un commerce efface son journal de consentement (arbitrer rétention vs minimisation) ; (2) aucune application « append-only » réelle (RLS sans policy, mais service_role bypass → UPDATE/DELETE possibles côté serveur) ; (3) la désinscription des `leads` (canal marketing non-fidélité) n'est PAS journalisée dans consent_events ; (4) `meta jsonb` non renseigné (pas d'IP/User-Agent/exp capturés comme preuve de contexte — Ask-First) ; (5) la route `app/api/unsubscribe` mute encore sur GET (prefetch/scanner) au lieu du schéma GET-page/POST-écrit adopté pour le ré-abonnement — l'idempotence `.is(unsubscribed_at,null)` limite désormais la casse (pas de re-timestamp, pas de doublon d'audit) mais un refactor GET→POST reste plus propre."
  evidence: Constats revue (Blind/Edge) sur la story RGPD. Non bloquants : le cœur (audit horodaté du ré-abonnement + désinscription fidélité, lien à usage unique, best-effort) est livré et testé. À planifier selon les besoins de conformité/rétention.

- source_spec: `_bmad-output/implementation-artifacts/spec-tolerant-supabase-errors-sweep.md`
  summary: "Story 3 du durcissement « erreurs Supabase avalées » (reste après le sweep push/onboarding/connect) : les sites plus délicats — `app/api/order/route.ts` (stripe_session_id, status cancelled — chemin client/commande), `app/api/dashboard/orders/route.ts` (notified_ready_at, cosmétique), `app/api/billing/webhook/route.ts` (4 sites) et `app/api/cron/daily/route.ts` : pour webhook/cron le fix est reportError SANS 500 (ils doivent rester 200 / continuer by-design). Convertir aussi les replis message-regex `/decor_emojis/` (wheel upsert principal) et `admin/business/[id]/theme` (theme_locked/decor_emojis) vers `isMissingColumnError`. Enfin les updates non vérifiés d'onboarding (phone, referred_by, affiliate_id — Shape B bare-await)."
  evidence: Découpage assumé (Story 2 re-scopée aux 3 routes commerçant les plus sûres). Le helper isMissingColumnError existe déjà. Chaque site restant demande un jugement (500 vs reportError-only) — à traiter avec soin, pas en conversion aveugle.

- source_spec: `_bmad-output/implementation-artifacts/spec-wheel-editor-server-remnant.md`
  summary: "RÉSOLU (partiellement) : la réconciliation de l'éditeur de roue avec trigger_actions était déjà livrée (spec-editor-reconcile-trigger-actions.md) — garde noChannel, toggle Instagram legacy et avertissement « au moins un canal » retirés ; jeu déjà exclusivement sur trigger_actions (double source de vérité résolue) ; toggle avis relabellé neutre (9.3). Cette story a nettoyé le dernier morceau : le remnant serveur qui forçait instagram_enabled/review_enabled à true. RESTENT reportés (non traités ici) : backfill trigger_actions depuis anciens instagram_enabled=false ; gating loyalty sur loyalty_enabled ; FAQ obsolète app/dashboard/aide/page.tsx."
  evidence: Audit de cette story. Les entrées 9.2/9.3/éditeur relatives au garde noChannel et aux deux sources de vérité Instagram sont désormais obsolètes (résolues). La colonne instagram_enabled (0 lecteur fonctionnel) est conservée sans migration.

- source_spec: `_bmad-output/implementation-artifacts/spec-tolerant-supabase-errors-story3.md`
  summary: "Durcissement « erreurs Supabase avalées » — TERMINÉ pour les writes silencieux (Stories 1 wheel, 2 push/onboarding/connect, 3 order/orders/webhook/cron). Restent seulement des NON-writes / cas cosmétiques : convertir les replis message-regex /decor_emojis/ (wheel upsert principal) et admin/business/[id]/theme (theme_locked/decor_emojis) vers isMissingColumnError (déjà Shape B — surfacent déjà, pas de silence) ; les bare-awaits non vérifiés d'onboarding (phone ~l.89, referred_by ~l.122, affiliate_id ~l.145 — écritures secondaires best-effort de l'inscription)."
  evidence: Story 3 close les blocs try/catch qui gobaient un { error }. Le reste est cosmétique/robustesse fine, non bloquant. Le helper isMissingColumnError est en place et réutilisable.

- source_spec: `supabase/migrations/0049_consent_events_immutable.sql`
  summary: "RÉSOLU (partiel) rétention/append-only RGPD : ajout d'un trigger anti-UPDATE sur consent_events (journal d'audit infalsifiable, Art. 7). Choix délibéré : DELETE laissé POSSIBLE (droit à l'oubli Art. 17 + on delete cascade = minimisation, pas d'e-mails orphelins) ; on delte cascade CONSERVÉ (cohérent avec loyalty_cards qui cascade déjà). RESTE optionnel (décision produit, non urgent) : purge automatique par TTL (ex. 3 ans) via le cron quotidien pour la limitation de conservation (Art. 5) — à faire quand le volume le justifiera."
  evidence: Recommandation validée par l'utilisateur. Migration 0049 à appliquer manuellement en prod. L'app ne fait que des insert sur consent_events (vérifié) → le trigger anti-UPDATE ne casse aucun flux.
