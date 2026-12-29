import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} className="vitrine lost">
      <header className="v-topbar">
        <Link href="/" aria-label="Accueil Kado"><Logo size={42} /></Link>
      </header>
      <section className="lost-body">
        <span className="section-index">Erreur 404</span>
        <h1>Page introuvable.</h1>
        <p>
          Cette page n'existe pas ou a été déplacée. Vérifiez le lien, ou
          revenez à l'accueil.
        </p>
        <Link href="/" className="v-btn primary">Retour à l'accueil</Link>
      </section>
    </main>
  );
}
