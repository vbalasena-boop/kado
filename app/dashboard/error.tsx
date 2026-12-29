"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** Erreur dans une page de l'espace : le menu reste affiché, seule la page est remplacée. */
export default function DashboardError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="dash-card" role="alert">
      <h1 className="dash-h1">Cette page n&apos;a pas pu se charger</h1>
      <p style={{ margin: "8px 0 16px" }}>
        <b>Vos données ne sont pas supprimées.</b> Réessayez dans quelques
        minutes.
      </p>
      <button className="btn" onClick={() => window.location.reload()}>
        Réessayer
      </button>
    </div>
  );
}
