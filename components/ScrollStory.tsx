"use client";

import { useEffect, useRef, useState } from "react";
import {
  BEATS,
  activeStep,
  easeOutCubic,
  printedLength,
  range,
  wheelAngle,
} from "@/lib/scroll-story";
import s from "./ScrollStory.module.css";

const STEPS = [
  { t: "Vos clients scannent", d: "Un QR code sur la table, le ticket ou un sticker. Aucune application à installer." },
  { t: "Ils jouent", d: "Roue, grattage ou machine à sous : quelques secondes, à vos couleurs. L’avis Google reste libre et facultatif." },
  { t: "Ils gagnent", d: "Un cadeau à récupérer en boutique, validé en caisse d’un scan." },
  { t: "Ils reviennent", d: "La carte de fidélité garde leurs tampons jusqu’au prochain passage." },
];

/** Doit rester identique à la media query de ScrollStory.module.css. */
const LIVE =
  "(prefers-reduced-motion: no-preference) and (scripting: enabled) and (min-height: 560px)";

/** QR purement décoratif : trois repères et un semis fixe, non scannable. */
const QR_SIZE = 21;
const QR_CELLS = Array.from({ length: QR_SIZE * QR_SIZE }, (_, i) => ({
  x: i % QR_SIZE,
  y: Math.floor(i / QR_SIZE),
})).filter(({ x, y }) => {
  const corner = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
  return !corner && (x * 7 + y * 11 + x * y * 3) % 5 < 2;
});

/**
 * « Le principe », raconté par un ticket de caisse qui s'imprime au défilement.
 * Le HTML serveur est l'état final (tout imprimé) : c'est aussi ce que voient
 * les visiteurs sans JavaScript ou en mouvement réduit.
 */
export default function ScrollStory() {
  const root = useRef<HTMLElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLSpanElement>(null);
  const scan = useRef<HTMLSpanElement>(null);
  const wheel = useRef<HTMLDivElement>(null);
  const stamp = useRef<HTMLSpanElement>(null);
  const loyalty = useRef<HTMLSpanElement>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const section = root.current;
    const ticket = paper.current;
    if (!section || !ticket) return;

    const media = window.matchMedia(LIVE);
    const moving = [ticket, rail, scan, wheel, stamp, loyalty].map((r) =>
      "current" in r ? r.current : r,
    );
    let frame = 0;
    let lastTop = NaN;
    let lastHeight = NaN;
    let current = 0;
    let visible = false;

    const render = () => {
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight;
      if (rect.top !== lastTop || rect.height !== lastHeight) {
        // Toutes les lectures d'abord, les écritures ensuite.
        lastTop = rect.top;
        lastHeight = rect.height;
        const ends = Array.from(ticket.children, (el) => {
          const seg = el as HTMLElement;
          return seg.offsetTop + seg.offsetHeight;
        });
        const p = range(-rect.top, 0, Math.max(1, rect.height - vh));
        const approach = range(vh - rect.top, vh * 0.3, vh * 0.95);

        ticket.style.transform = `translate3d(0, ${-printedLength(p, approach, ends)}px, 0)`;
        if (rail.current) rail.current.style.transform = `scaleY(${p})`;
        if (scan.current) {
          const k = range(p, ...BEATS.scan);
          scan.current.style.transform = `translate3d(0, ${k * 118}px, 0)`;
          scan.current.style.opacity = k > 0 && k < 1 ? "1" : "0";
        }
        if (wheel.current) wheel.current.style.transform = `rotate(${wheelAngle(p)}deg)`;
        if (stamp.current) {
          const k = easeOutCubic(range(p, ...BEATS.stamp));
          stamp.current.style.opacity = String(k);
          stamp.current.style.transform = `rotate(-9deg) scale(${1.6 - 0.6 * k})`;
        }
        if (loyalty.current) {
          const k = easeOutCubic(range(p, ...BEATS.loyalty));
          loyalty.current.style.opacity = String(k);
          loyalty.current.style.transform = `scale(${1.5 - 0.5 * k})`;
        }
        const next = activeStep(p);
        if (next !== current) {
          current = next;
          setStep(next);
        }
      }
      frame = requestAnimationFrame(render);
    };

    const sync = () => {
      cancelAnimationFrame(frame);
      lastTop = NaN;
      if (media.matches) {
        if (visible) frame = requestAnimationFrame(render);
      } else {
        // Retour à l'état final décrit par la feuille de style.
        moving.forEach((el) => el?.removeAttribute("style"));
      }
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    io.observe(section);
    media.addEventListener("change", sync);
    return () => {
      io.disconnect();
      media.removeEventListener("change", sync);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section ref={root} className={s.story} aria-labelledby="story-title" data-story="">
      <div className={s.pin}>
        <div className={s.copy}>
          <span className="section-index">01 / Le principe</span>
          <h2 id="story-title">Tout part d’un <em>petit moment.</em></h2>
          <div className={s.track}>
            <span className={s.rail} aria-hidden="true"><span ref={rail} /></span>
            <ol className={s.steps}>
              {STEPS.map((item, i) => (
                <li key={item.t} data-active={i === step ? "" : undefined}>
                  <h3>{item.t}</h3>
                  <p>{item.d}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className={s.machine} aria-hidden="true">
          <div className={s.window}>
            <div className={s.paper} ref={paper}>
              <div className={s.segment}>
                <b className={s.shop}>Café Lumière</b>
                <span className={s.meta}>Table 4 · Merci de votre visite</span>
                <div className={s.qr}>
                  <svg viewBox="0 0 21 21" shapeRendering="crispEdges">
                    {[[0, 0], [14, 0], [0, 14]].map(([x, y]) => (
                      <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
                        <path d="M0 0h7v7H0zM1 1v5h5V1z" fillRule="evenodd" />
                        <path d="M2 2h3v3H2z" />
                      </g>
                    ))}
                    {QR_CELLS.map(({ x, y }) => (
                      <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />
                    ))}
                  </svg>
                  <span className={s.scan} ref={scan} />
                </div>
                <span className={s.meta}>Scannez, c’est à vous</span>
              </div>

              <div className={s.segment}>
                <div className={s.wheelBox}>
                  <span className={s.pointer} />
                  <div className={s.wheel} ref={wheel}>
                    {["☕", "🍪", "🎁", "🍰", "✨", "🥐"].map((e, i) => (
                      <span key={e} style={{ transform: `rotate(${i * 60}deg) translateY(-54px)` }}>{e}</span>
                    ))}
                  </div>
                  <span className={s.hub}>K</span>
                </div>
              </div>

              <div className={s.segment}>
                <span className={s.meta}>Votre cadeau</span>
                <strong className={s.prize}>Un café offert</strong>
                <span className={s.code}>KADO-7F3A</span>
                <span className={s.stamp} ref={stamp}>Gagné</span>
              </div>

              <div className={s.segment}>
                <span className={s.meta}>Carte de fidélité</span>
                <div className={s.card}>
                  {Array.from({ length: 10 }, (_, i) => (
                    <span key={i} data-on={i < 6 ? "" : undefined}>
                      {i === 6 ? <i ref={loyalty}>☕</i> : i < 6 ? "☕" : i + 1}
                    </span>
                  ))}
                </div>
                <em className={s.bye}>À bientôt.</em>
              </div>
            </div>
          </div>
          <div className={s.slot} />
        </div>
      </div>
    </section>
  );
}
