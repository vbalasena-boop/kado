import { publicMetadata } from "@/lib/public-metadata";
import {
  Gift,
  LockOpen,
  ShieldCheck,
  Lightning,
  Wrench,
  PaintBrushBroad,
  Storefront,
  Folders,
  CurrencyEur,
  Handshake,
} from "@phosphor-icons/react/dist/ssr";
import { Logo } from "@/components/Logo";
import SupportButton from "@/components/SupportButton";

export const metadata = publicMetadata(
  "Tarifs Kado : jeux, fidélité et bipeur digital",
  "Découvrez les tarifs Kado pour votre commerce : jeux, carte de fidélité et bipeur digital dès 19 €/mois. Essai gratuit 14 jours sans carte bancaire.",
  "/tarifs",
);

const PLANS = [
  {
    id: "fidelite",
    name: "Fidélité",
    price: "19",
    desc: "Idéal pour fidéliser vos clients réguliers",
    features: [
      "Illimité, sans palier de clients ni de joueurs",
      "Carte à tampons digitale",
      "Récompense personnalisable",
      "Anniversaires automatiques & parrainage",
      "Option campagnes e-mail + notifs push (+15 €/mois)",
      "QR code client + validation en caisse",
      "Statistiques d'inscription",
      "Anti-triche & conformité RGPD",
    ],
  },
  {
    id: "complet",
    name: "Complet",
    price: "44",
    desc: "Tout inclus : jeux, fidélité, commande en ligne, bipeur",
    popular: true,
    features: [
      "Illimité, sans palier de clients ni de joueurs",
      "Tout ce qui est dans Jeux",
      "Tout ce qui est dans Fidélité",
      "Commande en ligne (click & collect) incluse",
      "Suivi au comptoir + bipeur digital inclus",
      "Le meilleur rapport qualité/prix",
      "Jeux + Fidélité séparément chez d'autres éditeurs : 55 à 80 €/mois",
    ],
  },
  {
    id: "roue",
    name: "Jeux",
    price: "19",
    desc: "Un petit jeu qui donne envie de revenir",
    features: [
      "Illimité, sans palier de clients ni de joueurs",
      "3 jeux : roue, grattage, machine à sous",
      "Avis Google facultatif + Instagram",
      "Personnalisation (logo, couleurs, fond)",
      "Affiche & QR code à imprimer",
      "Validation en caisse (scan)",
      "Capture d'e-mails (base marketing)",
      "Statistiques et export CSV",
      "Anti-triche & conformité RGPD",
    ],
  },
  {
    id: "comptoir",
    name: "Comptoir",
    price: "19",
    desc: "Le bipeur digital, vos clients prévenus sur leur téléphone",
    features: [
      "Le client prend un numéro en scannant un QR",
      "Suivi de commande en direct",
      "Alerte quand c'est prêt (notification + e-mail)",
      "Commande en ligne (click & collect) incluse",
      "Compatible avec votre caisse actuelle",
      "Illimité, plus de bipeurs à acheter",
      "Aussi disponible en option (+12 €/mois) sur les autres formules",
    ],
  },
];

const REASSURE = [
  { I: Gift, t: "14 jours offerts", d: "Sans carte bancaire" },
  { I: LockOpen, t: "Sans engagement", d: "Résiliable en 1 clic" },
  { I: ShieldCheck, t: "Données protégées", d: "Conforme RGPD" },
  { I: Lightning, t: "Prêt en 2 min", d: "Aucune installation" },
];

const VALUE = [
  {
    t: "Un petit jeu pour créer un nouveau rituel",
    d: "Vos clients jouent en quelques instants et repartent avec une raison de revenir en boutique.",
  },
  {
    t: "Une carte qui accompagne chaque visite",
    d: "Une carte de fidélité digitale retrouve vos clients à chaque passage, sans application à installer.",
  },
  {
    t: "La fidélité qui rapporte",
    d: "Un programme de fidélité digital encourage vos clients à revenir plus souvent, et à dépenser davantage à chaque visite.",
  },
];

