"use client";

import { KadoMark } from "@/components/Logo";

/** Panne passagère (base ou connexion) : rassure sur les données et propose de réessayer. */
export default function ServiceIndisponible() {
  return (
    <div className="dash">
      <header className="dash-top">
        <div className="dash-brand"><KadoMark size={22} /> Kado</div>
      </header>
      <main id="main-content" tabIndex={-1} className="dash-main">
        <div className="dash-card onboarding" role="alert">
          <h1 className="dash-h1">Service momentanément indisponible</h1>
          <p className="onboarding-lead">
            Nous n&apos;arrivons pas à charger votre espace pour le moment.{" "}
            <b>Votre compte et vos données ne sont pas supprimés.</b> Réessayez
            dans quelques minutes.
          </p>
          <button className="btn" onClick={() => window.location.reload()}>
            Réessayer
          </button>
          <p className="muted" style={{ marginTop: 14 }}>
            Le problème continue ? Écrivez-nous à{" "}
            <a href="mailto:bonjour@kado-app.fr">bonjour@kado-app.fr</a>.
          </p>
        </div>
      </main>
    </div>
  );
}
