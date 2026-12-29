---
title: 'Vitrine : textes illisibles, liens bleus, alignements, sections vides'
type: 'bugfix'
created: '2026-12-29'
status: 'ready-for-dev'
context: []
---

**Agent :** claude
**Niveau :** moyen
**Priorité :** haute

## Objectif

Audit visuel du 29/12 sur kado-app.fr. Cause commune : `.vitrine` redéfinit les jetons du thème sombre pour un fond crème, mais plusieurs composants gardent des fonds `--night*` ou du texte `--gold`.

## Critères vérifiables

- [x] **Blog** (`.blog-card`, `.blog-cta`, `.blog-inline-cta`, « À lire aussi ») : titres foncés sur fond foncé, contraste 1,0. Cartes en papier clair (`--paper-light`, filet `--rule`), texte `--ink` / `--ink-soft`, catégorie lisible ; `h2`/`h3` des cartes ramenés à ~20 px (le `.vitrine h2` à 46 px les écrase) ; `h2` du corps d'article à ~26 px. `.blog-cta` peut rester en `--plum` avec texte crème.
- [x] Texte `--gold` sur crème (mot en or des h1 de `/tarifs` et `/temoignages`, `.blog-back`, `.v-setup-opt b`, `.v-setup-hl-badge`, `.v-multi-badge`) → `--pepper` pour les grands titres, teinte ≥ 4,5:1 pour les petits.
- [x] `--pepper` #e85b3d : 3,6:1 en petit texte (`.section-index`, `.v-step-n`) et 3,9:1 sous le texte des boutons `.v-btn.primary`. Ajouter un jeton `--pepper-text` (même teinte, plus sombre, ≥ 4,5:1 sur `--paper` et avec texte `#fffaf2`) et l'utiliser pour petits textes et fond de bouton ; grands titres et décors inchangés. `.hero-footnote` ≥ 4,5:1.
- [x] Liens et logo bleus par défaut du navigateur dans `.vitrine` : logo entouré d'un lien (`/blog`, `/tarifs`…) et lien « Choisir Comptoir… ». Le logo hérite de `--plum` ; les liens de texte prennent `--pepper-text`, soulignés. Règle à faible spécificité (`:where`) pour ne pas toucher boutons, cartes et navigation.
- [x] Accueil : `.section-index` est à gauche alors que les `h2` des sections 04, 06, 07, 08, 09 sont centrés. Aligner titre, index et introduction à gauche dans ces sections ; bloc concours (05) entièrement aligné à gauche. `/tarifs` : le paragraphe « Besoin du bipeur seul ? » a la même taille que les notes voisines et la même largeur que les cartes.
- [x] `.v-benefits` : sur `/tarifs` (3 éléments) la grille est bancale (2 + 1, première carte double) ; 3 colonnes égales quand il y a 3 éléments. L'accueil (9 éléments) reste régulier.
- [x] `components/Reveal.tsx` : au défilement rapide, les sections 06, 07, 08 restent **vides** (seuil 20 % d'un bloc très haut). Réécrire sans `motion` : le HTML serveur est visible ; après montage seulement, masquer si le bloc est sous l'écran ; IntersectionObserver `threshold: 0`, `rootMargin` positif en bas ; translation 20 px + opacité, 700 ms `cubic-bezier(0.16, 1, 0.3, 1)`, une seule fois ; mouvement réduit = statique. Même API.
- [x] Mobile 390 px : `.hero-ticket` recouvre le bouton « Tourner la roue » et `.hero-note-left` est coupée/illisible sur le rond violet : repositionner ou masquer. Liens du pied de page : zone tactile ≥ 24 px de haut.
- [x] Test statique de contraste sur les jetons (`tests/vitrine-contraste.test.ts`) ; `scripts/relais/verifier.sh` OK.

## Fichiers

`app/globals.css` (ajouter en **fin** de fichier un bloc unique commenté, plutôt que d'éditer partout), `components/Reveal.tsx`, `app/tarifs/page.tsx`, `app/temoignages/page.tsx`, `app/blog/**`. **Ne pas toucher** : `app/page.tsx`, `app/layout.tsx`, `components/Scroll*.tsx`, la règle `.vitrine { overflow }` (fiche `vitrine-recit-ticket`, en parallèle). Aucun texte commercial ni prix modifié.

## Reprise

Fait (Claude) : tous les critères, étendus à `/login`, `/vendeur`, `/legal/*` et 404 (« améliore tout »). Audit navigateur sur 13 pages, bureau et mobile : 0 contraste sous le seuil AA, 0 débordement.
Reste : les CGV décrivent encore les 4 anciennes formules, sans Essentiel (texte juridique, décision du fondateur). Espace commerçant connecté non vérifié à l'écran.
Prochaine commande : aucune.
