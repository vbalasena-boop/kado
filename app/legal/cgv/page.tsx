import { publicMetadata } from "@/lib/public-metadata";
export const metadata = publicMetadata('Conditions générales de vente | Kado', 'Consultez les conditions de vente de Kado : offres, tarifs, essai gratuit, paiement, facturation et résiliation.', "/legal/cgv");

export default function CGV() {
  return (
    <article className="legal-doc">
      <h1>Conditions générales de vente</h1>
      <p className="legal-note">
        Les présentes CGV régissent la vente de l'abonnement au service Kado.
        Elles complètent les <a href="/legal/cgu">conditions générales
        d'utilisation</a>. En souscrivant, le client les accepte sans réserve.
      </p>

      <h2>1. Vendeur</h2>
      <p>
        Le service <b>Kado</b> est édité et commercialisé par <b>Vobinson
        BALASENA</b>, entrepreneur individuel (EI), immatriculé au RCS de
        Créteil sous le numéro <b>810&nbsp;067&nbsp;348</b>, dont le siège est
        situé 5 rue Émile Cousin, 78000 Versailles, France. E-mail :
        vbalasena@instant-events.fr. TVA non applicable, article 293 B du CGI.
      </p>

      <h2>2. Service & offre</h2>
      <p>
        Kado est un logiciel en ligne (SaaS) permettant à un commerce de
        proposer un jeu et une carte de fidélité à ses clients, ainsi que des
        outils de comptoir. Le service est proposé selon trois
        formules&nbsp;:
      </p>
      <ul>
        <li>
          <b>Essentiel</b> — jeu personnalisable au choix (roue de la fortune,
          carte à gratter ou machine à sous) et carte de fidélité digitale
          (carte à tampons)&nbsp;: cadeaux et récompenses, e-mails
          d'anniversaire et parrainage, QR code, validation en caisse,
          statistiques et export des données.
        </li>
        <li>
          <b>Complet</b> — l'ensemble des fonctionnalités de la formule
          Essentiel, la commande en ligne («&nbsp;Click &amp; collect&nbsp;») et
          le bipeur digital («&nbsp;Suivi au comptoir&nbsp;»).
        </li>
        <li>
          <b>Comptoir</b> — bipeur digital&nbsp;: le commerce gère une file
          d'attente et prévient chaque client sur son téléphone lorsque sa
          commande est prête. Inclut la commande en ligne («&nbsp;Click &amp;
          collect&nbsp;»). Sans jeu ni carte de fidélité.
        </li>
      </ul>
      <p>
        Le client choisit sa formule à la souscription et peut en changer à tout
        moment depuis son espace.
      </p>
      <p>
        <b>Anciennes formules.</b> Les formules <b>Jeux</b> (jeu seul) et{" "}
        <b>Fidélité</b> (carte de fidélité seule) ne sont plus proposées aux
        nouveaux clients. Les clients qui y sont déjà abonnés les conservent,
        avec les mêmes fonctionnalités, tant qu'ils ne changent pas de formule
        et ne résilient pas leur abonnement.
      </p>
      <p>
        Un module de <b>commande en ligne («&nbsp;Click &amp; collect&nbsp;»)</b>,
        est inclus dans les formules Complet et Comptoir et accessible pendant
        l'essai gratuit. Il n'est pas inclus dans la formule Essentiel. Pour les
        clients déjà abonnés aux anciennes formules Jeux et Fidélité, il peut
        toujours être activé gratuitement par le vendeur, sur demande. Les
        clients du commerce commandent en ligne et <b>paient sur place au retrait</b> ou, si le commerçant a
        activé cette possibilité, <b>en ligne par carte</b>. Dans ce second cas,
        le paiement est encaissé directement sur le compte Stripe du commerçant,
        aux conditions de Stripe. Kado n'encaisse aucun paiement des clients
        finaux et n'est pas partie au contrat de vente conclu entre le commerce
        et ses clients.
      </p>
      <p>
        Une prestation optionnelle d'<b>installation clé en main</b> est
        proposée au moment de la souscription&nbsp;: configuration complète de
        l'espace par le vendeur, à distance (<b>79&nbsp;€</b>) ou sur place
        (<b>129&nbsp;€</b>, incluant la pose de l'affiche et une courte
        formation de l'équipe). Cette prestation est facturée en une seule fois,
        avec le premier paiement, et réalisée sous 72&nbsp;h ouvrées après prise
        de contact.
      </p>

      <h2>3. Prix</h2>
      <p>
        Les abonnements sont facturés mensuellement&nbsp;: <b>Essentiel
        19&nbsp;€/mois</b>, <b>Complet 44&nbsp;€/mois</b>,{" "}
        <b>Comptoir 19&nbsp;€/mois</b>. Les anciennes formules Jeux et Fidélité
        restent facturées 19&nbsp;€/mois chacune aux clients déjà abonnés. Deux options mensuelles, sans engagement,
        peuvent être activées et désactivées à tout moment depuis l'espace
        client (prorata appliqué)&nbsp;: <b>«&nbsp;Campagnes&nbsp;» à
        15&nbsp;€/mois</b> (envoi d'offres par e-mail et par notification aux
        clients ayant donné leur accord) et <b>«&nbsp;Suivi au comptoir&nbsp;»
        (bipeur digital) à 12&nbsp;€/mois</b> (incluse dans les formules
        Comptoir et Complet). La TVA
        n'étant pas applicable (art. 293 B du CGI), ces montants sont nets. En
        cas de changement de formule en cours de période, un prorata est appliqué
        sur la facture suivante. Les prix peuvent évoluer&nbsp;; toute évolution
        est communiquée à l'avance et ne s'applique qu'aux périodes suivantes.
      </p>

      <h2>4. Souscription & essai gratuit</h2>
      <p>
        Chaque nouveau compte bénéficie d'un <b>essai gratuit de 14 jours</b>,
        sans carte bancaire. À l'issue de l'essai, l'accès n'est maintenu que si
        le client souscrit à l'abonnement payant. La souscription s'effectue en
        ligne via notre prestataire de paiement <b>Stripe</b>.
      </p>

      <h2>5. Paiement</h2>
      <p>
        Le paiement s'effectue par carte bancaire via Stripe, de façon sécurisée.
        Aucune donnée bancaire n'est stockée par le vendeur. L'abonnement est
        prélevé mensuellement, d'avance, à la date anniversaire de la
        souscription. En cas d'échec de paiement, l'accès au service peut être
        suspendu.
      </p>

      <h2>6. Durée, reconduction & résiliation</h2>
      <p>
        L'abonnement est mensuel, <b>sans engagement de durée</b>. Il est
        reconduit automatiquement chaque mois jusqu'à résiliation par le client.
        Le client peut résilier <b>à tout moment</b> depuis son espace
        (« Abonnement » &rarr; portail client). La résiliation prend effet à la
        fin de la période en cours&nbsp;; aucun remboursement au prorata n'est
        dû pour la période entamée. Le vendeur peut suspendre ou résilier un
        compte en cas de manquement aux CGU.
      </p>

      <h2>7. Droit de rétractation</h2>
      <p>
        <b>Clients professionnels.</b> L'abonnement étant destiné aux besoins
        professionnels du commerçant, le droit de rétractation de 14 jours prévu
        pour les consommateurs <b>ne s'applique pas</b> (article L.221-3 du Code
        de la consommation, le client professionnel agissant dans le cadre de
        son activité).
      </p>
      <p>
        <b>Clients consommateurs.</b> Si le client agit en qualité de
        consommateur, il dispose d'un délai de 14 jours pour se rétracter. Le
        service étant fourni immédiatement après la souscription, le client
        <b> demande expressément l'exécution immédiate</b> et reconnaît perdre
        son droit de rétractation une fois le service pleinement exécuté (article
        L.221-28, 1° du Code de la consommation). Un essai gratuit de 14 jours
        est de toute façon proposé avant tout paiement.
      </p>

      <h2>8. Disponibilité & support</h2>
      <p>
        Le vendeur met en œuvre les moyens raisonnables pour assurer la
        disponibilité du service. Il ne saurait être tenu responsable des
        interruptions dues aux hébergeurs tiers, à la maintenance ou à des causes
        extérieures. Le support est assuré par e-mail à
        vbalasena@instant-events.fr.
      </p>

      <h2>9. Responsabilité</h2>
      <p>
        Le vendeur fournit un outil technique. Il n'est pas responsable des lots
        offerts par le commerçant, des produits vendus via le module de commande
        en ligne, des litiges avec les clients finaux, ni des décisions des
        plateformes tierces (Google, Instagram…). La
        responsabilité du vendeur est, en tout état de cause, limitée au montant
        de l'abonnement payé sur les 12 derniers mois.
      </p>

      <h2>10. Données personnelles</h2>
      <p>
        Le traitement des données est décrit dans la{" "}
        <a href="/legal/confidentialite">politique de confidentialité</a>,
        conforme au RGPD.
      </p>

      <h2>11. Facturation</h2>
      <p>
        Une facture est émise pour chaque paiement et mise à disposition du
        client. Elle mentionne notamment l'identité du vendeur, son numéro SIREN
        et la mention « TVA non applicable, article 293 B du CGI ».
      </p>

      <h2>12. Droit applicable & litiges</h2>
      <p>
        Les présentes CGV sont soumises au droit français. En cas de litige, une
        solution amiable sera recherchée en priorité. À défaut, et pour les
        clients consommateurs, il peut être recouru gratuitement à un médiateur
        de la consommation. Les tribunaux français sont compétents.
      </p>

      <p className="legal-date">Dernière mise à jour : 29 décembre 2026.</p>
    </article>
  );
}
