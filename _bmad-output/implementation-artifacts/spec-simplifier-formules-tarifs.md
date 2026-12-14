---
title: 'Simplifier la page Tarifs : de 4 formules à 2 (Essentiel 19 €, Complet 44 €)'
type: 'feature'
created: '2026-12-14'
status: 'ready-for-dev'
context: []
---

**Agent :** codex
**Niveau :** complexe
**Priorité :** normale

## Objectif

Trop de choix freine l'achat (Jeux 19 €, Fidélité 19 €, Comptoir 19 €, Complet 44 € + options +15 € / +12 €). Proposer « Essentiel » 19 € (jeux + fidélité) et « Complet » 44 € (+ commande en ligne et bipeur). **Décisions (fondateur a validé le principe 2 formules ; défauts retenus, à ne pas élargir)** : abonnés existants conservés tels quels (grandfathering, aucun changement de facturation) ; Comptoir reste souscriptible en option mais n'est plus une carte principale ; commissions vendeurs inchangées.

## Critères vérifiables

- `app/tarifs/page.tsx` affiche 2 formules ; les mentions non prouvées (« meilleur rapport qualité/prix », « 55 à 80 € ailleurs ») sont retirées ou sourcées.
- Aucun plan Stripe existant supprimé ; mapping ancien plan → nouvelle formule documenté ; paiements existants intacts.
- Commissions vendeurs et parcours d'inscription cohérents avec les nouvelles formules ; tests + E2E à jour ; `verifier.sh` OK.

## Reprise

Fait : fiche absente du worktree, recopiée depuis le dépôt principal ; retrait des deux affirmations non prouvées dans app/tarifs/page.tsx. Aucun changement de plans, paiements ou commissions. TypeScript sans diagnostic, ESLint ciblé OK (28 avertissements), git diff --check OK ; aucun commit/push.
Reste : passage à deux formules bloqué par la liste fermée : lib/auth.ts réserve jeux + fidélité à complet ; app/api/billing/checkout/route.ts et app/dashboard/billing/BillingClient.tsx ne connaissent que roue/fidelite/complet/comptoir. Mapping actuel conservé : roue → Jeux 19 €, fidelite → Fidélité 19 €, complet → Complet 44 €, comptoir → Comptoir 19 € ; aucune correspondance existante vers Essentiel 19 €. Il faut un brief élargi pour créer cette offre sans modifier les abonnés existants. Tests ciblés bloqués par EPERM node_modules/.vite-temp ; essai configLoader runner bloqué par __dirname absent ; verifier.sh lancé, échoue dès npm test avec le même EPERM. Antigravity gemini-3.8-flash-low tenté mais démarrage interdit par le sandbox ; aucune production de ce modèle. Navigateur, base réelle, E2E et build non exécutés.
Prochaine commande : Claude élargit le brief aux droits, au parcours de souscription, à la facturation et aux tests nécessaires, puis relance les tests ciblés et bash scripts/relais/verifier.sh dans un environnement autorisé ; E2E à sa charge.

## Décision d'implémentation (brief élargi, validé par le fondateur : « Fusionne les formules »)

Ajouter une nouvelle valeur de plan `essentiel` (jeux + fidélité, 19 €/mois) SANS toucher aux plans existants `roue`, `fidelite`, `comptoir`, `complet` (abonnés existants inchangés, aucune migration SQL : pas de contrainte en base sur `plan`).
- `lib/auth.ts` : type `Plan` + droits : `essentiel` donne accès aux modules roue ET fidelite (comme `complet` pour ces deux modules), mais PAS comptoir/commande en ligne.
- `app/api/billing/checkout/route.ts` : accepter `essentiel`, prix = `process.env.STRIPE_PRICE_ESSENTIEL` ; si la variable est absente, répondre une erreur claire (pas de repli sur un autre prix).
- `app/api/billing/change-plan/route.ts`, `app/api/billing/webhook/route.ts`, `app/api/admin/business/[id]/plan/route.ts`, `app/api/onboarding/route.ts`, `lib/api.ts` : reconnaître `essentiel` partout où les plans sont listés/validés ; le webhook doit mapper le price Stripe essentiel -> plan `essentiel`.
- UI : `app/dashboard/billing/BillingClient.tsx`, `app/dashboard/layout.tsx`, `app/dashboard/page.tsx`, `app/dashboard/Onboarding.tsx`, `app/admin/AdminClient.tsx` : libellé « Essentiel » + changement de plan possible.
- `app/tarifs/page.tsx` : 2 cartes principales Essentiel 19 € / Complet 44 € ; Comptoir reste une option mentionnée ; anciennes cartes Jeux/Fidélité retirées de l'affichage public ; `app/page.tsx` si elle affiche les anciennes formules.
- Tests unitaires/E2E qui référencent ces textes ou plans mis à jour ; ajouter un test sur les droits `essentiel`.
- Interdit : `lib/affiliates.ts`, migrations SQL, suppression d'un plan existant, changement de prix existant. Commissions : `essentiel` utilise la commission « fidelite » existante si un lookup par plan est nécessaire (sans modifier les montants).
- Ne pas lancer `verifier.sh` ; `npx tsc --noEmit` + `npx eslint` ciblés + tests ciblés si possible. Claude lance `verifier.sh`.

## Fichiers autorisés (liste fermée)

`app/tarifs/**`, `app/page.tsx`, `lib/auth.ts`, `lib/api.ts`, `app/api/billing/checkout/route.ts`, `app/api/billing/change-plan/route.ts`, `app/api/billing/webhook/route.ts`, `app/api/admin/business/[id]/plan/route.ts`, `app/api/onboarding/route.ts`, `app/dashboard/billing/BillingClient.tsx`, `app/dashboard/layout.tsx`, `app/dashboard/page.tsx`, `app/dashboard/Onboarding.tsx`, `app/admin/AdminClient.tsx`, tests existants/nouveaux liés, cette fiche (« Reprise »).
