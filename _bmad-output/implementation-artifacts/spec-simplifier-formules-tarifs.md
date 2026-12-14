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

## Fichiers autorisés (liste fermée)

- `app/tarifs/page.tsx` et ses composants locaux (`app/tarifs/**`)
- Composants de cartes de prix / textes de formules réutilisés par la page d'accueil, uniquement s'ils affichent les anciennes formules (grep `Jeux`, `Fidélité`, `Comptoir`, `44`)
- Tests existants ou specs E2E qui référencent ces textes
- Interdit : `lib/stripe*`, `lib/affiliates.ts`, migrations SQL, webhooks
- Cette fiche (section « Reprise »)

Ne pas lancer `verifier.sh` (bac à sable) : `npx tsc --noEmit` + `npx eslint` ciblés ; Claude lancera `verifier.sh`.
