---
title: 'Renvoyer un vrai code 404 pour les pages inexistantes'
type: 'bug'
created: '2026-12-11'
status: 'ready-for-dev'
context: []
---

**Agent :** autopilote
**Niveau :** moyen
**Priorité :** normale

## Objectif
`/inexistant` répond HTTP 200 (page « introuvable » affichée) : mauvais pour le SEO. Doit répondre 404.

## Critères vérifiables
- [ ] `GET /inexistant` (slug commerce inconnu) → HTTP 404, page « introuvable » conservée.
- [ ] Les slugs valides (`/cafe-lumiere`) répondent toujours 200 ; aucune route existante cassée.
- [ ] Test (vitest ou spec E2E) couvrant le 404.
- [ ] `scripts/relais/verifier.sh` OK.

## Fichiers
`app/[slug]/page.tsx` (appeler `notFound()` quand le commerce n'existe pas, y compris en `generateMetadata`), `app/not-found.tsx`, `proxy.ts` (vérifier qu'il ne réécrit pas en 200).

## Reprise
Fait : diagnostic (200 constaté en build prod). Reste : correctif + test. Prochaine commande : `npm run build && npx next start` puis `curl -I /inexistant`.
