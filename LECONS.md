# Leçons (alimenté par les agents en fin de tâche)

Format : `date — sujet — ce qui a marché / piège / décision` (3 lignes max par entrée).


2026-10-21 — audit SEO vitrine — l'ancien message « avis Google » survivait dans le corps de page, le JSON-LD, le blog et /tarifs, pas dans layout/og.
2026-10-21 — piège — `publicMetadata` n'avait pas d'image og/twitter ; `lastModified: now` du sitemap changeait à chaque build. Corrigé en 13-8 (dates fixes). Un worktree `codex-session.sh` part de HEAD : commiter la fiche avant de lancer.
2026-10-21 — décision — un changement de positionnement se fait en une passe : grep « avis » dans app/, lib/blog et JSON-LD avant de clore la story métadonnées.

## 2026-12-29 beeper-virtuel
- Piège : « revoke from public » ne retire pas EXECUTE à anon/authenticated sur Supabase ; les nommer.
- Piège : chercher l’existant (grep) avant toute fiche : le « Bipeur digital » existait déjà.
- Marche : tester la RLS sur un Postgres Docker jetable avec rôles et privilèges par défaut simulés.

## 2026-12-29 vitrine (ticket défilant, lisibilité)
- Marche : épingler en CSS sous `@media (scripting: enabled)` + mouvement normal ; le HTML serveur reste l'état final, sans saut.
- Piège : un ancêtre `overflow: hidden` casse `position: sticky` (`clip` non) ; un seuil d'apparition à 20 % laisse vides les blocs plus hauts que l'écran.
- Décision : `--pepper` pour aplats et grands titres, `--pepper-text` pour textes et boutons (test de contraste automatique).

## 2026-12-29 espace commerçant connecté
- Marche : Postgres jetable + PostgREST + fausse auth locale permet de visiter `/dashboard` connecté sans toucher à la production.
- Piège : `toLocaleString` sans `timeZone` diffère entre serveur (UTC) et navigateur → erreur d'hydratation ; `display` en CSS annule l'attribut `hidden`.
- Piège : `stripe_customer_id`, `stripe_subscription_id` et `collect_email` existent en production mais dans aucune migration.

## 2026-12-29 écran de panne
- Piège : ignorer `error` d'une lecture Supabase transforme une panne en « aucune donnée » (écran de création, second commerce, suppression de compte incomplète).
- Décision : `getMyBusiness` lève `ServiceUnavailableError` ; routes commerçant → 503, espace → écran « Service momentanément indisponible ».
- Marche : supabase-js réessaie seul environ 7 s avant de rendre l'erreur ; attendre assez longtemps dans les tests.

## 2026-12-29 relecture des chantiers en attente
- Piège : Stripe a retiré `charge.invoice` ; les remboursements d'abonnement passaient inaperçus (commission, parrainage). Passer par `invoicePayments.list` avec le PaymentIntent.
- Piège : `next dev` modifie `AGENTS.md` ; le restaurer avant de committer.
- Décision : colonnes historiques de production ajoutées aux migrations, une base neuve fonctionne désormais.

## 2026-12-29 contrôle du webhook Stripe
- Marche : le contrôle de santé du site lit Stripe avec sa propre clé ; y ajouter une vérification évite de demander une clé au fondateur.
- Piège : un webhook Connect peut viser la même adresse ; ne pas additionner les événements de deux webhooks.
- Décision : le contrôle quotidien alerte si un événement indispensable n'est pas coché.

## 2026-12-29 click & collect et formule Essentiel
- Décision : Essentiel payant n'a jamais le click & collect, même si `click_collect` est resté à `true` ; l'essai garde tout.
- Piège : trois endroits lisaient `click_collect` sans passer par `hasClickCollect` ; toujours utiliser la règle de `lib/auth`.
- Marche : comparer les quatre cas (Essentiel, essai, ancienne formule, Complet) en une seule passe navigateur.

## 2026-12-29 facturation, envois et caisse
- Piège : Stripe a retiré `coupon` au profit de `discounts` ; un `as any` cachait l'erreur et le mois de parrainage n'était jamais appliqué. Pas de `as any` sur un appel Stripe.
- Piège : Supabase coupe toute lecture à 1 000 lignes, même avec `.limit(5000)` ; utiliser `fetchAllRows` (`lib/db-pages.ts`).
- Décision : la formule n'est écrite qu'au paiement (webhook), et l'identifiant d'abonnement est effacé à la résiliation pour permettre de se réabonner.

## 2026-12-29 liste des prospects
- Piège : corriger un compteur ne corrige pas la liste à côté ; vérifier les deux dans le navigateur (compteur 1 537, liste 500).
- Piège : `.in("…", ids)` avec plus de mille identifiants rend l'adresse de la requête trop longue ; lire la table par pages.
- Marche : lancer vitest sans les variables du serveur local, sinon les liens des e-mails de prospection changent.

## 2026-12-30 statistiques admin figées
- Piège : l'API Supabase refuse un `DELETE` sans `WHERE`, même dans une fonction ; l'éditeur SQL, lui, l'accepte.
- Piège : `cron_daily_last_run` à jour ne prouve pas que toutes les sections ont réussi ; regarder les erreurs.
- Marche : les journaux Supabase (`query_logs`) gardent 24 h, ceux de Vercel 1 h seulement.
