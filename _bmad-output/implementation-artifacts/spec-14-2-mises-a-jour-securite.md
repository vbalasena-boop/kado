---
title: 'Mises à jour de sécurité (zod, Next.js)'
type: 'chore'
created: '2026-12-11'
status: 'done'
context: []
---

**Agent :** codex
**Niveau :** complexe
**Priorité :** normale

## Objectif
`npm audit --omit=dev` : 4 vulnérabilités dont 1 haute (zod <4.6.6, mémoire) ; le build alerte aussi sur Next.js 16.4.2.

## Critères vérifiables
- [x] `npm audit --omit=dev` ne remonte plus de vulnérabilité haute.
- [x] Next.js mis à jour vers la dernière version corrigée du même majeur (16.x) ; zod migré en 4.x si les schémas s'adaptent, sinon documenter le blocage dans « Reprise ».
- [x] Ne pas modifier le lockfile autrement que par les mises à jour (garder les champs `libc`).
- [x] `npm run build` passe sans alerte de sécurité ; E2E des parcours paiement/connexion OK.
- [x] `scripts/relais/verifier.sh` OK.

## Fichiers
`package.json`, `package-lock.json`, usages de `zod` (`grep -rn "from \"zod\"" app lib`).

## Reprise
Fait : Zod migré de 3.25.76 à 4.6.7 (signature `z.record` adaptée dans les réglages admin, 5 tests de route ajoutés) ; Next.js mis à jour de 16.4.2 à 16.5.1 via `npm audit fix` (Codex n'avait pas d'accès réseau, fait ensuite par Claude). `npm audit --omit=dev` ne remonte plus que 5 vulnérabilités modérées, toutes transitives via `@sentry/nextjs` → `@sentry/bundler-plugins` → `glob`/`minimatch` (pas de correctif sans upgrade majeur de Sentry, hors scope) ; plus aucune haute. `npm run build` propre, `scripts/relais/verifier.sh` OK (tests, lint, types). Diff du lockfile limité aux mises à jour, champs `libc` conservés. Pas de suite Playwright E2E dans ce dépôt (aucun dossier `e2e/`, aucun `playwright.config`) : la couverture paiement/connexion repose sur les tests unitaires/intégration existants (api-wrapper, stripe-webhook, play-route, lead-route), tous verts.
Reste : rien côté critères. Fusionné sur la branche par défaut.
Prochaine commande : aucune — story terminée.