const FAQ = [
  {
    q: "L'essai est-il vraiment gratuit ?",
    a: "Oui. 14 jours, sans carte bancaire. Vous n'êtes débité que si vous décidez de continuer après l'essai. Pendant l'essai, toutes les fonctionnalités sont accessibles.",
  },
  {
    q: "Puis-je changer de formule ?",
    a: "Oui, à tout moment depuis votre espace. Le changement prend effet immédiatement avec un prorata sur votre prochaine facture.",
  },
  {
    q: "Y a-t-il un engagement ?",
    a: "Aucun. L'abonnement est mensuel et se résilie à tout moment depuis votre espace, en un clic. La résiliation prend effet à la fin de la période déjà payée.",
  },
  {
    q: "Comment se passe le paiement ?",
    a: "Le paiement est 100 % sécurisé via Stripe (carte bancaire). Vous recevez une facture automatique chaque mois.",
  },
  {
    q: "Existe-t-il un parrainage ?",
    a: "Oui ! Recommandez Kado à un autre commerçant avec votre lien de parrainage (dans votre espace) : dès qu'il s'abonne et règle son premier paiement, votre prochain mois est offert. Sans limite.",
  },
  {
    q: "Puis-je supprimer mon compte ?",
    a: "Oui, à tout moment depuis votre espace. Vos données sont alors supprimées et votre abonnement résilié automatiquement.",
  },
];

