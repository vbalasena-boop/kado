---
title: 'Migrer les 5 crons Vercel (legacy, arrêtés depuis le 2026-11-13) vers Vercel Schedules'
type: 'chore'
created: '2026-12-14'
status: 'ready-for-dev'
context: []
---

**Agent :** codex
**Niveau :** complexe
**Priorité :** haute

## Objectif

Les 5 crons de `vercel.json` (daily, email, health, keepalive, prospection) n'ont plus aucune invocation (Vercel les marque « Legacy / deprecated », onglet Schedules vide). Les relancer via Vercel Schedules.

## Critères vérifiables

- Lire la doc Vercel Schedules à jour (context7 / docs Vercel) avant de coder ; choisir la méthode supportée en plan Hobby.
- Chaque route `/api/cron/*` reste protégée par le secret existant (403 sans secret).
- Ordre d'activation : keepalive, health, prospection, puis email, puis daily en dernier. **Ne jamais déclencher `daily` ou `email` à la main** : rattrapage d'e-mails envoyés à de vrais clients.
- Après activation : `system_state.cron_daily_last_run` / `health_last_run` redeviennent frais (< 26 h), `lib/health.ts` repasse au vert.
- `scripts/relais/verifier.sh` OK.

## Reprise

Fait : fiche absente du worktree, recopiée depuis le dépôt principal ; seule cette section modifiée. Documentation officielle consultée le 2026-12-14 : https://vercel.com/docs/schedules/migrate-from-cron-jobs et https://vercel.com/docs/schedules/configuration. Migration des 5 entrées vers `schedules` nommés, GET explicite, horaires UTC et CRON_SECRET conservés ; compatible Hobby (5 schedules quotidiens, jitter imposé de 15 minutes). Auth daily/email/prospection alignée sur 403. Contrôles Node isolés (routes transpilées, dépendances simulées) : 5 configurations et 30 cas de refus sans appel externe OK ; `npx tsc --noEmit --incremental false`, ESLint des 3 routes et `git diff --check` OK. Aucun fichier de test existant modifié.
Reste : `bash scripts/relais/verifier.sh` lancé conformément à la demande directe, bloqué dès `npm test` par EPERM sur `node_modules/.vite-temp` (aucun test Vitest exécuté). Claude doit relancer la vérification complète et les E2E ; build non lancé. Activation production et fraîcheur de `cron_daily_last_run` / `health_last_run` < 26 h, puis santé verte, non vérifiées : aucun navigateur, aucune base réelle, aucun déploiement, aucun appel HTTP aux crons, ni commit ni push. Les essais locaux couvrent uniquement le refus d'authentification, pas le traitement métier.
Prochaine commande : `bash scripts/relais/verifier.sh` hors bac à sable pour Claude. Pour la production, ne pas déployer directement les cinq schedules ensemble : l'ordre des clés JSON ne garantit pas l'ordre d'activation. Faire des déploiements successifs en introduisant keepalive, puis health, puis prospection, puis email, puis daily ; retirer chaque cron legacy lors de l'introduction de son schedule, contrôler l'historique à chaque étape et conserver les horaires. La configuration livrée est l'état final. Ne jamais invoquer daily/email à la main ; attendre leurs exécutions planifiées avant de vérifier les horodatages et `lib/health.ts` (lecture seule).

## Fichiers autorisés (liste fermée)

- `vercel.json` (et tout fichier de configuration Schedules exigé par la doc Vercel, ex. `vercel.ts`)
- `app/api/cron/*/route.ts` uniquement si la méthode HTTP/l'authentification doit être adaptée (GET + secret conservés)
- `lib/health.ts` : lecture seule
- Cette fiche (section « Reprise »)

Ne pas lancer `verifier.sh` (le bac à sable bloque `node_modules/.vite-temp`) : lancer seulement `npx tsc --noEmit` et `npx eslint` sur les fichiers modifiés ; Claude lancera `verifier.sh`.
