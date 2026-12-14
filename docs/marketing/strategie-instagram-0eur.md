# Stratégie Instagram Kado — 0 € de budget (BMAD : brief + plan)

> Statut : **brouillon à valider par le fondateur**. Rien n'est publié, envoyé ni activé sans accord écrit.
> Rédigé le 2026-12-13. Remplace la section « objectifs » de `instagram-30-jours.md` (le calendrier de contenu reste valable).

## 1. Point de départ (constaté, pas supposé)

| Mesure | Valeur au 13/12/2026 | Source |
|---|---|---|
| Compte `@kado_app.fr` | 1 publication, 23 abonnés, 434 suivis | profil Instagram |
| Commerçants payants | 0 (MRR 0 €) — 3 établissements, tous des démos | admin Kado |
| Essais en cours | 0 réel | admin Kado |
| File DM Instagram | 95 à envoyer, 10 envoyés, 0 réponse chiffrée | admin → File Instagram |
| Cron quotidien | **en panne depuis 731 h** (~30 jours) | admin → État du système |

Problèmes à corriger avant de pousser du trafic :
1. **Cron en panne** : les e-mails de relance d'essai et les contrôles quotidiens ne partent plus. À réparer (Claude, outil Vercel) avant le premier vrai essai.
2. **File DM** : des fiches ont un mauvais identifiant (`@rsrc.php`, `@popular`, `@vous.restaurant`) et un texte non rempli (`[ville]`). Aucun envoi tant que la file n'est pas nettoyée.
3. **Message DM obsolète** : il vend « avis Google + abonnés Instagram », alors que le positionnement actuel est « Un petit jeu. Une vraie raison de revenir. » (décision SEO du 21/10, voir `LECONS.md`). À réécrire.
4. **Ratio abonnés/suivis** (23/434) : arrêter de suivre en masse, cela dégrade la crédibilité du compte.

## 2. Objectif réaliste (à valider)

20 000 abonnés est une **vision à 18-24 mois**, pas une promesse à 90 jours : on part de 23 abonnés, sans budget, sur une cible B2B étroite (commerçants). Abonnés achetés exclus (suspension du compte).

Ce qui rapporte, c'est le nombre d'abonnements, pas celui d'abonnés. Objectifs à 90 jours :