export default function Tarifs() {
  return (
    <main id="main-content" tabIndex={-1} className="vitrine">
      <header className="v-topbar">
        <a href="/" aria-label="Accueil Kado">
          <Logo size={42} />
        </a>
        <nav className="v-topnav">
          <a href="/">Accueil</a>
          <a href="/login" className="v-topnav-cta">Espace commerçant</a>
        </nav>
      </header>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "SoftwareApplication", name: "Kado", applicationCategory: "BusinessApplication", operatingSystem: "Web", description: "Un petit jeu et une carte de fidélité digitale donnent aux clients une vraie raison de revenir dans votre commerce.", url: "https://kado-app.fr/tarifs", publisher: { "@type": "Organization", "@id": "https://kado-app.fr/#organization", name: "Kado", url: "https://kado-app.fr", logo: "https://kado-app.fr/icon-512.png" }, offers: PLANS.map((p) => ({ "@type": "Offer", name: p.name, price: p.price, priceCurrency: "EUR", url: "https://kado-app.fr/tarifs", priceSpecification: { "@type": "UnitPriceSpecification", price: p.price, priceCurrency: "EUR", billingDuration: "P1M" } })) },
          { "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
        ],
      }) }} />
      <section className="v-hero tarif-hero" style={{ paddingBottom: 10 }}>
        <div className="v-badge">4 formules, sans engagement</div>
        <h1>
          Découvrez les <span>tarifs Kado</span>
        </h1>
        <p className="v-lede">
          Essai gratuit de 14 jours avec toutes les fonctionnalités, puis
          abonnement mensuel résiliable quand vous voulez.
        </p>
        <div className="tarif-hero-cta">
          <a className="v-btn primary" href="/login?signup=1">Commencer l'essai gratuit</a>
          <small>14 jours, sans carte bancaire</small>
        </div>
        <div className="tarif-reassure">
          {REASSURE.map((r) => (
            <div className="tarif-re" key={r.t}>
              <span className="tarif-re-i"><r.I size={26} weight="duotone" color="var(--gold)" /></span>
              <b>{r.t}</b>
              <small>{r.d}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="v-section">
        <div className="v-plans-row">
          {PLANS.map((p) => (
            <div
              className={`v-plan${p.popular ? " popular" : ""}`}
              key={p.id}
            >
              {p.popular && <div className="v-plan-pop">Le plus populaire</div>}
              <div className="v-plan-name">{p.name}</div>
              <div className="v-plan-price">
                {p.price}&nbsp;€<span>/mois</span>
              </div>
              <div className="v-plan-sub">{p.desc}</div>
              <ul className="v-plan-feats">
                {p.features.map((f) => (
                  <li key={f}>✓ {f}</li>
                ))}
              </ul>
              <a className="v-btn primary" href="/login?signup=1" style={{ display: "block" }}>
                Commencer l'essai gratuit
              </a>
              <small className="tarif-cta-note">14 jours, sans carte bancaire</small>
            </div>
          ))}
        </div>
        {/* La carte « populaire » est agrandie en CSS via `transform: scale()` (≥761px),
            ce qui ne réserve pas d'espace dans la grille : sans cette marge, sa bordure
            déborde sur cette légende. */}
        <p className="v-plan-note" style={{ textAlign: "center", marginTop: 56 }}>
          14 jours d'essai gratuit, sans carte bancaire, toutes fonctionnalités incluses
        </p>
      </section>

      <section className="v-section">
        <div className="v-setup">
          <h2><Wrench className="ico" size={22} weight="bold" /> Pas le temps de configurer ? On s'occupe de tout.</h2>
          <p>
            Avec l'option <b>Installation clé en main</b>, on paramètre votre
            espace de A à Z : roue à vos couleurs, cadeaux adaptés à votre
            métier, liens Google &amp; Instagram, carte de fidélité et affiche
            QR prête à poser. À régler une seule fois, au moment de votre
            abonnement.
          </p>
          <div className="v-setup-hl">
            <span className="v-setup-hl-badge"><PaintBrushBroad className="ico" size={15} weight="bold" /> Exclusif Installation</span>
            <div>
              <b>Page de jeu sur-mesure incluse</b>
              <small>
                On crée votre page aux couleurs exactes de votre enseigne :
                fond, teintes, ambiance et même un décor animé à votre image
                (par ex. tomates, basilic &amp; pâtes qui flottent pour un
                restaurant italien). Sans l'option, vous choisissez parmi
                3 thèmes prêts à l'emploi. Avec elle, c'est une page unique,
                impossible à confondre avec une autre.
              </small>
            </div>
          </div>
          <div className="v-setup-opts">
            <div className="v-setup-opt">
              <b>À distance : 79 €</b>
              <small>
                Configuration complète de votre espace + affiche PDF à imprimer.
                Prêt sous 24 h ouvrées.
              </small>
            </div>
            <div className="v-setup-opt">
              <b>Sur place : 129 €</b>
              <small>
                Tout ça + on vient poser l'affiche et former votre équipe
                (15 min). Vous n'avez rien à faire.
              </small>
            </div>
          </div>
          <p className="v-setup-note">
            Option proposée au moment de l'abonnement, dans votre espace.
          </p>
        </div>
      </section>

      <section className="v-section">
        <div className="v-multi">
          <span className="v-multi-badge"><Storefront className="ico" size={15} weight="bold" /> Chaînes &amp; franchises</span>
          <h2>Plusieurs boutiques ? Un seul compte, un tarif dégressif.</h2>
          <p className="v-multi-lede">
            Gérez tous vos établissements depuis le même espace : basculez de
            l'un à l'autre en un clic, chacun avec son jeu, sa fidélité, ses
            statistiques et son QR. Une seule connexion, une seule facture.
          </p>
          <div className="v-multi-grid">
            <div className="v-multi-opt">
              <b><Folders className="ico" size={17} weight="bold" /> Un seul espace</b>
              <small>Toutes vos boutiques, une seule connexion, une seule facture.</small>
            </div>
            <div className="v-multi-opt is-hl">
              <span className="v-multi-tag">Sur devis</span>
              <b><CurrencyEur className="ico" size={17} weight="bold" /> Tarif dégressif</b>
              <small>Plus vous ajoutez de boutiques, meilleur est le tarif. Nous consulter.</small>
            </div>
            <div className="v-multi-opt">
              <b><Handshake className="ico" size={17} weight="bold" /> Accompagnement</b>
              <small>On paramètre chaque établissement avec vous, clé en main.</small>
            </div>
          </div>
          <ul className="v-multi-feats">
            <li>✓ Sélecteur d'établissement intégré à votre espace</li>
            <li>✓ Jeux, fidélité, stats &amp; QR indépendants par boutique</li>
            <li>✓ Facturation groupée, une seule connexion</li>
            <li>✓ Pensé pour chaînes, franchises et multi-enseignes</li>
          </ul>
          <a
            className="v-btn primary"
            href="mailto:bonjour@kado-app.fr?subject=Offre%20multi-boutiques%20Kado"
          >
            Nous consulter →
          </a>
          <p className="v-setup-note">
            Réponse sous 24 h : <b>bonjour@kado-app.fr</b>.
          </p>
        </div>
      </section>

      <section className="v-section">
        <h2>Ce que ça vous rapporte</h2>
        <div className="v-benefits">
          {VALUE.map((v) => (
            <div className="v-benefit" key={v.t}>
              <div>
                <h3>{v.t}</h3>
                <p>{v.d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="v-section">
        <h2>Questions sur l'abonnement</h2>
        <div className="v-faq">
          {FAQ.map((f) => (
            <details className="v-faq-item" key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="v-final">
        <h2>Prêt à essayer ?</h2>
        <p>14 jours gratuits, sans carte bancaire. Vous verrez la différence.</p>
        <div className="v-cta">
          <a className="v-btn primary" href="/login?signup=1">Commencer l'essai gratuit</a>
        </div>
      </section>

      <footer className="v-footer">
        <a href="/">Accueil</a>
        <a href="/blog">Blog</a>
        <a href="/legal/cgu">CGU</a>
        <a href="/legal/cgv">CGV</a>
        <a href="/legal/confidentialite">Confidentialité</a>
        <a href="/login">Espace commerçant</a>
      </footer>
      <SupportButton prospect />
    </main>
  );
}
