"use client";

// Apparition au défilement : fondu + montée, une seule fois.
// Le HTML serveur est visible. On ne masque qu'après montage, et seulement un
// bloc encore sous l'écran : jamais de section vide sans JS, en mouvement
// réduit, ou quand on défile vite devant un bloc très haut.
import { useEffect, useRef, type ReactNode } from "react";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

export default function Reveal({
  children,
  className,
  y = 20,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  y?: number;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;

    el.style.opacity = "0";
    el.style.transform = `translateY(${y}px)`;
    const show = () => {
      el.style.transition = `opacity 700ms ${EASE} ${delay}s, transform 700ms ${EASE} ${delay}s`;
      el.style.opacity = "";
      el.style.transform = "";
    };
    const io = new IntersectionObserver(([entry]) => {
      // Déjà dépassé (saut d'ancre, défilement rapide) : on montre aussi.
      if (!entry.isIntersecting && entry.boundingClientRect.top > 0) return;
      io.disconnect();
      show();
    });
    io.observe(el);
    return () => {
      io.disconnect();
      el.style.opacity = "";
      el.style.transform = "";
    };
  }, [y, delay]);

  return (
    <div ref={ref} className={className} data-reveal="">
      {children}
    </div>
  );
}