| Palier | Cible | Pourquoi |
|---|---|---|
| Audience qualifiée | **800** abonnés (commerçants, Yvelines/Paris Ouest d'abord) | assez pour crédibiliser le compte |
| Essais gratuits démarrés | **40** | la vraie mesure de l'intérêt |
| Abonnés payants | **8** (≈ 250 €/mois) | preuve que l'offre se vend |
| 3 vrais témoignages | avec accord écrit | lève l'interdiction « pas de faux avis » honnêtement |

*Objectifs validés par le fondateur le 13/12/2026 (version « centrée ventes »).*

### Les 6 améliorations adoptées
1. **Mini-Reel personnalisé de 10 s** (« voici votre roue », nom et couleurs du commerce) joint au message.
2. **Démo à tester** : lien `kado-app.fr/cafe-lumiere` dans chaque message (« scannez et jouez 20 s »).
3. **Série « Commerce de la semaine »** (avec accord du commerce, qui repartage).
4. **5 commerces pilotes** (au lieu de 3) ; un pilote qui en recommande un autre gagne 1 mois offert.
5. **Hors Instagram** : 5 visites/semaine à Versailles et au Chesnay avec QR autocollant, groupes Facebook de commerçants, union des commerçants locale.
6. **Un lien traçable (UTM) par levier** : message, Reel, visite, groupe Facebook.

## 3. Cible et message

- **Cible** : gérants de restaurants, cafés, boulangeries, coiffeurs, fleuristes (Versailles, Le Chesnay, Yvelines, puis Paris Ouest). Déjà repérés dans la file de prospection.
- **Promesse** : « Un petit jeu. Une vraie raison de revenir. » Prix lisibles : Jeux 19 €, Fidélité 19 €, Complet 44 €, 14 jours sans carte bancaire.
- **Règles** (reprises de `instagram-30-jours.md`) : aucun chiffre de résultat inventé, aucun faux témoignage, l'avis Google reste libre et jamais lié au cadeau, vouvoiement, phrases courtes.

## 4. Les 5 leviers gratuits

1. **Reels (4/semaine)** — outil existant `docs/marketing/hyperframes/`. Sons : pistes de la bibliothèque Instagram *disponibles pour comptes professionnels* ou audio original/CapCut libre de droits ; on repère les formats et sons montants par la veille, mais on ne copie pas de musique commerciale non autorisée (risque de retrait).
2. **DM manuels ciblés (10/jour max)** — l'admin le prévoit déjà (« aucun envoi automatique »). Message court, personnalisé, une seule question. Pas d'automatisation : bannissement du compte sinon.
3. **Présence locale** — 10 commentaires utiles/jour sur les comptes de commerçants Versailles/Le Chesnay (pas de « super post 🔥 »), réponse à chaque commentaire sous 2 h.
4. **3 commerces pilotes gratuits** — offrir 1 à 3 mois (bouton « Offrir des mois » de l'admin) à 3 commerçants contre l'autorisation de les citer : donne de vrais témoignages et des Reels « en vrai ».
5. **Kado sur Kado** — un QR « suivez @kado_app.fr, tentez le tour de roue » sur les comptoirs pilotes : la démonstration est aussi un canal d'acquisition.

## 5. Agents (rôles, un pilote + 1 ou 2 experts max)

| Agent (`.claude/agents/`) | Rôle | Sortie | Valide |
|---|---|---|---|
| `kado-chef-communication` | Pilote : plan, priorités, relit tout | plan de la semaine | fondateur |
| `kado-createur-video` | Scripts, légendes, sons candidats, Reels | dossier « à valider » | fondateur |
| `kado-commercial-dm` | Messages DM, relances, suivi des réponses | file nettoyée + scripts | fondateur (envoi manuel) |
| `kado-veille-tendances` | Veille hebdo : formats, sons, concurrents | note d'1 page | — |
| `kado-analyste-croissance` | Chiffres hebdo, ce qui marche, décisions | tableau + 3 lignes `LECONS.md` | — |

Le code reste confié à Codex (selon `CLAUDE.md`) ; ces agents conseillent, rédigent et relisent.

## 6. Planning des tâches (12 semaines)

| Sem. | Tâche | Agent | Validation fondateur |
|---|---|---|---|
| 1 | Réparer le cron quotidien (Vercel) | Claude | non |
| 1 | Nettoyer la file DM (handles faux, `[ville]`) + réécrire le message | commercial-dm | **oui** avant envoi |
| 1 | Publier S1 existant (Reels et carrousels déjà prêts) | chef-communication | **oui** à chaque publication |
| 1 | Première note de veille (formats/sons/concurrents) | veille-tendances | non |
| 2 | Choisir 3 commerces pilotes, brouillon de proposition | commercial-dm | **oui** |
| 2-4 | 4 Reels/sem. + calendrier `publier-semaines-2-a-4.md` | createur-video | **oui** |
| 3 | Premiers 10 DM/jour (envoi à la main par vous, un par un) | commercial-dm | vous envoyez |
| 4 | Bilan 30 jours : abonnés, DM→réponses, essais | analyste-croissance | décision go/ajuster |
| 5-8 | Reels « chez un vrai commerçant » + témoignages signés | createur-video | **oui** |
| 5-8 | Relance des essais en cours (e-mail + DM) | commercial-dm | **oui** |
| 9-12 | Doubler ce qui marche, couper le reste | analyste-croissance | décision |
| 12 | Bilan 90 jours vs §2 | chef-communication | décision |

## 7. Ce que je ne fais pas (et pourquoi)

- Je ne demande ni ne stocke vos identifiants Instagram. J'ai lu le profil depuis votre Chrome déjà connecté, sans rien modifier.
- Aucune publication, aucun DM, aucun commentaire, aucune modification d'abonnement sans votre « oui » explicite.
- Aucune pub payante (budget 0 €), aucun achat d'abonnés, aucune automatisation d'envoi.

## 7 bis. Protéger le compte (priorité absolue)

Instagram ne publie pas ses limites exactes ; ces plafonds sont **volontairement prudents** (compte jeune, 23 abonnés) et passent avant tout objectif.

- **Jamais** d'outil d'automatisation (robot de DM, de like, de follow, d'abonnement), même « gratuit » ; jamais de scraping connecté à votre compte. Tout geste est fait à la main par vous.
- **DM à des inconnus : 5/jour les 2 premières semaines**, puis 8, puis 10 au maximum, jamais en rafale (espacer de plusieurs minutes), jamais le même texte copié-collé mot pour mot. Un destinataire qui signale « spam » compte plus que tout : on s'arrête à la première plainte.
- **Pas d'abonnement massif** : au plus 10 nouveaux suivis/jour, et on peut en retirer parmi les 434 non pertinents par petits lots.
- **Comptes connus d'abord** : préférer commenter utilement, réagir aux stories, puis écrire à ceux qui ont répondu.
- **Pas de sons ni d'images protégés** : bibliothèque Instagram pour comptes pro, ou libres de droits. Pas de concours « taguez 3 amis pour gagner ».
- **Pas de promesse trompeuse** (résultats, témoignages inventés) : c'est un motif de signalement et de retrait.
- **Rythme régulier** : 3 à 4 publications/semaine, pas de pic soudain d'activité.
- **Sécurité du compte** : double authentification activée, mot de passe jamais partagé avec moi ni avec un outil tiers, aucune connexion depuis un service non officiel.
- **Si un avertissement apparaît** (action bloquée, « activité inhabituelle ») : pause totale 48 h, aucun envoi, on me le dit, on ne contourne pas.
- Les agents ne produisent que des brouillons ; l'envoi reste manuel.

## 7 ter. Automatisation : ce qui est automatisé, ce qui ne l'est pas

Demande du fondateur : « tout automatiser ». Réponse : tout ce qui **ne touche pas Instagram directement** l'est ; ce qui touche le compte reste manuel, sinon risque de blocage (§7 bis).

| Automatisé (sans risque) | Fréquence | Sortie |
|---|---|---|
| Veille tendances, sons, concurrents | lundi matin | note dans `docs/marketing/a-valider/` |
| Rapport de chiffres (abonnés, essais, payants, cron) | lundi matin | tableau + 3 décisions |
| Brouillons de la semaine (4 Reels/carrousels, légendes) | lundi | dossier `a-valider/` |
| File de messages du jour (5 à 10, personnalisés) | chaque matin | prêts à copier |
| Rappel de publication aux horaires prévus | jours de publication | notification |

| Reste manuel ou validé par vous | Pourquoi |
|---|---|
| Envoi des messages à des inconnus, abonnements, likes, commentaires | l'automatisation = motif n°1 de suspension |
| Publication | validation à chaque fois ; programmation possible via Meta Business Suite (outil officiel gratuit) une fois le contenu approuvé |
| Réponses aux messages entrants | peuvent être assistées (réponse suggérée), envoi par vous |

## 7 quater. Revue critique BMAD (13/12/2026) — failles trouvées et corrections

Les chiffres de ce paragraphe sont des **hypothèses de travail non mesurées** : on les remplace par les vraies mesures après 2 semaines.

| # | Faille | Correction adoptée |
|---|---|---|
| 1 | Les 40 essais reposent surtout sur les DM : ≈ 500-600 DM possibles en 90 jours au rythme prudent, soit ≈ 10 à 30 essais si 5-10 % répondent et 30-50 % des échanges débouchent. Insuffisant seul. | Les 40 essais = DM (≈ 15) + visites (≈ 10) + e-mail (≈ 8) + commentaires Reels (≈ 5) + parrainage (≈ 2). Suivi par canal dès la semaine 1. |
| 2 | 8 payants sur 40 essais = 20 % de conversion, jamais mesurée. | Accompagner chaque essai (appel ou visite de 15 min la 1re semaine). Objectif plancher à 5 payants, 8 = objectif haut. |
| 3 | Aucune donnée de base : on ne sait pas combien des 10 DM déjà envoyés ont reçu une réponse. | Avant tout nouvel envoi : relever les réponses reçues sur les 10 envoyés (vous). Taux de réponse de départ = référence. |
| 4 | Le cron quotidien est en panne : les relances d'essai ne partent pas, un essai démarré se perdrait. | **Préalable bloquant** : cron réparé avant le premier vrai essai (accord production demandé). |
| 5 | Temps du fondateur non budgété : DM + visites + réponses < 2 h + validations. | Budget : ≈ 6 h/semaine max. Ordre de sacrifice si débordé : abonnés/Reels d'abord, jamais les essais en cours. |
| 6 | 800 abonnés = indicateur de vanité si non lié aux ventes. | Abonnés = indicateur secondaire. KPI n°1 : essais démarrés ; n°2 : payants. |
| 7 | Réponses automatiques par mot-clé non vérifiées sur votre compte (sources contradictoires). | Test à blanc sur un seul Reel, avec message de repli manuel ; si indisponible, retirer l'appel « Commentez ROUE ». |
| 8 | E-mail : domaine d'envoi dédié absent, réputation à construire (montée en charge sur plusieurs semaines). | E-mail utile seulement à partir de la semaine 5-6 ; démarrage à 5 mails/jour, désinscription et source de l'adresse affichées. Jamais depuis le domaine des e-mails transactionnels de Kado. |
| 9 | « Sons tendance » : la bibliothèque des comptes professionnels est plus restreinte. | À vérifier dans les réglages : un compte de type « créateur » peut donner accès à plus de sons ; à décider ensemble, sans perdre les statistiques. Dans tous les cas, sons autorisés uniquement. |
| 10 | Témoignages de pilotes gratuits : présenter comme spontané serait trompeur. | Mention obligatoire « offre pilote » ou « mois offert » dans chaque témoignage. |
| 11 | Pilotes mal choisis = pas d'usage, pas de preuve. | Critères : ≥ 30 clients/jour, gérant joignable, accepte de poser le QR et d'être cité. |
| 12 | Groupes Facebook : la promotion y est souvent interdite. | Demander l'accord de l'administrateur avant tout message ; sinon, participer sans lien. |
| 13 | Visites : impossible de relier un essai à une visite. | QR autocollant avec `?utm_source=visite` ; chaque canal a son UTM ; vérifier que le site les enregistre. |
| 14 | Comparatif « autres éditeurs 55 à 80 €/mois » : affirmation à sourcer avant de la répéter dans un Reel. | Ne pas reprendre dans les contenus tant que la source n'est pas notée dans `docs/`. |

**Règles de décision** (sans elles, on continue à l'aveugle) :
- Fin de semaine 4 : taux de réponse aux DM < 3 % → changer le message, pas le volume. Aucun essai → remettre le plan en question avec vous.
- Fin de semaine 8 : < 15 essais → recentrer sur les visites et le parrainage, réduire les Reels à 2/semaine.
- Une seule plainte « spam » ou un avertissement Instagram → pause 48 h (§7 bis).

## 8. Décisions du fondateur (14/12/2026)

1. Objectifs validés : 800 abonnés qualifiés / 40 essais / 8 abonnés payants à 90 jours (plancher 5).
2. **Aucun visage du fondateur** : Reels sans visage (voix off, écran du produit, mains, texte animé, commerçants volontaires si accord écrit).
3. **Compte conservé en mode Créateur** (pas de passage en Business).
4. Crons Vercel réparés (Schedules) : fait.
5. Nettoyage de la file de messages et tri des prospects : en attente d'un accord explicite (données réelles).
