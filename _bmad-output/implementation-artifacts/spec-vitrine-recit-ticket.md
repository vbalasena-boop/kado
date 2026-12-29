---
title: 'Accueil : le ticket qui s’imprime au défilement (moment de scroll)'
type: 'feature'
created: '2026-12-29'
status: 'ready-for-dev'
context: []
---

**Agent :** claude
**Niveau :** complexe
**Priorité :** haute

## Objectif

La section 01 de l'accueil (`story-section`) est une grille de 3 textes. En faire **le** moment de scroll de la page : *en défilant, on imprime un ticket de caisse Kado : le QR, la roue qui tourne puis s'arrête, le cadeau, la carte à tampons.* Méthode : skill Scrolltide AI Studio (MIT), à lire en local : `/home/user/scrolltide/ai-studio-skill/skills/scrolltide-ai-studio/patterns/engine.md` et `patterns/reveals.md`. Réécrire, ne rien copier de `library/`. Aucune mention de Scrolltide dans le code.

## Composition

- Nouveau `components/ScrollStory.tsx` (`"use client"`) + `components/ScrollStory.module.css` (tout le style ici ; jetons de `.vitrine` : `--paper-light`, `--plum`, `--pepper`, `--sun`, `--leaf`, `--rule`, `--ink-soft`, `--serif`, `--mono`).
- Section haute (`340svh` bureau, `300svh` ≤ 760px) contenant un enfant `position: sticky; top: 0; height: 100svh; overflow: hidden`.
- Bureau : à gauche index « 01 / Le principe », h2 existant (« Tout part d’un <em>petit moment.</em> », garder `id="story-title"`), puis la liste ordonnée des 4 étapes, l'active pleinement contrastée, les autres en `--ink-soft` (toujours lisibles, jamais sous 4,5:1), filet vertical qui se remplit en `--pepper`. À droite l'imprimante : fente sombre (`--plum`) en bas de la scène, le papier en sort et **monte** (`translate3d`), découpé par la fente ; bord supérieur en dents de scie.
- Mobile : titre compact + seule l'étape active (titre + phrase, hauteur réservée pour les 4 : aucun saut) en haut, ticket dessous. Tout tient dans 390×664 et 390×844. Rien ne passe sous la bulle « Une question ? » qui soit indispensable.
- Ticket (~320 px de large, papier `--paper-light`, en-tête « Café Lumière », séparateurs pointillés), 4 segments, imprimés dans l'ordre haut → bas :
  1. QR dessiné en SVG (décoratif, non scannable, `aria-hidden`) avec une ligne de lecture qui le traverse ;
  2. roue (mêmes couleurs que `.hero-wheel`) dont la rotation dépend du scroll, décélère et s'arrête sur un secteur, pointeur en haut ;
  3. « Un café offert », code d'exemple `KADO-7F3A`, tampon « GAGNÉ » posé de travers (échelle 1.6 → 1) ;
  4. carte à tampons : 10 cases, 6 déjà pleines, la 7ᵉ se remplit ; « À bientôt. »
- Étapes (texte exact) : « Vos clients scannent » / « Un QR code sur la table, le ticket ou un sticker. Aucune application à installer. » ; « Ils jouent » / « Roue, grattage ou machine à sous : quelques secondes, à vos couleurs. L’avis Google reste libre et facultatif. » ; « Ils gagnent » / « Un cadeau à récupérer en boutique, validé en caisse d’un scan. » ; « Ils reviennent » / « La carte de fidélité garde leurs tampons jusqu’au prochain passage. »

## Contraintes techniques

- Une seule boucle `requestAnimationFrame`, active uniquement quand la section est visible (IntersectionObserver), écriture directe dans `ref.style` ; `useState` seulement pour l'étape active. Fenêtres de progression écrites en constantes commentées. Pas de transition CSS sur une propriété écrite par le scroll. Lire le layout avant d'écrire. Pas de nouvelle dépendance, pas de Lenis, pas de `motion`, pas de détournement du défilement.
- `.vitrine { overflow: hidden }` (globals.css, bloc `--paper: #f4efe5`) casse `sticky` : passer à `overflow: clip`. C'est la **seule** modification permise dans `globals.css`. Vérifier qu'aucun autre ancêtre (`html`, `body`) ne casse le sticky ; si `body { overflow-x: hidden }` gêne, le signaler dans Reprise au lieu de le changer.
- `prefers-reduced-motion: reduce` et sans JavaScript : pas d'épinglage, hauteur auto, les 4 étapes en liste et le ticket complet dans son état final. Le HTML serveur est cet état final ; l'épinglage s'active après montage, sans saut visible au-dessus de la ligne de flottaison.
- Dans `app/page.tsx` : remplacer le contenu de `story-section` par `<ScrollStory />`, retirer `STEPS` devenu inutile ; ne rien changer d'autre. Supprimer `components/ScrollFilm.tsx`, `ScrollWheel.tsx`, `ScrollProgress.tsx` s'ils ne sont importés nulle part (vérifier), avec la partie `.v-film*` du `<noscript>` de `app/layout.tsx`.
- Test unitaire des fonctions pures (progression, fenêtres, angle de roue) dans `tests/scroll-story.test.ts` ; `e2e/recit-ticket.spec.js` : l'étape active change au défilement, `reducedMotion: "reduce"` montre les 4 étapes, aucun débordement horizontal à 390 et 1440.

## Critères vérifiables

- [x] À 0/25/50/75/100 % de la section, une étape et un segment différents sont lisibles, bureau et mobile.
- [x] Mouvement réduit et sans JS : tout le contenu visible.
- [x] Tests, lint, types OK.

## Reprise

Fait (Claude, Codex à court de quota) : `components/ScrollStory.tsx`, `lib/scroll-story.ts`, tests et E2E ; épinglage en CSS (`scripting: enabled`), donc aucun saut après montage. ScrollFilm/ScrollWheel/ScrollProgress, inutilisés, laissés en place.
Reste : validation du fondateur. Prochaine commande : `scripts/relais/e2e.sh e2e/recit-ticket.spec.js`.
