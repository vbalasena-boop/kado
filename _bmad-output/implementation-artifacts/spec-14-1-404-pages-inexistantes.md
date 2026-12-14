---
title: 'Renvoyer un vrai code 404 pour les pages inexistantes'
type: 'bug'
created: '2026-12-11'
status: 'done'
context: []
---

**Agent :** codex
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
Fait : correctif `notFound()` posé sur `app/[slug]/page.tsx`, `app/[slug]/suivi/page.tsx` et `app/[slug]/suivi/[code]/page.tsx` ; build, tsc et 727 tests OK ; fusionné (PR #223). Reste : rien côté code — reconfirmer `GET /inexistant` → 404 sur kado-app.fr après déploiement. Prochaine commande : `curl -I https://kado-app.fr/inexistant`.
