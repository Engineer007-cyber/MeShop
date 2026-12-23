import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCountdown } from '../hooks';
import { CountdownUnit } from './motion';

// Cameroon time (UTC+1). The NOEL20 coupon (backend/src/seed/seed.js) has the same dates and value.
const START = '2026-12-25T00:00:00+01:00';
const END = '2027-01-01T00:00:00+01:00';
const CODE = 'NOEL20';

const BULBS = ['#fde047', '#ffffff', '#4ade80', '#fb923c'];
// left %, size px, fall s, delay s
const FLAKES = [[3, 14, 8, -1], [14, 9, 11, -6], [25, 12, 9, -4], [38, 8, 12, -9], [49, 13, 8, -3], [61, 9, 10, -7], [72, 14, 9, -2], [84, 10, 12, -5], [94, 12, 8, -6]];

/** Christmas offer: announced with a countdown before START, live until END, then gone by itself. */
export function ChristmasPromo() {
  const start = useCountdown(START);
  const end = useCountdown(END);
  const [copied, setCopied] = useState(false);
  if (end.done) return null;

  const live = start.done;
  const t = live ? end : start;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard refused: the code stays readable on the button */
    }
  };

  return (
    <section className="container-page mt-8" aria-label="Promotion de Noël">
      <div className="xmas relative overflow-hidden rounded-3xl px-5 pb-7 pt-12 text-white shadow-2xl shadow-red-900/30 sm:px-10">
        <div className="absolute inset-x-0 top-0 flex justify-between px-3" aria-hidden>
          <span className="absolute inset-x-0 top-1.5 h-px bg-white/40" />
          {Array.from({ length: 18 }).map((_, i) => (
            <span
              key={i}
              className={`xmas-bulb mt-1.5 h-4 w-2.5 rounded-b-full rounded-t-sm ${i % 2 ? 'max-sm:hidden' : ''}`}
              style={{ backgroundColor: BULBS[i % BULBS.length], color: BULBS[i % BULBS.length], animationDelay: `${(i % 4) * 0.35}s` }}
            />
          ))}
        </div>
        <div aria-hidden>
          {FLAKES.map(([left, size, fall, delay]) => (
            <i key={left} className="xmas-flake fa-regular fa-snowflake" style={{ left: `${left}%`, fontSize: size, animationDuration: `${fall}s`, animationDelay: `${delay}s` }} />
          ))}
        </div>

        <div className="relative flex flex-col items-center gap-6 text-center lg:flex-row lg:justify-between lg:text-left">
          <div className="flex flex-col items-center gap-4 lg:flex-row lg:gap-6">
            <i className="xmas-gift fa-solid fa-gift text-5xl text-yellow-300 lg:text-6xl" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-yellow-200">{live ? 'C’est Noël chez MeShop' : 'Dès le 25 décembre 2026'}</p>
              <h2 className="mt-1 text-3xl font-extrabold leading-tight sm:text-4xl">
                Promo de Noël : <span className="xmas-value mx-1 whitespace-nowrap text-yellow-300">-20 %</span>
              </h2>
              <p className="mt-1 text-sm text-white/90">Sur toute la boutique, jusqu’au 31 décembre 2026.</p>
            </div>
          </div>

          <div className="flex flex-col items-center gap-4">
            <div>
              <p className="mb-2 text-center text-xs font-semibold text-white/90">{live ? 'Se termine dans' : 'Commence dans'}</p>
              <div className="flex gap-2" role="timer">
                <CountdownUnit value={t.days} label="jours" />
                <CountdownUnit value={t.hours} label="h" />
                <CountdownUnit value={t.minutes} label="min" />
                <CountdownUnit value={t.seconds} label="s" />
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button onClick={copy} className="btn border border-dashed border-white/70 text-white hover:bg-white/15" aria-label={`Copier le code ${CODE}`}>
                <i className={`fa-solid ${copied ? 'fa-check' : 'fa-copy'}`} />
                <span aria-live="polite">{copied ? 'Code copié' : `Code ${CODE}`}</span>
              </button>
              <Link to="/shop" className="btn bg-white text-red-700 hover:bg-yellow-200">
                {live ? 'J’en profite' : 'Voir la boutique'} <i className="fa-solid fa-arrow-right" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
