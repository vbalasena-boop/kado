---
title: 'Prospection : ne plus enregistrer de faux comptes Instagram'
type: 'bugfix'
created: '2026-12-14'
status: 'ready-for-dev'
context: []
---

**Agent :** codex
**Niveau :** moyen
**Priorité :** haute

## Objectif

L'outil de recherche de prospects enregistre de faux identifiants Instagram : `rsrc.php` (fichier statique Instagram), `popular`, un compte de mairie pour « Marché d'à Côté », un hôtel (`trianonpalaceversailles`) pour le restaurant « La Veranda », etc. Cause : on prend le PREMIER lien instagram.com des résultats (`lib/prospection/enrich-serper.ts` `instagramHandleFromResults`, `lib/prospection/enrich.ts` `extractInstagram`) sans vérifier que le compte correspond au commerce.

## Critères vérifiables

1. `isJunkHandle` (lib/prospection/enrich.ts) rejette aussi : handles contenant une extension de fichier (`.php`, `.js`, `.css`, `.png`, `.jpg`…), et les chemins réservés Instagram supplémentaires (`popular`, `explore`, `accounts`, `directory`, `about`, `legal`, `developer`, `static`, `direct`, `reel`, `p`, `tv`, `web`, `privacy`, `help`) — garder la liste existante `RESERVED_HANDLES`.
2. Nouvelle fonction pure exportée `handleMatchesBusiness(businessName: string, handle: string): boolean` (nouveau fichier `lib/prospection/handle-match.ts`) : normalise (minuscules, sans accents, sans ponctuation, retire mots vides : restaurant, bar, cafe, le, la, les, l, de, du, des, et, chez, hotel, pub, brasserie, creperie, boutique, ville de…) ; vrai si au moins un mot significatif (≥ 4 lettres) du nom est contenu dans le handle normalisé (ou l'inverse), faux sinon ; faux aussi si le handle contient `mairie`, `ville`, `association`, `officiel` seuls sans mot du nom. Exemples attendus : (« Bonnie », « bonnieversailles ») vrai ; (« La Flottille », « laflottilleversailles ») vrai ; (« Boisvers », « vous.restaurant ») faux ; (« Marché d'à Côté », « villeduchesnayrocquencourt ») faux ; (« La Veranda », « trianonpalaceversailles ») faux ; (« La Guinguette de Versailles », « rsrc.php ») faux.
3. `instagramHandleFromResults(results, businessName?)` : `SearchResult` gagne `title?` et `snippet?` ; avec `businessName`, ne retient que le premier lien dont le handle satisfait `handleMatchesBusiness` (sinon null). Sans `businessName`, comportement actuel (compatibilité). L'appelant dans `enrich-serper.ts` (recherche « nom ville instagram ») passe le nom du commerce.
4. `extractInstagram` pour les sites web de commerces garde son comportement (le lien vient du site du commerce, donc fiable) mais passe par le `isJunkHandle` renforcé.
5. `app/api/admin/prospection/revalidate/route.ts` : en plus de `isJunkHandle`, marquer comme mauvais un handle qui ne passe pas `handleMatchesBusiness` avec le nom du prospect (le comportement existant de nettoyage de cette route est conservé ; elle met le handle à null comme aujourd'hui).
6. Tests unitaires dans `tests/prospection-handle-match.test.ts` (les 6 exemples ci-dessus + `isJunkHandle('rsrc.php')`, `isJunkHandle('popular')`) et mise à jour des tests existants `prospection-enrich-serper.test.ts` / `prospection-enrich.test.ts` si nécessaire.
7. Aucune migration SQL, aucune modification de données en base.

## Fichiers autorisés (liste fermée)

`lib/prospection/enrich.ts`, `lib/prospection/enrich-serper.ts`, `lib/prospection/handle-match.ts` (nouveau), `app/api/admin/prospection/revalidate/route.ts`, `tests/prospection-*.test.ts`. Interdit : migrations, envoi de messages, autres modules.

Ne pas lancer `verifier.sh` (bac à sable) : `npx tsc --noEmit` + `npx eslint` + tests ciblés ; Claude lance `verifier.sh`.

## Reprise

Fait : filtre des chemins/fichiers Instagram, correspondance nom/handle, recherche Serper et nettoyage des prospects adaptés ; 30 tests ciblés, TypeScript et ESLint passent.
Reste : Claude lance les E2E et le vérificateur dans un environnement où `node_modules` est inscriptible ; ici `bash scripts/relais/verifier.sh` échoue dès `npm test` (EPERM dans `node_modules/.vite-temp`). Aucune base réelle ni navigateur utilisé.
Prochaine commande : `bash scripts/relais/verifier.sh`.
