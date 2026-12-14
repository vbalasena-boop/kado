---
title: 'Commissions vendeurs sécurisées : délai de sécurité + annulation si remboursement/litige'
type: 'feature'
created: '2026-12-14'
status: 'ready-for-dev'
context: []
---

**Agent :** codex
**Niveau :** complexe
**Priorité :** haute

## Objectif

Le fondateur ne veut jamais avancer d'argent ni en perdre. Aujourd'hui une commission (table `affiliate_commissions`, statut `due`/`paid`) est créée au 1er paiement et devient « exigible » 30 jours après (≈ 2e prélèvement) si le client est actif. Risque : remboursement ou litige après le versement. **Montants inchangés** (roue 2000, fidelite 2000, complet 4500 centimes ; essentiel = fidelite).

## Critères vérifiables

1. **Délai de sécurité** : une commission n'est exigible que 60 jours après sa création (= 30 jours après le 2e prélèvement), client toujours `active`/`trial`. Centraliser dans `lib/affiliates.ts` une constante exportée (ex. `COMMISSION_HOLD_DAYS = 60`) et l'utiliser PARTOUT où `THIRTY_DAYS` sert à l'exigibilité : `lib/affiliates.ts`, `app/admin/vendeurs/page.tsx`, `app/api/admin/affiliates/route.ts` (supprimer les copies locales de 30 j).
2. **Annulation automatique** : dans `app/api/billing/webhook/route.ts`, sur `charge.refunded` (remboursement TOTAL d'une facture d'abonnement) et sur `charge.dispute.created` (litige), retrouver le business via `stripe_customer_id`, passer sa commission `status = 'due'` à `canceled` (ne JAMAIS toucher une commission `paid`). Sans casser la logique existante de `charge.refunded` (parrainage) : ajouter, ne pas remplacer. Idempotent (rejouer l'événement ne change rien). Les stats existantes ignorent déjà `canceled`.
3. **Commission déjà versée** (`paid`) puis remboursement/litige : ne rien modifier mais envoyer l'e-mail d'alerte admin existant (réutiliser le mécanisme d'alerte déjà présent dans le handler `charge.refunded`) indiquant vendeur, client, montant à récupérer.
4. **Texte vendeurs** : page publique `/vendeur` (et `app/vendeur/[key]/StatsView.tsx`) + e-mail « commission validée » du webhook : indiquer que la commission est versée environ 30 jours après le 2e paiement du client, et annulée en cas de remboursement ou litige. Mettre à jour le libellé « ≈ 2e prélèvement » côté admin (`VendeursClient.tsx`) en conséquence.
5. Tests unitaires : exigibilité à 59 j (non) / 61 j (oui), annulation sur remboursement total, pas d'annulation sur remboursement partiel ni sur commission `paid`, idempotence.
6. Aucune migration SQL (le statut texte accepte déjà `canceled`).

## Fichiers autorisés (liste fermée)

`lib/affiliates.ts`, `app/admin/vendeurs/page.tsx`, `app/admin/vendeurs/VendeursClient.tsx`, `app/api/admin/affiliates/route.ts`, `app/api/billing/webhook/route.ts`, `app/vendeur/**`, tests liés (`tests/**`). Interdit : migrations SQL, montants de commissions, `lib/stripe*`, plans/prix.

Ne pas lancer `verifier.sh` (bac à sable) : `npx tsc --noEmit` + `npx eslint` + tests ciblés ; Claude lancera `verifier.sh`.

## Reprise

Fait : délai partagé de 60 jours, annulation conditionnelle des commissions dues sur remboursement total d’abonnement/litige, alerte admin pour les commissions payées, textes actualisés et 9 nouveaux tests ajoutés. TypeScript OK ; ESLint ciblé OK (4 avertissements préexistants) ; diff vérifié. Aucun commit/push, navigateur, base réelle, build ou E2E.
Reste : exécuter les tests hors sandbox et faire la relecture Claude. Vitest standard et verifier.sh bloqués par EPERM dans node_modules/.vite-temp ; essai natif bloqué par __dirname dans vitest.config.mts (arrêt après deux essais ciblés). tests/affiliates.test.ts conservé intact : son attente d’exigibilité à 35 jours est incompatible avec le nouveau délai et doit être adaptée par Claude. Les rejeux ne modifient pas les commissions annulées/payées ; une alerte paid peut être renvoyée à chaque rejeu (pas de journal de déduplication ajouté).
Prochaine commande : npx vitest run tests/commissions-vendeurs-securisees.test.ts tests/stripe-webhook.test.ts tests/affiliates.test.ts, puis bash scripts/relais/verifier.sh après adaptation du test historique ; Claude lancera les E2E.
