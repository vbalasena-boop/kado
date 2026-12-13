---
title: 'Mises à jour de sécurité (zod, Next.js)'
type: 'chore'
created: '2026-12-11'
status: 'ready-for-dev'
context: []
---

**Agent :** codex
**Niveau :** complexe
**Priorité :** normale

## Objectif
`npm audit --omit=dev` : 4 vulnérabilités dont 1 haute (zod <4.6.6, mémoire) ; le build alerte aussi sur Next.js 16.4.2.

## Critères vérifiables
- [ ] `npm audit --omit=dev` ne remonte plus de vulnérabilité haute.
- [ ] Next.js mis à jour vers la dernière version corrigée du même majeur (16.x) ; zod migré en 4.x si les schémas s'adaptent, sinon documenter le blocage dans « Reprise ».
- [ ] Ne pas modifier le lockfile autrement que par les mises à jour (garder les champs `libc`).
- [ ] `npm run build` passe sans alerte de sécurité ; E2E des parcours paiement/connexion OK.
- [ ] `scripts/relais/verifier.sh` OK.

## Fichiers
`package.json`, `package-lock.json`, usages de `zod` (`grep -rn "from \"zod\"" app lib`).

## Reprise
Fait : audit relevé. Reste : mises à jour + corrections de types. Prochaine commande : `npm audit --omit=dev`.
