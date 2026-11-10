Dépend de : aucun
Fichiers autorisés : app/dashboard/orders/OrdersClient.tsx

1. OBJECTIF
   Supprimer deux commentaires `// eslint-disable-next-line react-hooks/exhaustive-deps` devenus inutiles (ESLint signale « Unused eslint-disable directive »).

2. FICHIERS CONCERNÉS
   - app/dashboard/orders/OrdersClient.tsx

3. NOMS EXACTS
   - Ligne ~635, juste avant `}, [alertsOn]);`
   - Ligne ~750, juste avant `}, [nowMs, orders, alertsOn]);`
   (retrouver par grep : `grep -n "eslint-disable-next-line react-hooks/exhaustive-deps" app/dashboard/orders/OrdersClient.tsx`; ne supprimer que ces deux-là, les autres directives du fichier sont utiles.)

4. COMPORTEMENT ATTENDU
   - Seules ces deux lignes de commentaire disparaissent. Aucune autre modification, aucun reformatage.
   - Le code exécuté reste strictement identique.

6. TESTS À AJOUTER
   - Aucun (suppression de commentaires).

7. VÉRIFICATIONS AVANT DE RENDRE
   - `npx eslint app/dashboard/orders/OrdersClient.tsx` ne doit plus afficher « Unused eslint-disable directive ».
   - `npx tsc --noEmit`
   - Dire explicitement ce qui n'a PAS pu être exécuté.

8. FICHIERS AUTORISÉS
   - app/dashboard/orders/OrdersClient.tsx uniquement. Ne toucher à rien d'autre.
